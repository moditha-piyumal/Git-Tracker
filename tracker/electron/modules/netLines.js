const { artwork, shieldSVG } = require("./medalArt");
const { layoutPins } = require("./netMarkerLayout");

const DAY = 86400000;
const dayNumber = date => Date.parse(date) / DAY;
const dateFormat = new Intl.DateTimeFormat("en-GB", {
	day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});
const dateLabel = day => dateFormat.format(day * DAY);
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const count = value => value.toLocaleString("en-US");

// Elapsed calendar days keep long untracked gaps to scale without filling
// them with synthetic values. Label January ticks for multi-year histories.
function timeAxis(first, last) {
	const years = last - first >= 730;
	return {
		type: "linear",
		min: first === last ? first - 1 : first,
		max: first === last ? last + 1 : last,
		afterBuildTicks(scale) {
			const slots = Math.max(2, Math.floor(scale.chart.width / (years ? 80 : 125)));
			const ticks = [];
			if (years) {
				const start = new Date(first * DAY).getUTCFullYear();
				const end = new Date(last * DAY).getUTCFullYear();
				const step = Math.ceil((end - start + 1) / slots);
				for (let y = end; y >= start; y -= step) {
					const value = Date.UTC(y, 0, 1) / DAY;
					if (value >= first) ticks.unshift({ value });
				}
			} else {
				const intervals = Math.min(slots - 1, last - first);
				for (let i = 0; i <= intervals; i++) {
					ticks.push({ value: first + Math.round((last - first) * i / (intervals || 1)) });
				}
			}
			scale.ticks = ticks;
		},
		ticks: {
			color: "#bbb", autoSkip: false, maxRotation: 0,
			callback: day => years ? new Date(day * DAY).getUTCFullYear() : dateLabel(day),
		},
		grid: { color: "#ffffff0d" },
	};
}

