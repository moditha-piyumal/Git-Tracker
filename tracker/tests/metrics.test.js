const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { Database } = require("../db");
const { runMigrations } = require("../db/migrate");
const { rangeStart, summarize, dashboard, dashboardVersion, calendarDays, fullHistory, contributions,
	recordMilestones, awardKey, readAwards } = require("../utils/metrics");
const { seal, unseal, badgeCount } = require("../backup/archive");
const { localDay } = require("../activity");

function fixture(t) {
	const db = new Database(":memory:");
	db.pragma("foreign_keys = ON");
	runMigrations(db);
	t.after(() => db.close());
	return db;
}

const row = (date, edits) => ({ date, edits, added: edits, removed: 0, commits: Number(edits > 0) });
const day = n => "2026-01-" + String(n).padStart(2, "0");

test("local day and inclusive rolling windows handle leap years and month ends", () => {
	assert.equal(localDay(new Date(2024, 1, 29, 23, 59)), "2024-02-29");
	assert.equal(rangeStart("2024-03-01", { days: 2 }), "2024-02-29");
	assert.equal(rangeStart("2025-01-01", { days: 30 }), "2024-12-03");
	assert.equal(rangeStart("2024-05-31", { months: 3 }), "2024-03-01");
	assert.equal(rangeStart("2024-08-31", { months: 6 }), "2024-03-01");
	assert.equal(rangeStart("2024-02-29", { years: 1 }), "2023-03-01");
	assert.equal(rangeStart("2025-02-28", { years: 1 }), "2024-02-29");
	assert.equal(rangeStart("2026-01-31", { years: 2 }), "2024-02-01");
	assert.throws(() => rangeStart(day(1), { days: 0 }), RangeError);
});

test("pending scan retains yesterday's streak, recorded inactivity ends it", () => {
	const rows = [row(day(5), 3), row(day(6), 1)];
	const today = day(7);
	assert.deepEqual(summarize(rows, today).streak, { current: 2, longest: 2, pending: true, recovery: false });
	assert.equal(summarize([...rows, row(today, 0)], today, day(6)).streak.current, 2);
	assert.equal(summarize([...rows, row(today, 0)], today, today).streak.current, 0);
	assert.equal(summarize([...rows, row(today, 8)], today).streak.current, 3);
	assert.equal(summarize([...rows, row(today, 0)], day(8)).streak.current, 0);
	assert.equal(summarize([], today).streak.current, 0);
});

test("missing days cannot extend a streak or count as inactive days", () => {
	const rows = [1, 2, 4, 5, 6].map(d => row(day(d), 7));
	const stats = summarize(rows, day(7));
	assert.equal(stats.streak.longest, 3);
	assert.equal(stats.streak.current, 3);
	assert.equal(stats.history()[2].edits, null);
	assert.equal(stats.series({ days: 5 }).edits[0], null);
	assert.equal(summarize(rows, day(8)).streak.current, null);
	assert.equal(summarize(rows, day(8)).streak.recovery, true);
	rows.splice(2, 0, row(day(3), 2));
	assert.equal(summarize(rows, day(7)).streak.current, 6);
});

test("seven calendar days include recorded zeroes and flag gaps instead of using older records", () => {
	const rows = [1,2,3,4,5,6,7,8].map(d => row(day(d), d === 1 ? 700 : d === 3 ? 0 : 7));
	assert.deepEqual(summarize(rows, day(9)).week, { value: 6, count: 7, through: day(8) });
	assert.deepEqual(summarize(rows, day(8)).week, { value: 6, count: 7, through: day(8) });
	rows.splice(3, 1);
	const stats = summarize(rows, day(8));
	assert.deepEqual(stats.week, { value: null, count: 6, through: day(8) });
	assert.equal(stats.series({ days: 7 }).ma7.at(-1), null);
});

