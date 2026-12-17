const test = require("node:test");
const assert = require("node:assert/strict");
const { DAY, dayNumber, selectPeriod, visibleSeries } = require("../electron/history/historySeries");

const daily = (date, value) => ({
	date, day: dayNumber(date), added: value, removed: 0, edits: value,
});
const tracked = Array.from({ length: 7304 }, (_, i) =>
	daily(new Date(Date.UTC(2004, 2, 1) + i * DAY).toISOString().slice(0, 10), 50 + i % 7));

test("history uses inclusive calendar periods and preserves the lifetime source", () => {
	const today = "2024-02-29";
	const rows = [...tracked, daily(today, 2)];
	for (const [range, start] of [["6m","2023-08-30"],["1y","2023-03-01"],["2y","2022-03-01"],["all","2004-03-01"]]) {
		const period = selectPeriod(rows, today, range);
		assert.equal(period.rows[0].date, start);
		assert.equal(period.rows.at(-1).date, today);
		assert.equal(period.min, dayNumber(start));
		assert.equal(period.max, dayNumber(today));
	}
	assert.equal(rows[0].date, "2004-03-01");
});

test("a period with only an old gap stays empty and a single recorded day has axis width", () => {
	const record = daily("2022-01-01", 0);
	const one = selectPeriod([record], "2026-02-01", "all");
	assert.equal(one.max - one.min, 1);
	assert.equal(one.rows[0].edits, 0);
	assert.deepEqual(selectPeriod([record], "2026-02-01", "1y").rows, []);
	const missing = daily("2025-08-02", null);
	assert.deepEqual(selectPeriod([missing, daily("2025-11-01", 10)], "2026-02-01", "6m").rows.map(r => r.edits), [10]);
});

test("overview keeps original extrema per line, endpoints, and both sides of missing intervals", () => {
	const rows = tracked.slice();
	rows[151] = { ...rows[151], added: 1100, removed: 0, edits: 1100 };
	rows[152] = { ...rows[152], added: 5, removed: 1900, edits: 1905 };
	rows[153] = { ...rows[153], added: 0, removed: 0, edits: 0 };
	rows[225] = { ...rows[225], added: null, removed: null, edits: null };
	const { points, simplified } = visibleSeries(rows, rows[0].day, rows.at(-1).day, 900, ["added","removed","edits"]);
	assert.equal(simplified, true);
	assert.ok(points.length < 500);
	for (const i of [0,151,152,153,224,225,226,rows.length-1]) assert.ok(points.includes(rows[i]));
	assert.ok(points.every((p,i) => i === 0 || points[i-1].day < p.day));
	assert.equal(rows.length, 7304);
});

test("zoom restores untouched daily records and resizing changes the overview density", () => {
	const rows = tracked;
	const narrow = visibleSeries(rows, rows[0].day, rows.at(-1).day, 480, ["edits"]);
	const wide = visibleSeries(rows, rows[0].day, rows.at(-1).day, 1400, ["edits"]);
	assert.ok(narrow.points.length < wide.points.length);
	const detail = visibleSeries(rows, rows[401].day, rows[500].day, 480, ["edits"]);
	assert.equal(detail.simplified, false);
	assert.deepEqual(detail.points, rows.slice(400,502));
});
