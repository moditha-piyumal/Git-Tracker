const backupPage = byId("backupPage");
const trackingTab = byId("trackingTab");
const backupTab = byId("backupTab");
const dailyBackup = byId("dailyBackup");
const backupControls = backupPage.querySelectorAll("input, button");
let working = false;

function formatTime(value) {
	return value ? new Date(value).toLocaleString() : "None yet";
}

async function backupAction(action, value) {
	if (working) return;
	working = true;
	trackingTab.disabled = true;
	for (const input of backupControls) input.disabled = true;
	showStatus(action === "now" ? "Encrypting and checking your backup…" : "Loading…");
	try {
		const state = await window.settings.backup(action, value);
		dailyBackup.checked = state.enabled;
		byId("backupPath").textContent = state.folder || "Choose a private folder in Google Drive for desktop.";
		byId("lastLocal").textContent = formatTime(state.lastLocal);
		byId("lastCopied").textContent = formatTime(state.lastCopied);
		byId("pending").textContent = state.pending;
		const warning = state.error || state.warning;
		if (warning) showStatus(warning, "warning");
		else showStatus(state.message || "Backups are encrypted on this PC before copying.", "success");
	} catch {
		showStatus("Could not read backup settings. Check your local profile.", "warning");
	} finally {
		working = false;
		trackingTab.disabled = false;
		for (const input of backupControls) input.disabled = false;
	}
}

function changePage(backups) {
	if (busy || working) return;
	byId("trackingPage").hidden = backups;
	backupPage.hidden = !backups;
	save.hidden = backups;
	trackingTab.setAttribute("aria-pressed", String(!backups));
	backupTab.setAttribute("aria-pressed", String(backups));
	if (backups) {
		closeButton.textContent = "Close";
		backupAction("status");
	} else changed();
}

trackingTab.onclick = () => changePage(false);
backupTab.onclick = () => changePage(true);
dailyBackup.onchange = () => backupAction("automatic", dailyBackup.checked);
byId("destination").onclick = () => backupAction("destination");
byId("backupNow").onclick = () => backupAction("now");
byId("exportKey").onclick = () => backupAction("export");
byId("localBackups").onclick = () => backupAction("local");
byId("restore").onclick = () => backupAction("restore");
