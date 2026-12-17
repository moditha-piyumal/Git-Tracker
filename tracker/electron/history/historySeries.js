const { rangeStart } = require("../../utils/metrics");
const DAY = 86400000;
const dayNumber = date => Date.parse(date) / DAY;
const ranges = { "6m": { months: 6 }, "1y": { years: 1 }, "2y": { years: 2 } };

function selectPeriod(rows, today, range) {
	const all = range === "all";
	const start = all ? rows[0]?.date ?? today : rangeStart(today, ranges[range]);
	const end = all ? rows.at(-1)?.date ?? today : today;
	const selected = all ? rows : rows.filter(row => row.date >= start && row.date <= end);
	// The lifetime series inserts one null row per gap. A separator before
	// the first observation in this period has no preceding point to break.
	const data = selected[0]?.edits === null ? selected.slice(1) : selected;
	const single = start === end;
	return {
		rows: data,
		min: dayNumber(start) - (single ? .5 : 0),
		max: dayNumber(end) + (single ? .5 : 0),
	};
}

function lowerBound(rows, day) {
	let lo = 0, hi = rows.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (rows[mid].day < day) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

// Keep actual dates, never averages. Every visible line contributes its
// extrema to the same ordered set of dates, even with all switches on.
function visibleSeries(rows, min, max, width, keys) {
	const first = lowerBound(rows, min);
	const end = lowerBound(rows, Math.floor(max) + 1);
	// Include the neighbours so lines continue to the edge when panning.
	const start = Math.max(0, first - 1);
	const view = rows.slice(start, end + 1);
	if (view.length <= Math.max(12, width / 4) || !keys.length) return { points: view, simplified: false };

	// Target two extrema per 16 horizontal pixels for a single line.
	const bucketDays = Math.max(1, Math.ceil((max - min + 1) * 16 / width));
	const limit = end - start;
	const keep = new Set([0, view.length - 1, first - start, limit - 1]);
	for (let i = first - start; i < limit;) {
		if (view[i].edits === null) {
			// Retain both ends of each run and its null separator.
			keep.add(i - 1).add(i).add(i + 1);
			i++;
			continue;
		}
		const boundary = (Math.floor(view[i].day / bucketDays) + 1) * bucketDays;
		let j = i + 1;
		while (j < limit && view[j].day < boundary && view[j].edits !== null) j++;
		for (const key of keys) {
			let low = i, high = i;
			for (let k = i + 1; k < j; k++) {
				if (view[k][key] < view[low][key]) low = k;
				if (view[k][key] > view[high][key]) high = k;
			}
			keep.add(low).add(high);
		}
		i = j;
	}
	const points = view.filter((_, i) => keep.has(i));
	return { points, simplified: points.length < view.length };
}

module.exports = { DAY, dayNumber, selectPeriod, visibleSeries };
