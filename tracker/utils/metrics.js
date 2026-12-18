// Inputs are local calendar labels. UTC arithmetic on the labels avoids
// converting local midnight to another day or counting a DST hour twice.
const DAY = 86400000;
const netChange = row => row.added - row.removed;
const numberOfDay = iso => Date.parse(iso) / DAY;
const isoDay = day => new Date(day * DAY).toISOString().slice(0, 10);

function rangeStart(end, { days, months, years }) {
	if ([days, months, years].filter(n => n !== undefined).length !== 1 ||
		!Number.isSafeInteger(days ?? months ?? years) || (days ?? months ?? years) < 1) {
		throw new RangeError("Choose one positive calendar interval.");
	}
	if (days) return isoDay(numberOfDay(end) - days + 1);
	// (calendar anniversary, end], clamping the anniversary at month end.
	const [year, month, date] = end.split("-").map(Number);
	const prior = month - 1 - (months || years * 12);
	const last = new Date(Date.UTC(year, prior + 1, 0)).getUTCDate();
	return isoDay(Date.UTC(year, prior, Math.min(date, last) + 1) / DAY);
}

const milestones = [
	[10000, "The Rising Developer"],
	[20000, "Code Craftsman"],
	[100000, "Code Warrior"],
	[200000, "Master Builder"],
	[400000, "Architect of Fire"],
	[1000000, "The Millionaire Coder"],
	[2000000, "Dragon of Code"],
	[3000000, "Titan of Engineering"],
	[4000000, "The Code Immortal"],
	[5000000, "The Eternal Architect"],
];
const awardKey = "achievement_dates_v1";

function readAwards(json) {
	const dates = JSON.parse(json ?? "{}");
	if (!dates || Array.isArray(dates) || typeof dates !== "object") throw new Error("Invalid achievement record.");
	return milestones.flatMap(([threshold, name]) => {
		const date = dates[threshold];
		if (date === undefined) return [];
		if (typeof date !== "string" || !Number.isInteger(numberOfDay(date)) || isoDay(numberOfDay(date)) !== date) {
			throw new Error("Invalid achievement date.");
		}
		return [{ threshold, name, date }];
	});
}

function setting(db, key) {
	return db.prepare("SELECT value FROM settings WHERE key = ?").pluck().get(key);
}

function dailyRows(db, end) {
	return db.prepare(`
		SELECT date_yyyy_mm_dd AS date, insertions AS added, deletions AS removed,
			insertions + deletions AS edits, commits
		FROM daily_totals WHERE date_yyyy_mm_dd <= ? ORDER BY date_yyyy_mm_dd
	`).all(end);
}