test("moving averages use the preceding 29 calendar days outside the visible range", () => {
	const rows = Array.from({ length: 31 }, (_, i) => row(day(i+1), i+1));
	const stats = summarize(rows, day(31));
	const series = stats.series({ days: 2 });
	assert.deepEqual(series.ma30, [15.5, 16.5]);
	assert.deepEqual(series.ma7, [27, 28]);
	assert.equal(stats.series({ days: 3 }).ma30[0], null);
	assert.equal(stats.series({ days: 50 }).labels.length, 31);
});

test("daily edits and commits start at the first saved date, including a zero day", t => {
	const db = fixture(t);
	const snapshot = () => dashboard(db, day(18));
	assert.deepEqual(snapshot().daily.labels, []);
	assert.deepEqual(snapshot().commits.labels, []);
	const add = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,commits) VALUES (?,?,?)");
	add.run(day(18), 12, 1);
	assert.deepEqual(snapshot().daily.labels, [day(18)]);
	add.run(day(17), 22500, 5);
	const { daily, commits } = snapshot();
	assert.deepEqual(daily.labels, [day(17), day(18)]);
	assert.deepEqual(daily.edits, [22500, 12]);
	assert.deepEqual(commits, { labels: daily.labels, commits: [5, 1] });
	add.run(day(15), 0, 0);
	const earlier = snapshot();
	assert.deepEqual(earlier.daily.labels, [day(15), day(16), day(17), day(18)]);
	assert.deepEqual(earlier.daily.edits, [0, null, 22500, 12]);
	assert.deepEqual(earlier.commits.commits, [0, null, 5, 1]);
});

test("returning after a break keeps the full 30-day window and pending today", t => {
	const db = fixture(t);
	db.exec(`INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,commits) VALUES
		('2025-12-01',10,1), ('2026-01-17',20,2)`);
	const { daily, commits } = dashboard(db, day(18));
	assert.equal(daily.labels[0], "2025-12-01");
	assert.equal(commits.labels[0], "2025-12-20");
	assert.deepEqual(commits.commits, [...Array(28).fill(null), 2, null]);
});

test("daily chart caps a leap-year window without discarding earlier average inputs", t => {
	const db = fixture(t);
	const insert = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions) VALUES (?,2,3)");
	for (let d = 1; d <= 31; d++) insert.run("2024-01-" + String(d).padStart(2, "0"));
	const { daily, commits } = dashboard(db, "2025-01-30");
	assert.equal(daily.labels.length, 366);
	assert.equal(daily.labels[0], "2024-01-31");
	assert.equal(daily.labels.at(-1), "2025-01-30");
	assert.equal(daily.ma7[0], 5);
	assert.equal(daily.ma30[0], 5);
	assert.equal(daily.edits[1], null);
	assert.equal(daily.ma30[1], null);
	assert.deepEqual(commits.labels, daily.labels.slice(-30));
});

test("all charts derive edits and signed totals consistently, even outside a selected range", t => {
	const db = fixture(t);
	db.exec(`INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits,commits) VALUES
		('2024-01-01',1000,200,0,2), ('2026-01-01',200,500,999,3),
		('2026-01-02',600,100,700,1), ('2026-01-03',0,1250,1250,1),
		('2026-01-05',10000,0,10000,1)`);
	const data = dashboard(db, day(3));
	assert.equal(data.totalDays, 4);
	assert.equal(data.daily.labels.length, 365);
	assert.equal(data.daily.labels[0], "2025-01-04");
	assert.deepEqual(data.daily.edits.slice(-3), [700,700,1250]);
	assert.deepEqual(data.net.cumulative, [800,null,500,1000,-250]);
	assert.equal(data.commits.commits.length, 30);
	assert.deepEqual(data.commits.commits.slice(-4), [null,3,1,1]);
	const history = fullHistory(db, day(3), { days: 2 });
	assert.deepEqual(history.rows.map(r => r.cumulative), [1000,-250]);
	assert.equal(history.totalNet, data.net.cumulative.at(-1));
});

