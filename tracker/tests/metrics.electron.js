// Launch with the development Electron binary. All data is synthetic.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "metrics-"));
console.log("Test profile", scratch);
process.env.APPDATA = scratch;
delete process.env.GIT_TRACKER_DB_PATH;
app.setPath("userData", scratch);
app.disableHardwareAcceleration();
app.on("browser-window-created", (_, win) => {
	win.setOpacity(0);
	win.webContents.setBackgroundThrottling(false);
});

const { localDay } = require("../activity");
const { recordMilestones, rangeStart } = require("../utils/metrics");
const { openDatabase } = require("../db");
const db = openDatabase();
const now = new Date();
function day(offset) {
	const date = new Date(now);
	date.setDate(date.getDate() + offset);
	return localDay(date);
}
db.exec("INSERT INTO repos(name,path) VALUES ('site','A/site'),('site','B/site')");
for (let i = -7; i <= -1; i++) {
	const added = i === -7 ? 10100 : 0;
	const removed = i === -7 ? 0 : 1700;
	db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits) VALUES (?,?,?,?)")
		.run(day(i), added, removed, added + removed);
	for (const id of [1, 2]) {
		db.prepare("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,edits) VALUES (?,?,?,?,?)")
			.run(id, day(i), added / 2, removed / 2, (added + removed) / 2);
	}
}
recordMilestones(db, day(0));
db.close();

async function until(get) {
	for (let i = 0; i < 100; i++) {
		const value = await get();
		if (value) return value;
		await delay(80);
	}
	throw new Error("Timed out: " + get);
}
async function dailyControls(js) {
	const state = () => js(`(() => {
		const chart = Chart.getChart("dailyEditsChart");
		return {
			id: chart.id, legend: chart.options.plugins.legend.display,
			range: [...document.querySelectorAll("#dailyRanges [aria-pressed=true]")].map(b => b.dataset.range),
			switches: [...document.querySelectorAll("#dailySeries [role=switch]:checked")].map(i => i.value),
			visible: chart.data.datasets.map((_, i) => chart.isDatasetVisible(i)),
			labels: chart.data.labels, lengths: chart.data.datasets.map(d => d.data.length),
			notice: document.querySelector("#dailyNotice").textContent, hidden: chart.canvas.hidden,
		};
	})()`);
	const toggle = key => js(`document.querySelector('#dailySeries input[value="${key}"]').click()`);
	const select = key => js(`document.querySelector('#dailyRanges button[data-range="${key}"]').click()`);
	const initial = await state();
	assert.equal(initial.legend, false);
	assert.deepEqual(initial.range, ["30d"]);
	assert.deepEqual(initial.switches, ["edits", "ma7", "ma30"]);
	assert.deepEqual(initial.visible, [false, false, true, true, true]);
	assert.equal(initial.labels.length, 8);
	assert.equal(initial.labels[0], day(-7));
	await toggle("added");
	assert.deepEqual((await state()).visible, [true, false, true, true, true]);
	await toggle("removed");
	await toggle("edits");
	const intervals = {
		"50d": { days: 50 }, "3m": { months: 3 }, "6m": { months: 6 }, "1y": { years: 1 }, "30d": { days: 30 },
	};
	for (const key of Object.keys(intervals)) {
		await select(key);
		const current = await state();
		assert.equal(current.id, initial.id);
		assert.deepEqual(current.range, [key]);
		assert.deepEqual(current.labels, initial.labels);
		assert.ok(current.lengths.every(n => n === current.labels.length));
		assert.deepEqual(current.visible, [true, true, false, true, true]);
		assert.deepEqual(await js("Chart.getChart('commitsChart').data.labels"), initial.labels);
	}
	assert.match(await js("commitNote.textContent"), /7 of 8 days tracked/);
	// Older history restores full windows even if they start with missing days.
	const db = openDatabase();
	db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd) VALUES (?)").run(day(-400));
	await js("refreshDashboard()");
	for (const [key, interval] of Object.entries(intervals)) {
		await select(key);
		const current = await state();
		assert.equal(current.labels[0], rangeStart(day(0), interval));
		assert.equal(current.labels.at(-1), day(0));
		assert.ok(current.lengths.every(n => n === current.labels.length));
		assert.equal(await js("Chart.getChart('commitsChart').data.labels[0]"), day(-29));
	}
	db.prepare("DELETE FROM daily_totals WHERE date_yyyy_mm_dd=?").run(day(-400));
	db.close();
	await js("refreshDashboard()");
	await toggle("added");
	await toggle("removed");
	await toggle("ma7");
	assert.match((await state()).notice, /consecutive days/);
	await toggle("ma30");
	assert.match((await state()).notice, /Turn on/);
	assert.equal((await state()).hidden, true);
	await toggle("ma7");
	assert.equal((await state()).hidden, false);
	assert.equal(await js("Chart.getChart('dailyEditsChart').data.datasets[3].data.at(-2)"), 2900);
	await select("50d");
	await js("refreshDashboard()");
	assert.deepEqual((await state()).range, ["50d"]);
	assert.deepEqual((await state()).visible, [false, false, false, true, false]);
	console.log("Daily edits defaults, five ranges, switches, empty states and refresh passed.");
}

