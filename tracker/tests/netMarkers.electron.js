// Run in development Electron. The test profile never uses the scheduled task.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const fs = require("node:fs");
const path = require("node:path");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "netmarkers-"));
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
	const web = win.webContents;
	const js = code => web.executeJavaScript(code);
	const { dashboard, recordMilestones } = require("../utils/metrics");
	const { localDay } = require("../activity");
	const today = localDay(new Date());
	const day = i => new Date(Date.parse(today) + (i - 7305) * 86400000).toISOString().slice(0,10);
	const db = require("../db").openDatabase();
	const data = () => dashboard(db, today);
	const milestones = data().milestones;
	const format = date => new Intl.DateTimeFormat("en-GB", {day:"numeric", month:"long", year:"numeric", timeZone:"UTC"}).format(new Date(date));
	await until(() => js("document.querySelectorAll('.empty').length === 6"), "empty state");
	assert.equal(await js("document.querySelectorAll('.net-medal').length"), 0);
	const insert = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions) VALUES(?,?,?)");
	function seed(dates) {
		db.transaction(() => {
			db.exec("DELETE FROM daily_totals; DELETE FROM settings");
			let next = 0;
			for (let i = 0; i <= 7305; i++) {
				let added = 0;
				while (dates[next] === i) {
					added += milestones[next][0] - (milestones[next-1]?.[0] ?? 0);
					next++;
				}
				insert.run(day(i),added,0);
			}
			recordMilestones(db,today);
		})();
	}
	async function refresh() {
		await js("refreshDashboard()");
		await js("for (let i=0;i<10 && !document.querySelector('#unlock').hidden;i++) document.querySelector('#unlock .close-medal').click()");
	}
	const gotoChart = async () => {
		await js("pages.scrollTo({top:document.getElementById('net').offsetTop,behavior:'instant'})");
		await until(() => js("Math.abs(pages.scrollTop-document.getElementById('net').offsetTop)<2"), "chart scroll");
	};
	const resize = async (w,h) => {
		win.setContentSize(w,h);
		await delay(270);
		await gotoChart();
		await delay(80);
	};
	const hitTest = () => js(`(() => {
		const chart = Chart.getChart('netLinesChart');
		const frame = document.getElementById('netMarkers').getBoundingClientRect();
		const page = pages.getBoundingClientRect();
		return Array.from(document.querySelectorAll('.net-pin'), pin => {
			const b = pin.querySelector('button'), rect = b.getBoundingClientRect(), dot = pin.querySelector('circle');
			const x = Math.round(rect.left + rect.width / 2), y = Math.round(rect.top + rect.height / 2);
			const day = Date.parse(b.dataset.date)/86400000;
			const i = chart.data.labels.indexOf(day);
			const anchors = chart.getDatasetMeta(0).data;
			return {
				x, y, width: rect.width, left: rect.left, right: rect.right,
				threshold: Number(b.dataset.threshold), date: b.dataset.date,
				clickable: [-.25,0,.25].every(dx=>[-.25,0,.25].every(dy=>
					document.elementFromPoint(x+rect.width*dx,y+rect.height*dy)?.closest('button')===b)),
				inside: rect.top>=page.top && rect.bottom<=page.bottom && rect.left>=frame.left && rect.right<=frame.right,
				errorX: Math.abs(dot.cx.baseVal.value - chart.scales.x.getPixelForValue(day)),
				errorY: Math.abs(dot.cy.baseVal.value - (i<0 || anchors[i].skip ? chart.chartArea.bottom : anchors[i].y)),
			};
		});
	})()`);
	let clicks = 0;
	async function check(awards) {
		const targets = await hitTest();
		assert.equal(targets.length, awards.length);
		for (const [i,t] of targets.entries()) {
			const a = awards[i];
			assert.equal(t.threshold,a.threshold);
			assert.equal(t.date,a.date);
			assert.ok(t.inside && t.clickable && t.width >= 30, JSON.stringify(t));
			assert.ok(t.errorX < .1 && t.errorY < .1, JSON.stringify(t));
			if (i) assert.ok(targets[i-1].right < t.left);
			const point = { x:t.x, y:t.y };
			web.sendInputEvent({ type:"mouseMove", ...point });
			web.sendInputEvent({ type:"mouseDown", button:"left", clickCount:1, ...point });
			web.sendInputEvent({ type:"mouseUp", button:"left", clickCount:1, ...point });
			await until(() => js("document.querySelector('#gallery').open"),"click " + JSON.stringify(t));
			assert.equal(await js("document.querySelector('#gallery h2').textContent"), a.name);
			assert.equal(await js("document.querySelector('#medalState').textContent"), "Earned " + format(a.date));
			await js("document.querySelector('#gallery .close-medal').click()");
			clicks++;
		}
	}
	const days = [0,1,10,20,55,730,2555,3500,5100,7305];
	seed(days);
	await refresh();
	await gotoChart();
	const original = data().awards;
	assert.equal(original.length,10);
	assert.equal(original[0].date,day(0));
	assert.equal(original[9].date,today);
	for (const size of [[984,735],[1370,880],[790,615],[480,390]]) {
		await resize(...size);
		await check(original);
	}
	console.log(clicks,"verified clicks across four sizes with 7,306 tracked dates.");
	await resize(984,735);
	db.prepare("UPDATE daily_totals SET deletions=6200000 WHERE date_yyyy_mm_dd=?").run(today);
	db.prepare("DELETE FROM daily_totals WHERE date_yyyy_mm_dd IN (?,?)").run(day(1),day(2));
	recordMilestones(db,today);
	await refresh();
	await check(original);
	// Removing day 1 also removes its 10,000 additions from the revised total.
	assert.equal(await js("Chart.getChart('netLinesChart').data.datasets[0].data.at(-1)"), 5000000 - 10000 - 6200000);
	assert.equal(await js("document.querySelectorAll('#netMarkers path[stroke-dasharray]').length"), 1);
	assert.deepEqual(data().awards,original);

	for (const i of [0,3652,7305]) {
		seed(Array(10).fill(i));
		await refresh();
		const same = data().awards;
		await check(same);
		await resize(480,390);
		await check(same);
		await resize(984,735);
	}
	db.prepare("DELETE FROM daily_totals WHERE date_yyyy_mm_dd < ?").run(today);
	await refresh();
	await check(data().awards);
	console.log(clicks,"correct mouse clicks and earned dates, including gaps, single-day, same-day and negative totals.");
	web.debugger.attach();
	await web.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
	await js("document.querySelector('.net-medal').focus({preventScroll:true})");
	assert.match(await js("netInfo.textContent"),/Rising Developer/);
	const enter = { code:"Enter", key:"Enter", windowsVirtualKeyCode:13 };
	await web.debugger.sendCommand("Input.dispatchKeyEvent", { ...enter, type:"keyDown", text:"\r" });
	await web.debugger.sendCommand("Input.dispatchKeyEvent", { ...enter, type:"keyUp" });
	await until(() => js("document.querySelector('#gallery').open"),"keyboard activation");
	assert.equal(await js("document.querySelector('#gallery h2').textContent"),original[0].name);
	await js("document.querySelector('#gallery .close-medal').click()");
	web.debugger.detach();
	db.close();
}
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
