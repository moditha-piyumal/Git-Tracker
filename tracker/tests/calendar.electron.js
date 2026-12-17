// Run in development Electron. The test profile never uses the scheduled task.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const fs = require("node:fs");
const path = require("node:path");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "calendar-"));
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
	const waitFor = code => until(() => js(code), code);
	const click = selector => js("document.querySelector(" + JSON.stringify(selector) + ").click()");
	const key = (selector, name) => js(`document.querySelector('${selector}').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'${name}'}))`);
	const effects = () => js("document.querySelector('#calendar').getAnimations({subtree:true}).map(a => a.effect.getTiming().iterations)");
	const menu = query => js(`calendarRepo.focus();calendarRepo.value=${JSON.stringify(query)};calendarRepo.dispatchEvent(new Event("input"))`);
	await waitFor("document.querySelectorAll('.empty').length === 6");
	assert.equal(await js("months.childElementCount"), 0);
	await js(`window.reads=0;
		const invokeCalendarTest=ipcRenderer.invoke.bind(ipcRenderer);
		ipcRenderer.invoke=(channel,...args)=>{ if(channel==='get-calendar-days')window.reads++;return invokeCalendarTest(channel,...args); }; void 0;`);
	win.webContents.debugger.attach();
	const motion = async value => {
		await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-reduced-motion", value }],
		});
		await waitFor("matchMedia('(prefers-reduced-motion: " + value + ")').matches");
	};
	await motion("no-preference");
	await click('#chartNav [aria-controls=calendar]');
	await waitFor("months.childElementCount === 12");
	await delay(900);
	assert.equal(await js("months.querySelectorAll('[data-level]').length"), 0);
	assert.deepEqual(await effects(), []);
	const { localDay } = require("../activity");
	const now = new Date();
	const today = localDay(now);
	const currentYear = now.getFullYear();
	const db = require("../db").openDatabase();
	const insert = db.prepare("INSERT INTO repos(name,path,is_active) VALUES (?,?,?)");
	insert.run("Site","A/Site",1);
	insert.run("Site","B/Site",0);
	insert.run("Other","C/Work",1);
	const total = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits) VALUES (?,?,?,999)");
	const stats = db.prepare("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,edits) VALUES (?,?,?,?,999)");
	const edits = [0,1,49,50,99,100,249,250,499,500];
	edits.forEach((value, i) => total.run("2024-02-" + (20 + i), value, 0));
	stats.run(1,"2024-02-29",19,1);
	stats.run(2,"2024-02-29",470,10);
	db.close();
	await js("refreshDashboard()");
	await waitFor("months.querySelector('[aria-current=date]')?.getAttribute('aria-label').includes('Scan pending')");
	assert.equal(await js("months.querySelector('[aria-current=date]').dataset.date"), today);
	assert.ok(await js("Array.from(months.querySelectorAll('.future')).every(c=>c.dataset.date>'" + today + "')"));
	const other = await js("JSON.stringify(Chart.getChart('dailyEditsChart').data.datasets[2].data)");
	for (let i = currentYear; i > 2024; i--) await click("#previousYear");
	await waitFor("months.querySelectorAll('.day').length === 366 && months.querySelector('.picked')?.dataset.date === '2024-02-29'");
	assert.equal(await js("previousYear.disabled"), true);
	assert.equal(await js("months.querySelectorAll('.month')[1].querySelector('button').style.gridColumnStart"), "4");
	assert.deepEqual(await js("Array.from(months.querySelectorAll('[data-level]'),cell=>Number(cell.dataset.level))"), [0,1,1,2,2,3,3,4,4,5]);
	assert.equal(await js("months.querySelector('.picked').dataset.date"),"2024-02-29");
	await js("months.querySelector('.picked').focus()");
	await key(".picked","ArrowRight");
	assert.equal(await js("document.activeElement.dataset.date"),"2024-03-01");
	assert.match(await js("calendarReadout.textContent"), /Untracked/);
	await key(".picked","ArrowLeft");
	await delay(800);
	assert.deepEqual(await effects(), []);
	const reads = await js("window.reads");
	await menu("missing");
	assert.equal(await js("calendarOptions.textContent"), "No matching repositories");
	await menu("sItE");
	assert.equal(await js("calendarOptions.children.length"), 2);
	assert.equal(await js("window.reads"), reads);
	await key("#calendarRepo","ArrowDown");
	await key("#calendarRepo","ArrowDown");
	await key("#calendarRepo","Enter");
	await waitFor("calendarReadout.textContent.includes('480 edits')");
	assert.equal(await js("months.querySelectorAll('[data-level]').length"), 1);
	assert.equal(await js("JSON.stringify(Chart.getChart('dailyEditsChart').data.datasets[2].data)"), other);
	await js("refreshDashboard()");
	await waitFor("calendarReadout.textContent.includes('480 edits')");
	await menu("A/Site");
	await click("#calendarOptions [role=option]");
	await waitFor("calendarReadout.textContent.includes('20 edits')");
	await menu("");
	await click("#calendarOptions [role=option]");
	await waitFor("calendarReadout.textContent.includes('500 edits')");
	const running = await effects();
	assert.ok(running.length > 0 && running.length <= 2 && running.every(n => n === 1), JSON.stringify(running));
	await delay(850);
	assert.deepEqual(await effects(), []);
	console.log("Leap day, all color levels, arrow navigation, duplicate names, local search and isolated filtering passed.");
	console.log("Observed one-shot effects:",running.length,"idle effects:",(await effects()).length);
	// Simulate a minimized document without suspending the hidden Electron test runner.
	await js("months.querySelector('.day').click(); Object.defineProperty(document,'hidden',{configurable:true,value:true}); document.dispatchEvent(new Event('visibilitychange'))");
	assert.deepEqual(await effects(), []);
	await js("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))");
	await js("months.querySelectorAll('.day')[1].click();pages.scrollTo({top:0,behavior:'instant'})");
	await waitFor("document.querySelector('#chartNav [aria-current]').getAttribute('aria-controls')==='edits'");
	assert.deepEqual(await effects(), []);
	await motion("reduce");
	await click('#chartNav [aria-controls=calendar]');
	await click("#nextYear");
	await waitFor("months.querySelector('button').dataset.date === '2025-01-01'");
	assert.deepEqual(await effects(), []);
	assert.equal(await js("months.querySelectorAll('.day').length"), 365);
	win.webContents.debugger.detach();
	console.log("No ongoing offscreen or reduced-motion effects.");
}
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
