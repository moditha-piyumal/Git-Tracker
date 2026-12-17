const { artwork, shieldSVG } = require("./medalArt");

const number = n => n.toLocaleString("en-US");
const compact = n => n >= 1e6 ? n / 1e6 + "M" : n / 1000 + "K";
const earnedOn = new Intl.DateTimeFormat("en-GB", {
	day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

// Replay only the visual effect. Earning a medal is exclusively the tracker's job.
function animate(holder, threshold) {
	holder.replaceChildren();
	const wave = document.createElement("div");
	wave.className = "medal-wave";
	const hero = document.createElement("div");
	hero.className = "medal-hero";
	hero.innerHTML = shieldSVG(threshold);
	holder.append(wave, hero);
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	for (let i = 0; i < 22; i++) {
		const ray = document.createElement("i");
		ray.style.transform = "rotate(" + i * 360 / 22 + "deg)";
		ray.style.setProperty("--delay", 160 + i % 4 * 43 + "ms");
		ray.style.setProperty("--distance", i % 3 === 0 ? "62cqw" : "54cqw");
		holder.append(ray);
	}
}

function stage(root, medal) {
	root.style.setProperty("--gem", artwork[medal.threshold].gem);
	root.querySelector("h2").textContent = medal.name;
	root.querySelector(".medal-lines").textContent = number(medal.threshold) + " cumulative net lines";
	animate(root.querySelector(".medal-holder"), medal.threshold);
}

module.exports = function achievements() {
	const strip = document.getElementById("awards");
	const dialog = document.getElementById("gallery");
	const grid = document.getElementById("medalGrid");
	const toast = document.getElementById("unlock");
	const replay = document.getElementById("replayMedal");
	let medals = [], selected, active, timer, previous;
	const queue = [];
	const shown = new Set();
	// The local receipt suppresses duplicate celebrations across launches. It
	// cannot grant an award or change the original date stored in SQLite.
	function remember(medal) {
		const key = "git-tracker:medal:" + medal.threshold;
		shown.add(medal.threshold);
		try { localStorage.setItem(key, medal.date); } catch { /* Session only. */ }
	}
	function seen(medal) {
		if (shown.has(medal.threshold)) return true;
		try { return localStorage.getItem("git-tracker:medal:" + medal.threshold) === medal.date; }
		catch { return false; }
	}

	function select(index) {
		selected = index;
		const medal = medals[index];
		stage(dialog, medal);
		dialog.querySelector(".medal-kicker").textContent =
			"Milestone " + String(index + 1).padStart(2, "0") + " / " + medals.length;
		document.getElementById("medalState").textContent = medal.date
			? "Earned " + earnedOn.format(new Date(medal.date))
			: medal.state === "next" ? "Next milestone · Locked" : "Locked";
		replay.querySelector("span").textContent = medal.date ? "Replay unlock" : "Preview animation";
		Array.from(grid.children).forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
	}
	function open(index) {
		if (active) dismiss();
		dialog.showModal();
		select(index);
	}

	function dismiss() {
		clearTimeout(timer);
		toast.hidden = true;
		active = null;
	}
	function advance() {
		if (active || dialog.open || document.hidden || !queue.length) return;
		active = queue.shift();
		remember(active);
		toast.hidden = false;
		stage(toast, active);
		timer = setTimeout(() => {
			dismiss();
			advance();
		}, 5200);
	}

	// Queue consecutive crossings, including awards from unattended daily runs.
	// A hidden dashboard waits until it is visible before starting the next one.
	document.addEventListener("visibilitychange", advance);
	toast.querySelector(".close-medal").onclick = () => { dismiss(); advance(); };
	toast.querySelector(".view-medal").onclick = () => open(active.index);
	replay.onclick = () => animate(dialog.querySelector(".medal-holder"), medals[selected].threshold);
	dialog.querySelector(".close-medal").onclick = () => dialog.close();
	dialog.addEventListener("close", advance);

	function button(medal, tile) {
		const { name, threshold, index, date, state } = medal;
		const el = document.createElement("button");
		el.type = "button";
		el.className = (tile ? "medal-tile " : "medal ") + state;
		const note = date ? "Earned " + date : state === "next" ? "Next milestone" : "Locked";
		el.dataset.label = name + " · " + number(threshold) + " net lines · " + note;
		el.setAttribute("aria-label", el.dataset.label);
		el.innerHTML = shieldSVG(threshold);
		if (tile) {
			el.append(compact(threshold));
			el.title = el.dataset.label;
		} else {
			el.setAttribute("aria-haspopup", "dialog");
		}
		el.onclick = () => tile ? select(index) : open(index);
		return el;
	}

	function render({ milestones, awards, preview, restored }) {
		// Preserve focus and avoid rebuilding twenty SVG shields for a routine refresh.
		const signature = JSON.stringify([milestones, awards, preview]);
		if (!restored && signature === previous) return;
		previous = signature;
		const earned = new Map(awards.map(a => [a.threshold, a.date]));
		const next = milestones.findIndex(([threshold]) => !earned.has(threshold));
		medals = milestones.map(([threshold, name], index) => {
			const date = earned.get(threshold);
			const state = date ? "earned" : index === next ? "next" : "locked";
			return { threshold, name, date, state, index };
		});
		document.getElementById("awardCount").textContent = awards.length + " / " + medals.length;
		strip.replaceChildren(...medals.map(m => button(m, false)));
		grid.replaceChildren(...medals.map(m => button(m, true)));
		if (dialog.open) select(selected);
		if (preview) return;
		queue.length = 0;
		for (const medal of medals) {
			if (!medal.date) continue;
			if (restored) remember(medal);
			else if (!seen(medal)) queue.push(medal);
		}
		advance();
	}

	function openAward(threshold) {
		const index = medals.findIndex(medal => medal.threshold === threshold && medal.date);
		if (index >= 0) open(index);
	}
	return { render, openAward };
};
