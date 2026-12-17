// Distinct colours for up to six individually visible repositories per period.
const palette = [
	"#55d5c8", "#ffb468", "#ac96ff", "#68b7ff", "#ff8398", "#cadd78",
	"#ec9bec", "#55c485", "#f8d478", "#8590ff", "#fa8964", "#74e1ff",
];
const othersColor = "#81899e";
const dates = new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
const count = n => n.toLocaleString();
const edits = n => count(n) + (n === 1 ? " edit" : " edits");
function share(value, total) {
	const percent = 100 * value / total;
	if (percent < .1) return "<0.1%";
	if (percent > 99.9 && percent < 100) return ">99.9%";
	return percent.toFixed(1) + "%";
}

function breakdown({ ids, values, labels, startDate, endDate }, names) {
	const total = values.reduce((sum, n) => sum + n, 0);
	const items = ids.map((id, i) => {
		const name = names.get(id);
		return {
			id, label: labels[i], name: labels[i] === name ? name : name + " #" + id,
			value: values[i], share: share(values[i], total),
		};
	});
	// The database ranks by edits, then by ID for ties. Group only when
	// at least two entries would be in Others.
	if (items.length > 6) {
		const children = items.splice(5);
		const value = children.reduce((sum, item) => sum + item.value, 0);
		items.push({
			name: "Others", label: "Others (" + count(children.length) + " repositories)",
			value, share: share(value, total), children, color: othersColor,
		});
	}
	return { items, total, range: dates.formatRange(Date.parse(startDate), Date.parse(endDate)) };
}

function colorBoth(month, year) {
	const colors = new Map();
	// Assign once across both charts, even when the order changes.
	for (const item of [...year.items, ...month.items]) {
		if (item.children) continue;
		if (!colors.has(item.id)) colors.set(item.id, palette[colors.size]);
		item.color = colors.get(item.id);
	}
	for (const item of [...year.items, ...month.items]) {
		for (const child of item.children ?? []) child.color = colors.get(child.id) ?? othersColor;
	}
}

function span(text, className) {
	const el = document.createElement("span");
	el.className = className;
	el.textContent = text;
	return el;
}

function entry(item) {
	const row = document.createElement("li");
	const content = document.createElement(item.children ? "button" : "div");
	content.className = "repo-row";
	content.style.setProperty("--swatch", item.color);
	content.append(span(item.name, "repo-name"));
	if (item.children) {
		content.type = "button";
		content.setAttribute("aria-haspopup", "dialog");
		content.setAttribute("aria-label", "Show " + item.label + ", " + edits(item.value) + ", " + item.share);
		content.append(span("(" + count(item.children.length) + ") ↗", "repo-more"));
	}
	content.append(span(count(item.value), "repo-count"), span(item.share, "repo-share"));
	row.append(content);
	return row;
}

module.exports = function repositories(Chart) {
	const tip = document.getElementById("repoTooltip");
	const dialog = document.getElementById("repoOthers");
	const list = dialog.querySelector("ol");
	let hovered;
	const hide = () => { hovered = null; tip.hidden = true; };
	dialog.querySelector("button").onclick = () => dialog.close();
	document.getElementById("pages").addEventListener("scroll", hide, { passive: true });
	window.addEventListener("resize", hide);
	window.addEventListener("blur", hide);
	document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });

	function show(item, x, y) {
		if (!item || dialog.open) return hide();
		if (hovered !== item) {
			hovered = item;
			tip.replaceChildren(span(item.label, "tip-label"), span(edits(item.value) + " · " + item.share, "tip-value"));
			tip.hidden = false;
		}
		tip.style.left = Math.max(8, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + "px";
		tip.style.top = (y + tip.offsetHeight + 18 < innerHeight ? y + 12 : Math.max(8, y - tip.offsetHeight - 12)) + "px";
	}

	function openOthers(panel, period, group) {
		hide();
		dialog.querySelector("h2").textContent = "Others · " + panel.querySelector("h3").textContent;
		dialog.querySelector("p").textContent = count(group.children.length) + " repositories · " +
			edits(group.value) + " · " + group.share + " of " + edits(period.total);
		list.replaceChildren(...group.children.map(item => entry({ ...item, name: item.label })));
		dialog.showModal();
		list.scrollTop = 0;
	}

	function render(panel, period) {
		const { items, total, range } = period;
		const canvas = panel.querySelector("canvas");
		const legend = panel.querySelector("ol");
		const center = panel.querySelector(".repo-total");
		panel.querySelector(".period span").textContent = range;
		Chart.getChart(canvas)?.destroy();
		legend.replaceChildren();
		center.hidden = !total;
		if (!total) return;
		const number = center.querySelector("strong");
		number.textContent = count(total);
		center.lastChild.textContent = total === 1 ? "edit" : "edits";
		number.style.setProperty("--digits", number.textContent.length);
		const open = i => {
			const group = items[i];
			if (group?.children) openOthers(panel, period, group);
		};
		const chart = new Chart(canvas, {
			type: "doughnut",
			data: {
				labels: items.map(item => item.label),
				datasets: [{
					data: items.map(item => item.value), backgroundColor: items.map(item => item.color),
					borderColor: "#18191c", borderWidth: 2, hoverBorderColor: "#ffffff",
				}],
			},
			options: {
				responsive: true, maintainAspectRatio: false, animation: false, cutout: "70%",
				plugins: { legend: { display: false }, tooltip: { enabled: false } },
				onHover(event, active) {
					const item = items[active[0]?.index];
					canvas.style.cursor = item?.children ? "pointer" : "";
					show(item, event.native.clientX, event.native.clientY);
				},
				onClick: (_, active) => open(active[0]?.index),
			},
		});
		canvas.onmouseleave = hide;
		items.forEach((item, i) => {
			const row = entry(item);
			row.onmouseenter = event => {
				chart.setActiveElements([{ datasetIndex: 0, index: i }]);
				chart.draw();
				show(item, event.clientX, event.clientY);
			};
			row.onmouseleave = () => {
				hide();
				chart.setActiveElements([]);
				chart.draw();
			};
			if (item.children) row.querySelector("button").onclick = () => open(i);
			legend.append(row);
		});
	}

	let previous;
	return ({ repoMonth, repoYear, calendar }) => {
		// Unrelated changes should not reset the open Others list or redraw the rings.
		const signature = JSON.stringify([repoMonth, repoYear]);
		if (previous === signature) return;
		previous = signature;
		hide();
		if (dialog.open) dialog.close();
		const names = new Map(calendar.repos.map(r => [r.id, r.name]));
		const month = breakdown(repoMonth, names);
		const year = breakdown(repoYear, names);
		colorBoth(month, year);
		document.querySelector(".comparison").style.setProperty("--rows", Math.max(1, month.items.length, year.items.length));
		render(document.getElementById("repoMonth"), month);
		render(document.getElementById("repoYear"), year);
	};
};
