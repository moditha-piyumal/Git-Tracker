const { rangeStart } = require("../../utils/metrics");

const intervals = {
	"30d": { days: 30 }, "50d": { days: 50 }, "3m": { months: 3 },
	"6m": { months: 6 }, "1y": { years: 1 },
};
const lines = [
	{ key: "added", borderColor: "#5cca78", borderWidth: 2 },
	{ key: "removed", borderColor: "#ff6868", borderWidth: 2 },
	{ key: "edits", borderColor: "#19c8dd", borderWidth: 2.5 },
	{ key: "ma7", borderColor: "#eee0df", borderWidth: 1.75, borderDash: [6, 5] },
	{ key: "ma30", borderColor: "#ffa539", borderWidth: 1.75, borderDash: [3, 3] },
];
const tickDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dates = new Intl.DateTimeFormat("en-GB", {
	day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

module.exports = function dailyEdits(Chart, isolatedPoint) {
	const canvas = document.getElementById("dailyEditsChart");
	const notice = document.getElementById("dailyNotice");
	const ranges = document.getElementById("dailyRanges");
	const switches = document.getElementById("dailySeries");
	const inputs = lines.map(({ key, borderColor }) => {
		const input = switches.querySelector('input[value="' + key + '"]');
		input.style.setProperty("--line", borderColor);
		return input;
	});
	let selected = ranges.querySelector('[aria-pressed="true"]');
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	let snapshot, chart;
	reduced.addEventListener("change", () => {
		if (!chart) return;
		chart.stop();
		chart.options.animation = reduced.matches ? false : { duration: 280 };
		chart.update("none");
	});

	function draw() {
		if (!snapshot) return;
		const { daily, totalDays } = snapshot;
		const period = document.getElementById("dailyDates");

		// The shared layout owns the first-run panel and its Settings/Run action.
		if (!totalDays) {
			period.textContent = "";
			chart?.destroy();
			chart = null;
			notice.hidden = true;
			return;
		}
		const end = daily.labels.at(-1);
		const start = rangeStart(end, intervals[selected.dataset.range]);
		const offset = daily.labels.findIndex(date => date >= start);
		const labels = daily.labels.slice(offset);
		period.textContent = dates.formatRange(new Date(labels[0]), new Date(end));
		const datasets = lines.map(({ key, ...style }, i) => ({
			...style,
			label: inputs[i].labels[0].textContent,
			data: daily[key].slice(offset),
			hidden: !inputs[i].checked,
		}));
		const visible = datasets.filter(d => !d.hidden);
		let message = "";
		if (!visible.length) message = "Turn on a line above to see it here.";
		else if (!daily.edits.some((n, i) => i >= offset && n !== null)) message = "No days recorded in this range.";
		else if (visible.every(d => d.data.every(n => n === null))) {
			message = "Moving averages need a full 7 or 30 consecutive days of tracking.";
		}
		notice.textContent = message;
		notice.hidden = !message;
		canvas.hidden = Boolean(message);
		if (chart) {
			chart.data.labels = labels;
			chart.options.scales.x.offset = labels.length === 1;
			datasets.forEach(({ data, hidden }, i) => {
				chart.data.datasets[i].data = data;
				chart.setDatasetVisibility(i, !hidden);
			});
			const animate = !message && !reduced.matches && document.querySelector('#chartNav [aria-current]')?.getAttribute("aria-controls") === "edits";
			chart.update(animate ? "default" : "none");
			return;
		}
		chart = new Chart(canvas, {
			type: "line",
			data: { labels, datasets },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				animation: reduced.matches ? false : { duration: 280 },
				datasets: { line: { pointRadius: isolatedPoint, tension: 0.2, fill: false } },
				interaction: { mode: "index", intersect: false },
				plugins: { legend: { display: false } },
				scales: {
					x: {
						offset: labels.length === 1,
						ticks: {
							color: "#bbb", maxRotation: 0, autoSkip: true, maxTicksLimit: 12, autoSkipPadding: 18,
							callback(value) {
								return tickDate.format(new Date(this.getLabelForValue(value)));
							},
						},
						grid: { color: "rgba(255,255,255,0.06)" },
					},
					y: {
						beginAtZero: true, ticks: { color: "#bbb" },
						grid: { color: "rgba(255,255,255,0.06)" },
					},
				},
			},
		});
	}

	ranges.addEventListener("click", event => {
		const next = event.target.closest("button");
		if (!next || next === selected) return;
		selected.setAttribute("aria-pressed", "false");
		selected = next;
		selected.setAttribute("aria-pressed", "true");
		draw();
	});
	switches.addEventListener("change", draw);
	return ({ daily, totalDays }) => {
		snapshot = { daily, totalDays };
		draw();
	};
};
