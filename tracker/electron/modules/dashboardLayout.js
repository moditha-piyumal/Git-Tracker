// Keep the browser's native scroll snap for wheels, touchpads and touch.
// Direct jumps and keyboard navigation share the same list of chart sections.
function navigation(onChange) {
	const pages = document.getElementById("pages");
	const nav = document.getElementById("chartNav");
	const sections = Array.from(pages.querySelectorAll("section"));
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	const jump = top => pages.scrollTo({ top, behavior: reduced.matches ? "instant" : "smooth" });
	const dots = sections.map((section, index) => {
		const dot = document.createElement("button");
		dot.type = "button";
		dot.dataset.label = section.querySelector("h2").textContent;
		dot.setAttribute("aria-label", dot.dataset.label);
		dot.setAttribute("aria-controls", section.id);
		dot.addEventListener("click", () => jump(sections[index].offsetTop));
		nav.append(dot);
		return dot;
	});
	function current() {
		const center = pages.scrollTop + pages.clientHeight / 2;
		return Math.max(0, sections.findLastIndex(s => s.offsetTop <= center));
	}
	let active;
	function sync() {
		const index = current();
		if (index === active) return;
		active = index;
		onChange(sections[index].id);
		dots.forEach((dot, i) => {
			if (i === index) dot.setAttribute("aria-current", "page");
			else dot.removeAttribute("aria-current");
		});
	}
	pages.addEventListener("scroll", sync, { passive: true });
	new ResizeObserver(sync).observe(pages);
	sync();
	document.addEventListener("keydown", event => {
		if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
			document.querySelector("dialog[open]") || event.target.closest?.("input, textarea, select, [contenteditable=true]")) return;
		const { key } = event;
		if (!["PageUp", "PageDown", "Home", "End"].includes(key)) return;
		event.preventDefault();
		if (key === "Home") return jump(0);
		if (key === "End") return jump(pages.scrollHeight);
		const i = current();
		const page = sections[i];
		const top = page.offsetTop;
		const bottom = Math.max(top, top + page.offsetHeight - pages.clientHeight);
		// Let the user read the lower half of an oversized page before leaving it.
		if (key === "PageDown") {
			if (pages.scrollTop < bottom - 2) jump(Math.min(bottom, pages.scrollTop + pages.clientHeight));
			else if (sections[i + 1]) jump(sections[i + 1].offsetTop);
		} else if (pages.scrollTop > top + 2) {
			jump(Math.max(top, pages.scrollTop - pages.clientHeight));
		} else if (i > 0) {
			jump(Math.max(sections[i - 1].offsetTop, top - pages.clientHeight));
		}
	});
}

function backupStatus(state) {
	const label = document.getElementById("backupStatus");
	label.hidden = !state;
	if (!state) return;
	const warning = state.warning || state.pending;
	label.dataset.state = warning ? "warning" : state.enabled && state.lastCopied ? "ok" : "off";
	label.textContent = warning ? "Check backups" : !state.enabled ? "Daily backup off" :
		state.lastCopied ? "Backup copied" : "Awaiting backup";
	label.title = state.warning || (state.pending ? state.pending + " pending backups" :
		state.lastCopied ? "Last copy to sync folder " + new Date(state.lastCopied).toLocaleString() : "No synced copy yet");
}

function emptyStates(data, preview, openSettings, run) {
	const noHistory = !data.totalDays;
	for (const wrap of document.querySelectorAll(".chart-wrap")) {
		wrap.querySelector(".empty")?.remove();
		const canvas = wrap.querySelector("canvas");
		const id = canvas.id;
		let message;
		if (id === "runTimelineChart") {
			if (!data.timeline.labels.length) message = "No tracker runs yet";
			else if (data.timeline.durations.every(n => n == null)) message = "No durations recorded for these runs";
		} else if (id === "repoMonthChart" && !data.repoMonth.values.length) {
			message = "No edits in the last 30 days";
		} else if (id === "repoYearChart" && !data.repoYear.values.length) {
			message = "No edits in the last year";
		} else if (noHistory) {
			message = "No activity recorded yet";
		} else if (id === "commitsChart" && data.commits.commits.every(n => n === null)) {
			message = "No data for the last 30 days";
		}
		canvas.hidden = Boolean(message);
		if (!message) continue;
		const panel = document.createElement("div");
		panel.className = "empty";
		panel.innerHTML = '<svg aria-hidden="true" viewBox="0 0 32 32"><rect x="4" y="4" width="24" height="24" rx="6"/><path d="M10 22V16M16 22V10M22 22V13"/></svg>';
		const title = document.createElement("strong");
		title.textContent = message;
		panel.append(title);
		if (noHistory && !preview && id === "dailyEditsChart") {
			const detail = document.createElement("p");
			detail.textContent = data.canTrack ? "Run the tracker to see your first day of activity." :
				"Choose the folders that contain your Git repositories to start tracking.";
			const button = document.createElement("button");
			button.textContent = data.canTrack ? "Run Tracker Now" : "Choose folders";
			button.onclick = data.canTrack ? run : openSettings;
			panel.append(detail, button);
		}
		wrap.append(panel);
	}
}

module.exports = { navigation, backupStatus, emptyStates };
