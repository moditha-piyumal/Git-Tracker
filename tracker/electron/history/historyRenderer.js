const { ipcRenderer } = require("electron");
require("../modules/signatureBanner");
const Chart = require("chart.js/auto");
const zoomPlugin = require("chartjs-plugin-zoom");
const { badgesPath } = require("../../storage");

const { shieldSVG } = require("../modules/medalArt");

function renderBadges(awards, totalNet) {
	const wrap = document.getElementById("achievementBadges");
	const empty = document.getElementById("achievementBadgesEmpty");
	const unlocked = new Map(awards.map(a => [a.name, a]));
	// Old backups contain a separate array of names without achievement dates.
	// Preserve those awards and never invent dates or write from the renderer.
	if (!process.env.GIT_TRACKER_DB_PATH) {
		try {
			const legacy = JSON.parse(require("node:fs").readFileSync(badgesPath, "utf8"));
			for (const name of legacy) if (!unlocked.has(name)) unlocked.set(name, null);
		} catch (error) {
			console.warn("Cannot load earlier badges", error.message);
		}
	}
	wrap.replaceChildren();
	empty.hidden = unlocked.size > 0;
	function badge(text, title, threshold) {
		const el = document.createElement("div");
		el.className = "badge";
		if (threshold) el.innerHTML = shieldSVG(threshold);
		el.append(text);
		el.title = title;
		wrap.appendChild(el);
	}
	badge("Total Net " + totalNet.toLocaleString() + " lines", "Lifetime additions minus deletions");
	for (const [name, award] of unlocked) {
		badge(name, award ? award.threshold.toLocaleString() + " net lines on " + award.date : "Previously earned", award?.threshold);
	}
}

const { DAY, dayNumber, selectPeriod, visibleSeries } = require("./historySeries");
const get = id => document.getElementById(id);
const canvas = get("historyChart");
const notice = get("historyNotice");
const details = get("dayDetails");
const cursor = get("cursorLine");
const ranges = get("historyRanges");
const reset = get("resetZoomBtn");
const lines = [
	{ key: "added", color: "#5cca78" },
	{ key: "removed", color: "#ff6868" },
	{ key: "edits", color: "#19c8dd" },
];
for (const line of lines) {
	line.input = document.querySelector('#historySeries input[value="' + line.key + '"]');
	line.input.style.setProperty("--line", line.color);
	line.label = line.input.labels[0].textContent;
}

const format = options => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
const dateFormat = format({ day: "numeric", month: "short", year: "numeric" });
const monthFormat = format({ month: "short", year: "numeric" });
const yearFormat = format({ year: "numeric" });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

function dateTicks(scale) {
	const first = Math.ceil(scale.min), last = Math.floor(scale.max);
	const span = last - first;
	const annual = span >= 365 * 3;
	const slots = Math.max(2, Math.floor((scale.chart.width - 60) / (annual ? 70 : span > 110 ? 92 : 115)));
	const ticks = [];
	if (span > 110) {
		const start = new Date(first * DAY);
		const month = start.getUTCFullYear() * 12 + start.getUTCMonth();
		const step = [1, 2, 3, 6, 12, 24, 36, 60, 120].find(n =>
			(!annual || n >= 12) && n >= span / 30.44 / slots) || Math.ceil(span / 365 / slots) * 12;
		for (let m = Math.ceil(month / step) * step; ; m += step) {
			const value = Date.UTC(Math.floor(m / 12), m % 12, 1) / DAY;
			if (value > last) break;
			if (value >= first) ticks.push({ value });
		}
	} else {
		const intervals = Math.min(slots - 1, span);
		for (let i = 0; i <= intervals; i++) ticks.push({ value: first + Math.round(i * span / (intervals || 1)) });
	}
	scale.ticks = ticks;
}

function hideDetails() {
	cursor.hidden = details.hidden = true;
}

function showDay(chart, byDay, event) {
	const { left, right, top, bottom } = chart.chartArea;
	const { offsetX: x, offsetY: y } = event;
	if (event.buttons || x < left || x > right || y < top || y > bottom) return hideDetails();
	const scale = chart.scales.x;
	// A zoomed viewport can start and end partway through a day.
	const day = Math.max(Math.ceil(scale.min), Math.min(Math.floor(scale.max), Math.round(scale.getValueForPixel(x))));
	const row = byDay.get(day);
	const heading = document.createElement("strong");
	heading.textContent = dateFormat.format(day * DAY);
	details.replaceChildren(heading);
	if (row?.edits == null) {
		const message = document.createElement("div");
		message.textContent = "Untracked";
		details.append(message);
	} else {
		for (const { key, color, input, label } of lines) {
			if (!input.checked) continue;
			const entry = document.createElement("div");
			const amount = document.createElement("strong");
			amount.style.color = color;
			amount.textContent = row[key].toLocaleString();
			entry.append(label, amount);
			details.append(entry);
		}
	}
	cursor.hidden = details.hidden = false;
	const pixel = Math.max(left, Math.min(right, chart.scales.x.getPixelForValue(day)));
	cursor.style.left = pixel + "px";
	cursor.style.top = top + "px";
	cursor.style.height = bottom - top + "px";
	details.style.left = (pixel + details.offsetWidth + 14 > right ? pixel - details.offsetWidth - 12 : pixel + 12) + "px";
	details.style.top = Math.max(top, Math.min(y + 8, bottom - details.offsetHeight)) + "px";
}

