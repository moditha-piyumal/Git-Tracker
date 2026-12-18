// Calendar dates are local day labels. Run timestamps are already local
// SQLite wall times, so format only their date portion as a calendar label.
const shortDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const byId = id => document.getElementById(id);
const plural = (n, unit) => n.toLocaleString() + " " + unit + (n === 1 ? "" : "s");
const duration = ms => ms.toLocaleString() + " ms";

function runTime(label) {
	if (!label) return "Time unavailable";
	const day = Date.parse(label.slice(0, 10));
	if (!Number.isFinite(day)) return label;
	return fullDay.format(day) + " · " + label.slice(11, 19);
}

// The two panels share the same scale styling and keep their canvases on
// refresh. A null sample breaks the line. An actual zero stays on the axis.
function draw(Chart, id, labels, dataset, ticks, tooltip, unit) {
	const canvas = byId(id);
	const previous = Chart.getChart(canvas);
	if (previous) {
		previous.data.labels = labels;
		previous.options.scales.x.offset = labels.length === 1;
		Object.assign(previous.data.datasets[0], dataset);
		previous.options.plugins.tooltip.callbacks = tooltip;
		previous.setActiveElements([]);
		previous.update("none");
		return;
	}
	new Chart(canvas, {
		type: "line",
		data: { labels, datasets: [{
			borderWidth: 2.3, pointBorderColor: "#18191c", pointBorderWidth: 1.4,
			pointHitRadius: 8, pointHoverRadius: 7, spanGaps: false, ...dataset,
		}] },
		options: {
			responsive: true, maintainAspectRatio: false, animation: false,
			layout: { padding: { top: 10, right: 10, bottom: 2 } },
			interaction: { mode: "index", intersect: false, axis: "x" },
			plugins: {
				legend: { display: false },
				tooltip: { padding: 11, displayColors: false, callbacks: tooltip },
			},
			scales: {
				x: {
					offset: labels.length === 1,
					grid: { color: "#ffffff0b" },
					ticks: { color: "#bbb", maxRotation: 0, autoSkipPadding: 20, maxTicksLimit: 12, callback: ticks },
				},
				y: {
					beginAtZero: true, grid: { color: "#ffffff12" },
					ticks: { color: "#bbb", precision: 0, maxTicksLimit: 8, callback: unit },
				},
			},
		},
	});
}

module.exports = function activityCharts(Chart) {
	return ({ totalDays, commits: { labels, commits }, timeline }) => {
		const recorded = commits.filter(n => n !== null);
		const sum = recorded.reduce((n, value) => n + value, 0);
		const summary = byId("commitSummary");
		summary.replaceChildren();
		const days = labels.length;
		const prefix = days === 30 ? "Last 30 days · " : "";
		byId("commitPeriod").textContent = days
			? prefix + fullDay.formatRange(Date.parse(labels[0]), Date.parse(labels.at(-1)))
			: "";
		if (recorded.length) {
			const badge = document.createElement("span");
			badge.textContent = plural(sum, "commit");
			summary.append(badge);
		}
		const note = byId("commitNote");
		if (!recorded.length) note.textContent = "";
		else if (recorded.length < days) {
			note.textContent = recorded.length + " of " + days + " days tracked. Gaps indicate missing data.";
		} else {
			const coverage = days === 1 ? "1 day tracked." : "All " + days + " days tracked.";
			note.textContent = coverage + " Hover over a point for the daily count.";
		}

		const { statuses, durations, scanned } = timeline;
		const success = statuses.filter(status => status === "success").length;
		byId("runPeriod").textContent = statuses.length ? "Last " + plural(statuses.length, "run") + " · Oldest to newest" : "Last 30 runs";
		byId("runSummary").hidden = !statuses.length;
		byId("successfulRuns").textContent = success + " successful";
		byId("failedRuns").textContent = (statuses.length - success) + " failed";
		const missing = durations.filter(n => n == null).length;
		byId("runNote").textContent = missing ? plural(missing, "run") + " without a recorded duration." :
			"Hover over a run to see its time, duration and status.";

		if (totalDays) {
			draw(Chart, "commitsChart", labels, {
				label: "Commits", data: commits, borderColor: "#ff86bf", pointBackgroundColor: "#ff86bf",
				pointRadius: 4, fill: true, backgroundColor: "#ff86bf12", cubicInterpolationMode: "monotone",
			}, function (value) {
				return shortDay.format(Date.parse(this.getLabelForValue(value)));
			}, {
				title: ([ctx]) => fullDay.format(Date.parse(ctx.label)),
				label: ctx => plural(ctx.parsed.y, "commit"),
			}, n => n.toLocaleString());
		} else Chart.getChart("commitsChart")?.destroy();

		if (totalDays || statuses.length) {
			draw(Chart, "runTimelineChart", timeline.labels, {
				label: "Duration", data: durations, borderColor: "#7bcadc",
				pointStyle: statuses.map(s => s === "success" ? "circle" : "triangle"),
				pointRadius: statuses.map(s => s === "success" ? 5 : 7),
				pointBackgroundColor: statuses.map(s => s === "success" ? "#91e4ac" : "#ff837e"),
			}, value => "#" + (value + 1), {
				title: ([ctx]) => runTime(timeline.labels[ctx.dataIndex]),
				label: ctx => {
					const i = ctx.dataIndex;
					const status = statuses[i] === "success" ? "Successful" : "Failed";
					return status + " · " + duration(ctx.parsed.y);
				},
				afterLabel: ctx => {
					const n = scanned[ctx.dataIndex];
					return n == null ? "" : plural(n, "repo") + " scanned";
				},
			}, duration);
		} else Chart.getChart("runTimelineChart")?.destroy();
	};
};