// Called inside the same transaction as the daily totals. Keep previous
// awards even when a later scan revises a date or the running net falls.
function recordMilestones(db, end) {
	const previous = readAwards(setting(db, awardKey));
	const dates = Object.fromEntries(previous.map(a => [a.threshold, a.date]));
	let total = 0;
	let next = 0;
	for (const row of dailyRows(db, end)) {
		total += netChange(row);
		while (next < milestones.length && total >= milestones[next][0]) {
			dates[milestones[next++][0]] ??= row.date;
		}
		if (next === milestones.length) break;
	}
	if (Object.keys(dates).length !== previous.length) {
		db.prepare("INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
			.run(awardKey, JSON.stringify(dates));
	}
}

// A missing row means unknown coverage. Only a recorded zero is inactivity.
function summarize(rows, today, lastAutomatic) {
	const byDay = new Map();
	let longest = 0, current = 0, totalNet = 0;
	let previous;
	for (const row of rows) {
		const day = numberOfDay(row.date);
		if (previous === undefined || day !== previous + 1) current = 0;
		current = row.edits > 0 ? current + 1 : 0;
		longest = Math.max(longest, current);
		totalNet += netChange(row);
		byDay.set(day, { ...row, cumulative: totalNet, streak: current });
		previous = day;
	}
	const end = numberOfDay(today);
	const latest = byDay.get(end);
	const yesterday = byDay.get(end - 1);
	// A zero from a manual run earlier today is provisional until the daily
	// run completes or the date passes. Never bridge an unresolved gap.
	const pending = !latest || (latest.edits === 0 && lastAutomatic !== today);
	const recovery = pending && !yesterday && rows.some(row => row.date < today);
	if (pending) current = recovery ? null : yesterday?.streak ?? 0;

	function average(day, size) {
		let sum = 0, count = 0;
		for (let n = day - size + 1; n <= day; n++) {
			const row = byDay.get(n);
			if (row) { sum += row.edits; count++; }
		}
		return { value: count === size ? sum / size : null, count };
	}
	const through = pending ? end - 1 : end;
	const week = { ...average(through, 7), through: isoDay(through) };
	function series(range) {
		// Only trim dates before tracking began. A gap inside a shorter window
		// is still meaningful when there are older records outside that window.
		const first = rows.length ? numberOfDay(rows[0].date) : Infinity;
		const start = Math.max(first, numberOfDay(rangeStart(today, range)));
		const labels = [], edits = [], added = [], removed = [], commits = [], ma7 = [], ma30 = [];
		for (let day = start; day <= end; day++) {
			const row = byDay.get(day);
			labels.push(isoDay(day));
			edits.push(row?.edits ?? null);
			added.push(row?.added ?? null);
			removed.push(row?.removed ?? null);
			commits.push(row?.commits ?? null);
			ma7.push(average(day, 7).value);
			ma30.push(average(day, 30).value);
		}
		return { labels, edits, added, removed, commits, ma7, ma30 };
	}
	// Keep the lifetime baseline even when a caller selects a shorter range.
	// One null separator is enough to break a line across an untracked gap.
	function history(range) {
		const start = range ? numberOfDay(rangeStart(today, range)) : -Infinity;
		const points = [];
		let last;
		for (const [day, row] of byDay) {
			if (day < start) continue;
			if (last !== undefined && day > last + 1) points.push({ date: isoDay(last + 1), added: null, removed: null, edits: null, cumulative: null });
			points.push(row);
			last = day;
		}
		return points;
	}
	return { series, history, totalNet, week, streak: { current, longest, pending, recovery } };
}

function contributions(db, today, range) {
	const startDate = rangeStart(today, range);
	const rows = db.prepare(`
		WITH sums AS (
			SELECT repo_id, SUM(insertions + deletions) AS edits FROM daily_repo_stats
			WHERE date_yyyy_mm_dd BETWEEN ? AND ?
			GROUP BY repo_id HAVING SUM(insertions + deletions) > 0
		), identities AS (
			SELECT id, name, path, COUNT(*) OVER (PARTITION BY name) > 1 AS duplicate FROM repos
		)
		SELECT r.id, r.name, r.path, r.duplicate, s.edits
		FROM sums s JOIN identities r ON s.repo_id = r.id
		ORDER BY s.edits DESC, r.id
	`).all(startDate, today);
	return {
		labels: rows.map(r => r.duplicate ? r.name + " (" + r.path + ")" : r.name),
		ids: rows.map(r => r.id), values: rows.map(r => r.edits), startDate, endDate: today,
	};
}

// Both date ranges use indexed columns. Missing rows stay unknown even if
// other repositories were tracked on that date.
function calendarDays(db, today, year, repoId = null) {
	if (!Number.isInteger(year) || year < 1000 || year > Number(today.slice(0, 4))) throw new RangeError("Invalid calendar year.");
	if (repoId !== null && (!Number.isSafeInteger(repoId) || repoId < 1)) throw new RangeError("Invalid repository.");
	const first = year + "-01-01";
	const last = year === Number(today.slice(0, 4)) ? today : year + "-12-31";
	const rows = repoId === null
		? db.prepare("SELECT date_yyyy_mm_dd, insertions + deletions FROM daily_totals WHERE date_yyyy_mm_dd BETWEEN ? AND ?")
			.raw().all(first, last)
		: db.prepare("SELECT date_yyyy_mm_dd, insertions + deletions FROM daily_repo_stats WHERE repo_id=? AND date_yyyy_mm_dd BETWEEN ? AND ?")
			.raw().all(repoId, first, last);
	return { days: Object.fromEntries(rows) };
}

// The scheduled tracker commits its run and revised totals together. These
// indexed lookups let a returning dashboard avoid reading the full history.
function dashboardVersion(db, today) {
	const run = db.prepare("SELECT MAX(id) FROM runs").pluck().get();
	return JSON.stringify([today, run, setting(db, awardKey)]);
}

function dashboard(db, today) {
	const rows = dailyRows(db, today);
	const stats = summarize(rows, today, setting(db, "last_automatic_day"));
	const runs = db.prepare(`
		SELECT finished_at, status, scanned_repos, duration_ms FROM runs
		ORDER BY finished_at DESC, id DESC LIMIT 30
	`).all().reverse();
	// Slice this snapshot in the dashboard so range changes keep the full moving-average lookback.
	const daily = stats.series({ years: 1 });
	const points = stats.history();
	const repos = db.prepare("SELECT id, name, path, is_active AS active FROM repos ORDER BY name COLLATE NOCASE, path").all();
	return {
		version: dashboardVersion(db, today), totalDays: rows.length,
		milestones, awards: readAwards(setting(db, awardKey)),
		canTrack: repos.some(repo => repo.active),
		calendar: { today, firstYear: Number((rows[0]?.date ?? today).slice(0, 4)), repos },
		lastRun: runs.at(-1), streak: stats.streak, week: stats.week, daily,
		commits: { labels: daily.labels.slice(-30), commits: daily.commits.slice(-30) },
		net: { labels: points.map(r => r.date), cumulative: points.map(r => r.cumulative) },
		repoMonth: contributions(db, today, { days: 30 }),
		repoYear: contributions(db, today, { years: 1 }),
		timeline: {
			labels: runs.map(r => r.finished_at), durations: runs.map(r => r.duration_ms),
			statuses: runs.map(r => r.status), scanned: runs.map(r => r.scanned_repos),
		},
	};
}

function fullHistory(db, today, range) {
	const stats = summarize(dailyRows(db, today), today, setting(db, "last_automatic_day"));
	return { today, rows: stats.history(range), totalNet: stats.totalNet, awards: readAwards(setting(db, awardKey)) };
}

module.exports = { rangeStart, summarize, contributions, calendarDays, dashboard, dashboardVersion, fullHistory, recordMilestones, awardKey, readAwards };
