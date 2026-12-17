const byId = id => document.getElementById(id);
const add = byId("add");
const save = byId("save");
const closeButton = byId("close");
let folders = [];
let saved = [];
let busy = false;

function showStatus(text, type = "") {
	byId("status").textContent = text;
	byId("status").className = type;
}

function render() {
	const dirty = JSON.stringify(folders) !== JSON.stringify(saved);
	add.disabled = busy;
	save.disabled = busy || (!dirty && !folders.length);
	save.textContent = dirty || !folders.length ? "Save & scan" : "Scan now";
	closeButton.textContent = dirty ? "Cancel" : "Close";
	byId("empty").hidden = folders.length > 0;
	const list = byId("folders");
	list.replaceChildren();
	for (const folder of folders) {
		const item = document.createElement("li");
		const description = document.createElement("div");
		const name = document.createElement("strong");
		name.textContent = folder.split(/[\\/]/).pop() || folder;
		description.append(name, folder);
		const remove = document.createElement("button");
		remove.textContent = "Remove";
		remove.disabled = busy;
		remove.setAttribute("aria-label", "Remove " + folder);
		remove.onclick = () => {
			folders = folders.filter(value => value !== folder);
			changed();
		};
		item.append(description, remove);
		list.append(item);
	}
}

function changed() {
	render();
	if (JSON.stringify(folders) === JSON.stringify(saved)) showStatus("No pending changes.");
	else if (!folders.length) showStatus("Saving will pause tracking. Your history will be kept.", "warning");
	else showStatus("Unsaved changes. Save to update tracking.");
}

function showResults(result) {
	saved = result.folders;
	folders = [...saved];
	const repos = result.repositories;
	const skipped = result.skipped || [];
	byId("count").textContent = repos.length + (repos.length === 1 ? " active repository" : " active repositories");
	byId("repos").replaceChildren(...(repos.length ? repos : ["No repositories found."]).map(row));
	byId("warnings").hidden = skipped.length === 0;
	byId("skipped").textContent = "Skipped locations (" + skipped.length + ")";
	byId("issues").replaceChildren(...skipped.map(issue => row(issue.path + " (" + issue.code + ")")));
	render();
}

function row(text) {
	const item = document.createElement("li");
	item.textContent = text;
	return item;
}

add.onclick = async () => {
	add.disabled = true;
	try {
		const picked = await window.settings.choose();
		if (!picked.length) return;
		const before = folders.length;
		for (const folder of picked) {
			if (!folders.some(value => value.toLowerCase() === folder.toLowerCase())) folders.push(folder);
		}
		if (before === folders.length) showStatus("These folders are already selected.");
		else changed();
	} catch (err) {
		showStatus("Could not open the folder picker. Please try again.", "warning");
	} finally {
		add.disabled = false;
	}
};

save.onclick = async () => {
	busy = true;
	render();
	closeButton.textContent = "Cancel scan";
	showStatus("Looking for Git repositories…");
	try {
		const result = await window.settings.scan(folders);
		if (result.error) return showStatus(result.error, "warning");
		showResults(result);
		if (result.skipped.length) {
			showStatus("Saved with skipped locations. Expand the list for details.", "warning");
			byId("warnings").scrollIntoView({ block: "nearest" });
		} else if (!folders.length) showStatus("Folders cleared. Tracking is paused.", "success");
		else if (!result.repositories.length) showStatus("Folders saved. No repositories found.", "warning");
		else showStatus("Scan complete. Folders saved.", "success");
	} catch (err) {
		showStatus("Scan failed. Please check the folders and try again.", "warning");
	} finally {
		busy = false;
		render();
	}
};

closeButton.onclick = () => window.close();
window.addEventListener("keydown", event => {
	if (event.key === "Escape") window.close();
});

window.settings.read().then(result => {
	showResults(result);
	showStatus("Scanning finds repositories without importing history.");
}).catch(() => showStatus("Could not load your settings. Close and try again.", "warning"));

// Schedule changes are independent of the pending folder selection.
const automatic = byId("automatic");
const time = byId("time");
const apply = byId("apply");
const message = byId("scheduleStatus");
let current;

function updateScheduleControls() {
	time.disabled = !automatic.checked;
	const changed = !current || automatic.checked !== current.enabled || time.value !== current.time;
	apply.disabled = !changed || !time.value || !time.validity.valid;
}

async function syncSchedule(changes) {
	automatic.disabled = time.disabled = apply.disabled = true;
	message.className = "";
	message.textContent = changes ? "Saving schedule…" : "Checking Windows Task Scheduler…";
	try {
		const result = await window.settings.schedule(changes);
		if (result.error) throw new Error(result.error);
		current = result;
		automatic.checked = current.enabled;
		time.value = current.time;
		message.textContent = current.enabled
			? "Scheduled daily at " + current.time + " local time. The dashboard can stay closed."
			: "Automatic tracking is off. You can still run the tracker manually.";
	} catch (error) {
		current = null;
		message.className = "warning";
		message.textContent = error.message;
	} finally {
		automatic.disabled = false;
		updateScheduleControls();
	}
}

automatic.onchange = time.oninput = updateScheduleControls;
apply.onclick = () => syncSchedule({ enabled: automatic.checked, time: time.value });
syncSchedule();