async function test() {
	const win = await until(() => BrowserWindow.getAllWindows()[0]);
	const js = code => win.webContents.executeJavaScript(code);
	await until(() => js("document.querySelector('#summary')?.textContent.includes('7')"));
	const banner = await js("document.querySelector('#statusBanner').textContent");
	assert.doesNotMatch(banner, /error|could not/i);
	assert.equal(await js("document.querySelector('#streakValue').textContent"), "7 days");
	assert.equal(await js("document.querySelector('#weeklyAvgValue').textContent"), "2900");
	assert.equal(await js("Chart.getChart('netLinesChart').data.datasets[0].data.at(-1)"), -100);
	assert.equal(await js("Chart.getChart('dailyEditsChart').data.datasets[2].data.at(-1)"), null);
	assert.equal(await js("Chart.getChart('repoYearChart').data.labels.length"), 2);
	assert.equal(await js("Object.keys(Chart.instances).length"), 6);
	await dailyControls(js);
	await js("document.getElementById('openHistoryBtn').click()");
	const hist = await until(() => BrowserWindow.getAllWindows().find(w => w !== win));
	const history = code => hist.webContents.executeJavaScript(code);
	await until(() => history("document.querySelectorAll('.badge').length === 2"));
	assert.match(await history("document.querySelector('.badge').textContent"), /-100/);
	assert.ok((await history("document.querySelectorAll('.badge')[1].title")).includes(day(-7)));
	assert.equal(await history("Chart.getChart('historyChart').data.datasets[2].data.length"), 7);
	// A recorded zero outside 30 days must reappear as a point in the wider range.
	const older = openDatabase();
	older.prepare("UPDATE daily_totals SET date_yyyy_mm_dd=date(date_yyyy_mm_dd, '-35 days'), insertions=0, deletions=0, edits=0").run();
	older.close();
	await js("document.querySelector('#dailySeries input[value=edits]').click()");
	await js("refreshDashboard()");
	await js("document.querySelector('#dailyRanges button').click()");
	assert.match(await js("document.querySelector('#dailyNotice').textContent"), /No days recorded/);
	await js("document.querySelectorAll('#dailyRanges button')[1].click()");
	assert.equal(await js("document.querySelector('#dailyEditsChart').hidden"), false);
	assert.equal(await js("Chart.getChart('dailyEditsChart').data.datasets[2].data.at(-37)"), 0);
	console.log("All six dashboard charts, pending streak, average, repository identity, signed net, history and award date passed.");
}
require("../electron/main");
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