module.exports = function netLines(Chart, isolatedPoint, openAward) {
	const canvas = document.getElementById("netLinesChart");
	const overlay = document.getElementById("netMarkers");
	const info = document.getElementById("netInfo");
	const total = document.getElementById("netTotal");
	let chart, previous;
	const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

	return function render({ labels, cumulative }, awards) {
		// A settings change or a failed run often leaves thousands of points unchanged.
		const medals = JSON.stringify(awards);
		if (previous && previous.medals === medals && same(labels, previous.labels) &&
			same(cumulative, previous.cumulative)) return;
		previous = { labels, cumulative, medals };
		chart?.destroy();
		chart = null;
		overlay.replaceChildren();
		const hint = awards.length
			? "Select a medal to see its earned date."
			: "Lifetime additions minus deletions since tracking began. Negative values indicate a net decrease.";
		const reset = () => { info.textContent = hint; };
		reset();
		canvas.onmouseleave = reset;
		total.textContent = labels.length ? count(cumulative.at(-1)) : "";
		if (!labels.length) return;

		const days = labels.map(dayNumber);
		const netByDate = new Map(labels.map((date, i) => [date, cumulative[i]]));
		const pins = [...awards].sort((a, b) => a.date.localeCompare(b.date) || a.threshold - b.threshold)
			.map(({ threshold, name, date }) => {
				const day = dayNumber(date);
				const value = netByDate.get(date);
				const description = name + " \u00b7 " + count(threshold) + " net lines \u00b7 Earned " + dateLabel(day);
				const pin = document.createElement("div");
				pin.className = "net-pin";
				pin.style.setProperty("--gem", artwork[threshold].gem);
				pin.innerHTML = '<svg class="net-link" aria-hidden="true"><path/><circle r="4"/></svg>' +
					'<button type="button" class="net-medal" aria-haspopup="dialog">' + shieldSVG(threshold) + "</button>";
				const button = pin.querySelector("button");
				button.dataset.threshold = threshold;
				button.dataset.date = date;
				button.setAttribute("aria-label", description);
				button.title = description;
				button.append(compact.format(threshold));
				button.onclick = () => openAward(threshold);
				button.onmouseenter = button.onfocus = () => { info.textContent = name + "  \u00b7  " + dateLabel(day); };
				button.onmouseleave = button.onblur = reset;
				overlay.append(pin);
				return { day, value, button, stem: pin.querySelector("path"), dot: pin.querySelector("circle") };
			});

		const first = Math.min(days[0], pins[0]?.day ?? Infinity);
		const last = Math.max(days.at(-1), pins.at(-1)?.day ?? -Infinity);
		const min = cumulative.reduce((n, v) => Math.min(n, v ?? 0), 0);
		const max = cumulative.reduce((n, v) => Math.max(n, v ?? 0), 0);
		// For a nearly vertical cluster, reserve a row rather than covering
		// the curve. Only the selected leader needs to span the whole chart.
		const steep = pins.some(a => pins.some(b => Math.abs(a.day - b.day) < (last - first) * .05 &&
			a.value != null && b.value != null && Math.abs(a.value - b.value) > (max - min) * .45));
		let band;
		function reserveSpace(chart) {
			band = pins.length > 0 && (steep || chart.height < 195);
			chart.options.layout.padding.top = band ? 55 : 6;
			overlay.classList.toggle("band", band);
		}

		function position(chart) {
			if (!pins.length) return;
			const { x, y } = chart.scales;
			const area = chart.chartArea;
			const anchors = pins.map(({ day, value }) => ({
				x: x.getPixelForValue(day),
				// Historical corrections can leave a permanent award without
				// a recorded value. Attach it to the date axis in that case.
				y: value == null ? area.bottom : y.getPixelForValue(value),
			}));
			const boxes = layoutPins(anchors, area, chart.getDatasetMeta(0).data, band);
			pins.forEach(({ button, stem, dot, value }, i) => {
				const { x, y } = anchors[i];
				const { left, top, width, height, cx, join, bend, shared } = boxes[i];
				Object.assign(button.style, {
					left: left + "px", top: top + "px", width: width + "px", height: height + "px",
				});
				button.style.setProperty("--icon", Math.min(width - 2, height - 16) + "px");
				const start = "M" + x + " " + y;
				const leader = shared ? " V" + bend + " H" + cx : " L" + cx + " " + bend;
				stem.setAttribute("d", start + leader + " V" + join);
				stem.classList.toggle("shared", shared);
				if (value == null) stem.setAttribute("stroke-dasharray", "3 3");
				dot.setAttribute("cx", x);
				dot.setAttribute("cy", y);
			});
		}

		chart = new Chart(canvas, {
			type: "line",
			data: {
				labels: days,
				datasets: [{
					label: "Cumulative net lines", data: cumulative, borderColor: "#74d6e9",
					borderWidth: 2.3, pointRadius: isolatedPoint, pointHoverRadius: 4,
					pointBackgroundColor: "#74d6e9", fill: false, spanGaps: false,
				}],
			},
			plugins: [{ id: "earnedMedals", beforeLayout: reserveSpace, afterUpdate: position }],
			options: {
				animation: false, responsive: true, maintainAspectRatio: false,
				layout: { padding: { top: 6, right: 9, bottom: 1 } },
				scales: {
					x: timeAxis(first, last),
					y: {
						beginAtZero: true, grid: { color: "#ffffff12" },
						ticks: { color: "#bbb", maxTicksLimit: 8, callback: n => compact.format(n) },
					},
				},
				plugins: { legend: { display: false }, tooltip: { enabled: false } },
				interaction: { mode: "nearest", axis: "x", intersect: false },
				onHover(_, items) {
					if (!items.length) return reset();
					const i = items[0].index;
					info.textContent = dateLabel(days[i]) + " \u00b7 " + count(cumulative[i]) + " cumulative net lines";
				},
			},
		});
	};
};