function initHistory({ rows, today, awards, totalNet }) {
	renderBadges(awards, totalNet);
	const source = rows.map(row => ({ ...row, day: dayNumber(row.date) }));
	const byDay = new Map(source.map(r => [r.day, r]));
	let selected = ranges.querySelector('[aria-pressed="true"]');
	let chart, period;
	function drawRange() {
		hideDetails();
		chart?.destroy();
		chart = null;
		period = selectPeriod(source, today, selected.dataset.range);
		const { min, max } = period;
		if (!period.rows.length) {
			get("historyDates").textContent = source.length ? dateFormat.formatRange(min * DAY, max * DAY) : "";
			notice.textContent = source.length ? "No days recorded in this range." : "No tracking history yet.";
			notice.hidden = false;
			canvas.style.visibility = "hidden";
			get("density").textContent = "";
			get("zoomIn").disabled = get("zoomOut").disabled = reset.disabled = true;
			return;
		}

		function updateView(c) {
			hideDetails();
			const { min: left, max: right } = c.options.scales.x;
			const keys = lines.filter(line => line.input.checked).map(line => line.key);
			const { points, simplified } = visibleSeries(period.rows, left, right, c.width, keys);
			const zoomed = left > min || right < max;
			const disabled = keys.length === 0;
			get("historyDates").textContent = dateFormat.formatRange(Math.ceil(left) * DAY, Math.floor(right) * DAY);
			get("density").textContent = disabled ? "" : simplified ? "Overview \u00b7 Zoom in for daily detail" : "Daily detail";
			get("zoomOut").disabled = reset.disabled = !zoomed;
			get("zoomIn").disabled = disabled || right - left <= 1;
			notice.hidden = !disabled;
			notice.textContent = disabled ? "Turn on a line above to see it here." : "";
			canvas.style.visibility = disabled ? "hidden" : "visible";
			lines.forEach(({ key, input }, i) => {
				c.data.datasets[i].data = points.map(row => ({ x: row.day, y: row[key] }));
				c.setDatasetVisibility(i, input.checked);
			});
		}

		chart = new Chart(canvas, {
			type: "line",
			data: {
				datasets: lines.map(({ label, color, key }) => ({
					label, borderColor: color, backgroundColor: color, data: [],
					borderWidth: key === "edits" ? 2 : 1.6, spanGaps: false,
					cubicInterpolationMode: "monotone",
					pointRadius: ({ dataset, dataIndex: i }) =>
						dataset.data[i - 1]?.y == null && dataset.data[i + 1]?.y == null ? 3 : 0,
					pointHoverRadius: 0,
				})),
			},
			plugins: [{ id: "historyView", beforeUpdate: updateView }],
			options: {
				responsive: true, maintainAspectRatio: false, parsing: false, animation: false,
				layout: { padding: { top: 8, right: 8 } },
				scales: {
					x: {
						type: "linear", min, max, afterBuildTicks: dateTicks,
						ticks: {
							color: "#bbb", maxRotation: 0, autoSkip: false,
							callback(day) {
								const span = Math.floor(this.max) - Math.ceil(this.min);
								return (span >= 365 * 3 ? yearFormat : span > 110 ? monthFormat : dateFormat).format(day * DAY);
							},
						},
						grid: { color: "#ffffff0d" },
					},
					y: {
						min: 0, grid: { color: "#ffffff12" },
						ticks: { color: "#bbb", precision: 0, maxTicksLimit: 8, callback: n => compact.format(n) },
					},
				},
				plugins: {
					legend: { display: false }, tooltip: { enabled: false },
					zoom: {
						limits: { x: { min, max, minRange: 1 } },
						pan: { enabled: true, mode: "x" },
						zoom: { mode: "x", wheel: { enabled: true }, pinch: { enabled: true } },
					},
				},
			},
		});
	}

	ranges.onclick = event => {
		const button = event.target.closest("button");
		if (!button || button === selected) return;
		selected.setAttribute("aria-pressed", "false");
		selected = button;
		selected.setAttribute("aria-pressed", "true");
		drawRange();
	};
	canvas.onmousemove = event => { if (chart) showDay(chart, byDay, event); };
	canvas.onmouseleave = canvas.onmousedown = hideDetails;
	get("historySeries").onchange = () => chart?.update("none");
	get("zoomIn").onclick = () => chart?.zoom({ x: 1.3 });
	get("zoomOut").onclick = () => chart?.zoom({ x: .6 });
	reset.onclick = () => chart?.resetZoom("none");
	drawRange();
}

async function loadHistory() {
	get("closeBtn").onclick = () => window.close();
	try {
		const result = await ipcRenderer.invoke("get-all-daily-edits");
		if (!result.ok) throw new Error(result.message);
		Chart.register(zoomPlugin);
		Chart.defaults.font.family = '"Segoe UI", sans-serif';
		initHistory(result);
	} catch (error) {
		notice.hidden = false;
		notice.textContent = "Could not load history. " + error.message;
		console.error(error);
	}
}

window.addEventListener("DOMContentLoaded", loadHistory);
