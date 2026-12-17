// Run with Electron. Use a simulated picker and schedule to isolate the Windows profile.
const { app, BrowserWindow, dialog } = require("electron");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "settings-"));
process.env.APPDATA = scratch;
delete process.env.GIT_TRACKER_DB_PATH;
app.setPath("userData", scratch);
app.disableHardwareAcceleration();
app.on("browser-window-created", (_, win) => {
	win.setOpacity(0);
	win.webContents.setBackgroundThrottling(false);
	win.webContents.on("preload-error", (_, file, error) => console.error(file, error));
});

let scheduleState = { time: "23:00", enabled: true, registered: true };
require("../schedule").schedule = async changes => {
	if (changes) scheduleState = { ...changes, registered: true };
	return scheduleState;
};

const folders = ["Personal projects", "Work"].map(name => path.join(scratch, name));
for (const folder of folders) {
	fs.mkdirSync(folder);
	execFileSync("git", ["init", "-q"], { cwd: folder, windowsHide: true });
}
let picks = 0;
dialog.showOpenDialog = async (_, options) => {
	assert.deepEqual(options.properties, ["openDirectory", "multiSelections"]);
	picks++;
	return { canceled: picks === 1, filePaths: picks === 1 ? [] : folders };
};

async function until(fn, description) {
	for (let n = 0; n < 100; n++) {
		const value = await fn();
		if (value) return value;
		await delay(75);
	}
	throw new Error("Timed out waiting for " + description);
}

const js = (win, code) => win.webContents.executeJavaScript(code);
const click = (win, id) => js(win, "document.getElementById('" + id + "').click()");
const waitFor = (win, code) => until(() => js(win, code), code);

