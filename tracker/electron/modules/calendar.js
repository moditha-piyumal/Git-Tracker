const months = "January February March April May June July August September October November December".split(" ");
const arrows = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const level = edits => edits === 0 ? 0 : edits < 50 ? 1 : edits < 100 ? 2 : edits < 250 ? 3 : edits < 500 ? 4 : 5;
const byId = id => document.getElementById(id);

function repositorySearch(change) {
	const input = byId("calendarRepo");
	const menu = byId("calendarOptions");
	const all = { id: null, name: "All repositories", path: "" };
	let options = [], matches = [], selected = all, cursor = -1;
	function dismiss() {
		menu.hidden = true;
		input.setAttribute("aria-expanded", "false");
		input.removeAttribute("aria-activedescendant");
		input.value = selected.id === null ? "" : selected.name;
		input.title = selected.path;
		cursor = -1;
	}
	function choose(repo) {
		const changed = selected.id !== repo.id;
		selected = repo;
		dismiss();
		if (changed) change(repo);
	}
	function open(query) {
		const text = query.trim().toLowerCase();
		matches = options.filter(repo => repo.name.toLowerCase().includes(text) || repo.path.toLowerCase().includes(text));
		cursor = -1;
		input.removeAttribute("aria-activedescendant");
		input.setAttribute("aria-expanded", "true");
		menu.replaceChildren(...matches.map(repo => {
			const item = document.createElement("div");
			item.id = "repo-option-" + repo.id;
			item.setAttribute("role", "option");
			item.textContent = repo.name;
			if (repo.path) {
				const path = document.createElement("small");
				path.textContent = repo.path;
				item.title = repo.path;
				item.append(path);
			}
			item.onclick = () => choose(repo);
			return item;
		}));
		if (!matches.length) menu.textContent = "No matching repositories";
		menu.hidden = false;
		menu.scrollTop = 0;
	}
	menu.onmousedown = e => e.preventDefault();
	input.onfocus = () => { input.select(); open(""); };
	input.onclick = () => { if (menu.hidden) { input.select(); open(""); } };
	input.onblur = dismiss;
	input.oninput = () => open(input.value);
	input.onkeydown = event => {
		const key = event.key;
		if (key === "Escape") return dismiss();
		if (key === "Enter" && !menu.hidden && matches.length) {
			event.preventDefault();
			return choose(matches[Math.max(cursor, 0)]);
		}
		if (key !== "ArrowDown" && key !== "ArrowUp") return;
		event.preventDefault();
		if (menu.hidden) open("");
		if (!matches.length) return;
		menu.children[cursor]?.removeAttribute("aria-selected");
		const step = key === "ArrowDown" ? 1 : -1;
		if (cursor < 0 && step < 0) cursor = 0;
		cursor = (cursor + step + matches.length) % matches.length;
		const item = menu.children[cursor];
		item.setAttribute("aria-selected", "true");
		input.setAttribute("aria-activedescendant", item.id);
		item.scrollIntoView({ block: "nearest" });
	};
	return {
		dismiss,
		update(repos) {
			const counts = new Map();
			for (const r of repos) counts.set(r.name, (counts.get(r.name) || 0) + 1);
			options = [all, ...repos.map(r => ({
				...r, name: counts.get(r.name) > 1 ? r.name + " #" + r.id : r.name,
			}))];
			selected = options.find(r => r.id === selected.id) || all;
			dismiss();
			return selected;
		},
	};
}