test("same-name repositories stay separate and removed repositories retain historical credit", t => {
	const db = fixture(t);
	db.exec(`INSERT INTO repos(name,path,is_active) VALUES ('Site','A/Site',1), ('Site','B/Site',0);
		INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions) VALUES
		(1,'2026-01-01',100,0), (2,'2026-01-07',7,1), (1,'2026-01-08',3,1)`);
	const daily = contributions(db, day(8), { days: 1 });
	const week = contributions(db, day(8), { days: 7 });
	assert.deepEqual(week.ids, [2,1]);
	assert.deepEqual(week.values, [8,4]);
	assert.notEqual(week.labels[0], week.labels[1]);
	assert.equal(daily.labels[0], week.labels[1]);
	assert.deepEqual(daily.values, [4]);
});

test("repository comparisons include both boundaries and exclude future edits across leap day", t => {
	const db = fixture(t);
	db.exec("INSERT INTO repos(name,path,is_active) VALUES ('site','A/site',1),('site','B/site',0),('empty','C/empty',1)");
	db.exec("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,edits) VALUES " +
		"(1,'2023-02-28',1000,0,1000),(2,'2023-03-01',40,1,0),(2,'2024-01-30',2,3,0)," +
		"(1,'2024-01-31',7,2,700),(2,'2024-02-29',3,1,0),(3,'2024-02-29',0,0,1),(1,'2024-03-01',1000,0,1000)");
	const { repoMonth, repoYear } = dashboard(db, "2024-02-29");
	assert.equal(repoMonth.startDate, "2024-01-31");
	assert.equal(repoYear.startDate, "2023-03-01");
	assert.equal(repoYear.endDate, "2024-02-29");
	assert.deepEqual(repoMonth.ids, [1, 2]);
	assert.deepEqual(repoMonth.values, [9, 4]);
	assert.deepEqual(repoYear.ids, [2, 1]);
	assert.deepEqual(repoYear.values, [50, 9]);
	assert.equal(repoYear.labels[0], repoMonth.labels[1]);
});

test("calendar distinguishes zero and missing dates, filters by ID and keeps removed repositories", t => {
	const db = fixture(t);
	db.exec("INSERT INTO repos(name,path,is_active) VALUES ('Site','A/site',1),('Site','B/site',0)");
	db.exec("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,edits) VALUES " +
		"(1,'2024-02-29',2,5,800),(2,'2024-02-29',500,3,0),(1,'2024-03-01',0,0,100),(1,'2024-03-03',1,3,4)");
	db.exec("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits) VALUES " +
		"('2023-12-31',1,4,0),('2024-02-29',502,8,0),('2024-03-01',0,0,55),('2024-03-03',1,3,4)");
	const today = "2024-03-02";
	const data = dashboard(db, today);
	assert.equal(data.calendar.firstYear, 2023);
	assert.deepEqual(data.calendar.repos.map(r => r.id), [1, 2]);
	assert.deepEqual(calendarDays(db, today, 2023).days, { "2023-12-31": 5 });
	assert.deepEqual(calendarDays(db, today, 2024).days, { "2024-02-29": 510, "2024-03-01": 0 });
	assert.deepEqual(calendarDays(db, today, 2024, 1).days, { "2024-02-29": 7, "2024-03-01": 0 });
	assert.deepEqual(calendarDays(db, today, 2024, 2).days, { "2024-02-29": 503 });
	assert.throws(() => calendarDays(db, today, 2025), RangeError);
	assert.throws(() => calendarDays(db, today, 2024, "1"), RangeError);
});