async function run() {
	const dashboard = await until(() => BrowserWindow.getAllWindows()[0], "dashboard");
	await waitFor(dashboard, "document.querySelector('#statusBanner')?.textContent.includes('Settings')");
	async function open() {
		await click(dashboard, "settingsBtn");
		const win = await until(() => dashboard.getChildWindows()[0], "settings window");
		await waitFor(win, "document.getElementById('add')?.disabled === false");
		return win;
	}
	const win = await open();
	await waitFor(win, "document.getElementById('automatic').checked");
	assert.equal(await js(win, "document.getElementById('time').value"), "23:00");
	await js(win, "document.getElementById('time').value = '21:35'; document.getElementById('time').dispatchEvent(new Event('input'))");
	await click(win, "apply");
	await waitFor(win, "document.getElementById('scheduleStatus').textContent.includes('21:35')");
	assert.equal(scheduleState.time, "21:35");
	await click(win, "automatic");
	await click(win, "apply");
	await waitFor(win, "document.getElementById('scheduleStatus').textContent.includes('is off')");
	assert.equal(scheduleState.enabled, false);
	await click(win, "automatic");
	await js(win, "document.getElementById('time').value = '23:00'; document.getElementById('time').dispatchEvent(new Event('input'))");
	await click(win, "apply");
	await waitFor(win, "document.getElementById('scheduleStatus').textContent.includes('23:00')");
	assert.equal(scheduleState.enabled, true);
	assert.ok(await js(win, "document.getElementById('save').disabled"));
	await click(win, "add");
	await waitFor(win, "!document.getElementById('add').disabled");
	assert.equal(await js(win, "document.querySelectorAll('#folders li').length"), 0);
	await click(win, "add");
	await waitFor(win, "document.querySelectorAll('#folders li').length === 2");
	await click(win, "save");
	await waitFor(win, "document.getElementById('count').textContent === '2 active repositories'");
	await waitFor(dashboard, "!document.querySelector('#runBtn').disabled");
	await delay(200);
	if (process.argv.includes("--capture")) {
		try {
			win.showInactive();
			win.webContents.invalidate();
			await delay(300);
			const image = await win.webContents.capturePage();
			fs.writeFileSync(path.join(temp, "daily-settings-preview.png"), image.toPNG());
		} catch (err) {
			console.warn("Optional preview unavailable", err.message);
		}
	}
	// Exercise the real backup IPC and Windows key store using an isolated destination.
	const sync = path.join(scratch, "Private backups");
	fs.mkdirSync(sync);
	dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [sync] });
	await click(win, "backupTab");
	await waitFor(win, "!document.getElementById('destination').disabled");
	await click(win, "destination");
	await waitFor(win, "document.getElementById('backupPath').textContent.includes('Private backups')");
	await click(win, "dailyBackup");
	await waitFor(win, "!document.getElementById('dailyBackup').disabled");
	// Save a dated award in the test archive only. A restore must display it
	// without treating this previously earned medal as a new unlock.
	const { awardKey } = require("../utils/metrics");
	const sample = require("../db").openDatabase();
	sample.prepare("INSERT INTO settings(key,value) VALUES (?,?)").run(awardKey, JSON.stringify({10000:"2024-02-29"}));
	await click(win, "backupNow");
	await waitFor(win, "document.getElementById('status').textContent.includes('Encrypted copy verified')");
	sample.prepare("DELETE FROM settings WHERE key=?").run(awardKey);
	sample.close();
	const [archive] = fs.readdirSync(sync);
	assert.ok(archive.endsWith(".gtbackup"));
	if (process.argv.includes("--capture")) {
		await delay(300);
		const image = await win.webContents.capturePage();
		fs.writeFileSync(path.join(temp, "backup-settings-preview.png"), image.toPNG());
	}
	dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(sync, "should-not-save.gtkey") });
	await click(win, "exportKey");
	await waitFor(win, "document.getElementById('status').textContent.includes('private location')");
	assert.equal(fs.readdirSync(sync).length, 1);
	dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path.join(sync, archive)] });
	let confirmed = false;
	dialog.showMessageBox = async () => {
		confirmed = true;
		return { response: 0 };
	};
	await click(win, "restore");
	await until(() => confirmed, "restore confirmation");
	await waitFor(win, "!document.getElementById('restore').disabled");
	await click(win, "trackingTab");
	const db = require("../db").openReader();
	assert.equal(db.prepare("SELECT count(*) FROM daily_totals").pluck().get(), 0);
	await click(win, "close");
	await until(() => win.isDestroyed(), "close");
	const reopened = await open();
	await waitFor(reopened, "document.getElementById('automatic').checked");
	assert.equal(await js(reopened, "document.getElementById('time').value"), "23:00");
	assert.equal(await js(reopened, "document.querySelectorAll('#folders li').length"), 2);
	await js(reopened, "document.querySelector('#folders button').click()");
	await click(reopened, "save");
	await waitFor(reopened, "document.getElementById('count').textContent === '1 active repository'");
	await js(reopened, "document.querySelector('#folders button').click()");
	await click(reopened, "save");
	await waitFor(dashboard, "document.querySelector('#runBtn').disabled && document.querySelector('#statusBanner').textContent.includes('Settings')");
	assert.equal(db.prepare("SELECT count(*) FROM repos WHERE is_active = 1").pluck().get(), 0);
	assert.equal(db.prepare("SELECT count(*) FROM runs").pluck().get(), 0);
	db.close();
	await click(reopened, "backupTab");
	await waitFor(reopened, "document.getElementById('dailyBackup').checked");
	dialog.showMessageBox = async () => ({ response: 1 });
	await click(reopened, "restore");
	await until(() => reopened.isDestroyed(), "restoration");
	const verify = require("../db").openReader();
	assert.equal(verify.prepare("SELECT count(*) FROM repos WHERE is_active = 1").pluck().get(), 2);
	verify.close();
	await waitFor(dashboard, "document.querySelectorAll('#awards .earned').length === 1");
	assert.equal(await js(dashboard, "document.querySelector('#unlock').hidden"), true);
	await js(dashboard, "refreshDashboard()");
	assert.equal(await js(dashboard, "document.querySelector('#unlock').hidden"), true);
	console.log("Restored medals appeared without a new unlock.");
	console.log("Encrypted backup, key protection, restore cancel and restore confirmation passed.");
	console.log("Schedule time, disable, enable, folder selection, cancellation, save, reopen and removal passed.");
}

require("../electron/main");
app.whenReady().then(run).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