module.exports = function calendar(ipc) {
	const grid = byId("months");
	const readout = byId("calendarReadout");
	const previous = byId("previousYear"), next = byId("nextYear");
	let meta, year, repo, picked, active = false, stale = true, request = 0;
	const search = repositorySearch(value => { repo = value; invalidate(); });
	const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

	function show(cell) {
		readout.textContent = cell.getAttribute("aria-label");
	}
	function pick(cell) {
		if (picked && picked !== cell) {
			picked.tabIndex = -1;
			picked.classList.remove("picked");
		}
		cell.tabIndex = 0;
		cell.classList.add("picked");
		picked = cell;
		show(cell);
	}
	grid.onpointerover = event => {
		if (event.target.matches(".day")) show(event.target);
	};
	grid.onpointerout = event => {
		if (picked && event.target.matches(".day")) show(picked);
	};
	grid.addEventListener("focusin", event => {
		if (event.target.matches(".day")) pick(event.target);
	});
	grid.onclick = event => {
		if (event.target.matches(".day")) pick(event.target);
	};
	grid.onkeydown = event => {
		const step = arrows[event.key];
		if (!step || !picked) return;
		event.preventDefault();
		const cells = Array.from(grid.querySelectorAll(".day"));
		const target = cells[cells.indexOf(picked) + step];
		if (target) {
			pick(target);
			target.focus();
		}
	};

	function paint(days) {
		const selected = picked?.dataset.date;
		let latest;
		const fragment = document.createDocumentFragment();
		const pending = repo.id === null ? meta.repos.some(r => r.active) : repo.active;
		for (const [month, name] of months.entries()) {
			const block = document.createElement("div");
			block.className = "month";
			const title = document.createElement("h3");
			title.textContent = name;
			block.append(title);
			const cells = document.createElement("div");
			cells.className = "days";
			for (const letter of "MTWTFSS") {
				const label = document.createElement("span");
				label.textContent = letter;
				label.setAttribute("aria-hidden", "true");
				cells.append(label);
			}
			// Treat local calendar labels as UTC for arithmetic, avoiding DST shifts.
			const first = new Date(Date.UTC(year, month, 1));
			const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
			for (let day = 1; day <= length; day++) {
				const cell = document.createElement("button");
				if (day === 1) cell.style.gridColumnStart = (first.getUTCDay() + 6) % 7 + 1;
				const date = new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
				cell.className = "day";
				cell.dataset.date = date;
				cell.tabIndex = -1;
				const edits = days[date];
				let detail;
				if (edits !== undefined) {
					cell.dataset.level = level(edits);
					latest = cell;
					detail = edits.toLocaleString() + (edits === 1 ? " edit" : " edits");
				} else if (date > meta.today) {
					cell.classList.add("future");
					detail = "Upcoming";
				} else {
					cell.classList.add("untracked");
					detail = date === meta.today && pending ? "Scan pending" : "Untracked";
				}
				if (date === meta.today) cell.setAttribute("aria-current", "date");
				cell.setAttribute("aria-label", name + " " + day + " \u00b7 " + detail);
				cells.append(cell);
			}
			block.append(cells);
			fragment.append(block);
		}
		// Rapid filter and year changes replace any unfinished fade.
		stopEffects();
		grid.replaceChildren(fragment);
		pick(grid.querySelector('[data-date="' + selected + '"]') ||
			latest || grid.querySelector('[aria-current="date"]') || grid.querySelector(".day"));
		// One short fade for the whole grid. Never run an animation per date.
		if (!motion.matches) grid.animate([{ opacity: .58 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
	}

	function stopEffects() {
		for (const animation of grid.getAnimations({ subtree: true })) animation.cancel();
	}
	motion.addEventListener("change", stopEffects);
	async function load() {
		if (!meta || !active || document.hidden || !stale) return;
		stale = false;
		const id = ++request;
		readout.textContent = "Loading calendar\u2026";
		try {
			const result = await ipc.invoke("get-calendar-days", year, repo.id);
			if (id !== request) return;
			if (!result.ok) throw new Error(result.message);
			if (!active || document.hidden) { stale = true; return; }
			paint(result.days);
		} catch (error) {
			if (id !== request) return;
			grid.replaceChildren();
			readout.textContent = "Could not load calendar. Reopen this chart to retry.";
			console.error("Calendar error", error);
			stale = true;
		}
	}
	function invalidate() {
		request++;
		stale = true;
		byId("calendarYear").textContent = year;
		previous.disabled = year <= meta.firstYear;
		next.disabled = year >= Number(meta.today.slice(0, 4));
		load();
	}
	previous.onclick = () => { year--; invalidate(); };
	next.onclick = () => { year++; invalidate(); };
	function visibility() {
		if (active && !document.hidden) load();
		else { stopEffects(); search.dismiss(); }
	}
	document.addEventListener("visibilitychange", visibility);
	return {
		setActive(value) {
			if (active === value) return;
			active = value;
			visibility();
		},
		refresh(data) {
			const latest = Number(data.today.slice(0, 4));
			if (!meta || year === Number(meta.today.slice(0, 4))) year = latest;
			year = Math.max(data.firstYear, Math.min(year, latest));
			meta = data;
			repo = search.update(meta.repos);
			invalidate();
		},
	};
};
