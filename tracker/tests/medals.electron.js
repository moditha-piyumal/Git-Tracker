// Run in development Electron. The test profile never uses the scheduled task.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const fs = require("node:fs");
const path = require("node:path");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "medals-"));
console.log("Test profile", scratch);
process.env.APPDATA = scratch;
delete process.env.GIT_TRACKER_DB_PATH;
app.setPath("userData", scratch);
app.disableHardwareAcceleration();
app.on("browser-window-created", (_, win) => {
	win.setOpacity(0);
	win.webContents.setBackgroundThrottling(false);
});
require("../electron/main");

async function until(check, description) {
	for (let i = 0; i < 80; i++) {
		if (await check()) return;
		await delay(50);
	}
	throw new Error("Timed out waiting for " + description);
}

async function test() {
	await until(() => BrowserWindow.getAllWindows().length, "dashboard");
	const win = BrowserWindow.getAllWindows()[0];
	win.showInactive();
	const js = code => win.webContents.executeJavaScript(code);
	const click = selector => js("document.querySelector(" + JSON.stringify(selector) + ").click()");
	const waitFor = code => until(() => js(code), code);
	await waitFor("document.querySelectorAll('#awards .medal').length === 10 && !document.hidden");
	assert.equal(await js("document.querySelectorAll('#awards .next').length"), 1);
	assert.equal(await js("document.querySelectorAll('#awards .locked').length"), 9);
	const { recordMilestones, dashboard } = require("../utils/metrics");
	const { localDay } = require("../activity");
	const db = require("../db").openDatabase();
	const today = localDay(new Date());
	const state = () => dashboard(db, today).awards;
	const earn = n => {
		db.prepare("INSERT OR REPLACE INTO daily_totals(date_yyyy_mm_dd,insertions,deletions) VALUES (?,?,0)").run(today, n);
		recordMilestones(db, today);
	};
	const motion = async value => {
		await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-reduced-motion", value }],
		});
		await waitFor("matchMedia('(prefers-reduced-motion: " + value + ")').matches");
	};
	win.webContents.debugger.attach();
	await motion("no-preference");
	await click("#awards button:last-child");
	assert.equal(await js("document.querySelector('#gallery h2').textContent"), "The Eternal Architect");
	assert.equal(await js("document.querySelector('#medalState').textContent"), "Locked");
	await click("#replayMedal");
	assert.deepEqual(state(), []);
	assert.equal(await js("document.querySelectorAll('#gallery .medal-holder i').length"), 22);
	assert.ok(await js("document.querySelector('#gallery').getAnimations({subtree:true}).some(a => a.animationName === 'medal-glint')"));
	assert.equal(await js("new Set([...document.querySelectorAll('svg [id]')].map(e => e.id)).size === document.querySelectorAll('svg [id]').length"), true);
	await click("#gallery .close-medal");

	// Simulate a separate process committing two crossings while the dashboard is away.
	earn(20000);
	win.emit("focus");
	await waitFor("!document.querySelector('#unlock').hidden");
	assert.equal(await js("document.querySelector('#unlock h2').textContent"), "The Rising Developer");
	await js("refreshDashboard()");
	await click("#unlock .view-medal");
	assert.ok(await js("document.querySelector('#medalState').textContent.startsWith('Earned ')"));
	assert.equal(await js("document.querySelector('#replayMedal span').textContent"), "Replay unlock");
	await click("#replayMedal");
	await click("#gallery .close-medal");
	await waitFor("!document.querySelector('#unlock').hidden && document.querySelector('#unlock h2').textContent === 'Code Craftsman'");
	await click("#unlock .close-medal");
	assert.equal(await js("document.querySelector('#unlock').hidden"), true);
	assert.equal(state().length, 2);
	earn(0);
	const loaded = new Promise(resolve => win.webContents.once("did-finish-load", resolve));
	win.reload();
	await loaded;
	await waitFor("document.querySelectorAll('#awards .earned').length === 2");
	assert.equal(await js("document.querySelector('#unlock').hidden"), true);
	console.log("Locked preview, replay, focus refresh, queue order, decline and reload passed.");

	await motion("reduce");
	earn(5000000);
	await js("refreshDashboard()");
	assert.equal(await js("document.querySelectorAll('#awards .earned').length"), 10);
	for (const medal of state().slice(2)) {
		assert.equal(await js("document.querySelector('#unlock h2').textContent"), medal.name);
		assert.equal(await js("document.querySelector('#unlock').getAnimations({subtree:true}).length"), 0);
		await click("#unlock .close-medal");
	}
	assert.equal(await js("document.querySelector('#unlock').hidden"), true);
	await click("#awards button:last-child");
	assert.equal(await js("document.querySelector('#gallery').getAnimations({subtree:true}).length"), 0);
	assert.equal(await js("getComputedStyle(document.querySelector('#replayMedal')).display"), "none");
	win.setContentSize(480,390);
	await delay(300);
	assert.ok(await js("['scrollWidth','scrollHeight'].every(k => gallery[k] <= gallery[k.replace('scroll','client')] + 1)"));
	win.webContents.debugger.detach();
	db.close();
	console.log("All ten artworks, reduced motion and compact gallery passed.");
}
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