test("first crossings survive declines, reruns and multiple awards on one day", t => {
	const db = fixture(t);
	db.exec(`INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions) VALUES
		('2026-01-01',10000,0), ('2026-01-02',0,25000),
		('2026-01-03',20000,0), ('2026-01-04',5000000,0)`);
	recordMilestones(db, day(3));
	assert.deepEqual(fullHistory(db, day(3)).awards.map(a=>a.threshold), [10000]);
	recordMilestones(db, day(4));
	db.exec("UPDATE daily_totals SET insertions=0 WHERE date_yyyy_mm_dd='2026-01-01'");
	recordMilestones(db, day(4));
	const awards = fullHistory(db, day(4)).awards;
	assert.deepEqual(awards.map(a=>a.threshold), [10000,20000,100000,200000,400000,1000000,2000000,3000000,4000000,5000000]);
	assert.equal(awards[0].date, day(1));
	assert.ok(awards.slice(1).every(a=>a.date === day(4)));
});

test("encrypted archives include dated milestones, preserve legacy badges and reject invalid dates", () => {
	const key = randomBytes(32);
	const data = { created: new Date().toISOString(), badges: ["Older award"], rows: {
		repos: [], runs: [], daily_repo_stats: [], daily_totals: [],
		settings: [[awardKey, JSON.stringify({10000:day(1)})]],
	} };
	const recovered = unseal(seal(data,key),key);
	assert.equal(badgeCount(recovered), 2);
	assert.equal(readAwards(recovered.rows.settings[0][1])[0].date, day(1));
	data.rows.settings[0][1] = '{"10000":"2026-02-29"}';
	assert.throws(()=>unseal(seal(data,key),key), /achievement date/);
});

test("the focus check catches the next local date, medal and run even without a new day of activity", t => {
	const db = fixture(t);
	const version = () => dashboardVersion(db, day(1));
	const start = version();
	assert.equal(start, dashboard(db, day(1)).version);
	assert.notEqual(start, dashboardVersion(db, day(2)));
	db.exec("INSERT INTO runs(status) VALUES ('failed')");
	const failed = version();
	assert.notEqual(failed, start);
	db.exec("INSERT INTO runs(status) VALUES ('success')");
	const success = version();
	assert.notEqual(success, failed);
	db.prepare("INSERT INTO settings VALUES (?, ?)").run(awardKey, JSON.stringify({10000:day(1)}));
	assert.notEqual(version(), success);
});

test("last 30 runs retain exact status, local timestamps and missing durations in stable order", t => {
	const db = fixture(t);
	const add = db.prepare("INSERT INTO runs(finished_at, status, duration_ms, scanned_repos) VALUES (?,?,?,?)");
	for (let i = 1; i <= 33; i++) add.run("2026-01-01 00:00:00", i === 32 ? "failed" : "success", i === 32 ? null : i, i);
	add.run("2025-12-31 23:59:59", "failed", 9999, 1);
	const { timeline, lastRun } = dashboard(db, day(2));
	assert.equal(timeline.labels.length, 30);
	assert.equal(timeline.durations[0], 4);
	assert.deepEqual(timeline.durations.slice(-3), [31,null,33]);
	assert.deepEqual(timeline.scanned.slice(-3), [31,32,33]);
	assert.deepEqual(timeline.statuses.slice(-3), ["success","failed","success"]);
	assert.equal(lastRun.duration_ms, 33);
});

test("repository ranking matches a direct per-day sum with 200 repositories and repeated names", t => {
	const db = fixture(t);
	const repo = db.prepare("INSERT INTO repos(id,path,name) VALUES(?,?,?)");
	const add = db.prepare("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions) VALUES (?,?,?,?)");
	const expected = [];
	db.transaction(() => {
		for (let i = 1; i <= 200; i++) {
			repo.run(i, "root/" + i, "repo-" + i % 80);
			let sum = 0;
			for (let d = 1; d <= 31; d++) {
				add.run(i, day(d), i % d, d % 3);
				if (d > 1) sum += i % d + d % 3;
			}
			expected.push([i, sum]);
		}
	})();
	const period = dashboard(db, day(31)).repoMonth;
	assert.deepEqual(period.ids.map((id, i) => [id, period.values[i]]), expected.sort((a,b) => b[1]-a[1] || a[0]-b[0]));
	assert.equal(new Set(period.labels).size, 200);
});
