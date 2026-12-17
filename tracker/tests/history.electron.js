// Run in development Electron. The test profile never uses the scheduled task.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const fs = require("node:fs");
const path = require("node:path");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "history-"));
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
	const dashboard = BrowserWindow.getAllWindows()[0];
	await until(() => dashboard.webContents.executeJavaScript("document.querySelectorAll('.empty').length === 6"), "dashboard ready");
	const { localDay } = require("../activity");
	const { rangeStart } = require("../utils/metrics");
	const { DAY, dayNumber } = require("../electron/history/historySeries");
	const today = localDay(new Date());
	const end = dayNumber(today);
	const iso = day => new Date(day * DAY).toISOString().slice(0, 10);
	const db = require("../db").openDatabase();
	const insert = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits) VALUES(?,?,?,0)");
	let win;
	const js = code => win.webContents.executeJavaScript(code);
	const click = selector => js("document.querySelector(" + JSON.stringify(selector) + ").click()");
	const range = key => click('[data-range="' + key + '"]');
	const toggle = key => click('[value="' + key + '"]');
	const read = code => js("(() => { const c = Chart.getChart('historyChart'); return " + code + " })()");
	async function open() {
		await dashboard.webContents.executeJavaScript("document.querySelector('#openHistoryBtn').click()");
		await until(() => BrowserWindow.getAllWindows().length === 2, "history window");
		win = BrowserWindow.getAllWindows().find(w => w !== dashboard);
		win.showInactive();
		await until(() => js("document.querySelector('.badge') !== null"), "lifetime total");
	}
	async function close() {
		await click("#closeBtn");
		await until(() => win.isDestroyed(), "closed history");
	}
	const visible = () => read("c.data.datasets.map((_, i) => c.isDatasetVisible(i))");
	const bounds = () => read("[c.scales.x.min,c.scales.x.max]");
	await open();
	assert.match(await js("historyNotice.textContent"), /No tracking history/);
	await close();
	insert.run(iso(end - 1000), 15, 4);
	await open();
	assert.deepEqual(await bounds(), [end - 1000.5, end - 999.5]);
	assert.deepEqual(await read("c.data.datasets[2].data.map(p=>p.y)"), [19]);
	await range("6m");
	assert.match(await js("historyNotice.textContent"), /No days recorded/);
	await range("all");
	assert.equal(await js("historyNotice.hidden"), true);
	await close();
	db.exec("DELETE FROM daily_totals");
	db.transaction(() => {
		for (let d = end - 7305; d <= end; d++) {
			if (d >= end - 70 && d <= end - 60) continue;
			insert.run(iso(d), d === end - 4211 ? 78901 : d % 901, d % 137);
		}
	})();
	db.close();
	await open();
	assert.equal(await js("document.querySelector('#historyRanges [aria-pressed=true]').dataset.range"), "all");
	assert.deepEqual(await visible(), [false, false, true]);
	assert.deepEqual(await bounds(), [end - 7305, end]);
	const total = await js("document.querySelector('.badge').textContent");
	const count = () => read("c.data.datasets[2].data.length");
	const wide = await count();
	assert.ok(wide > 20 && wide < 500);
	assert.equal(await read("c.data.datasets[2].data.some(p=>p.y>=78901)"), true);
	assert.equal(await read("c.data.datasets[2].data.filter(p=>p.y===null).length"), 1);
	assert.ok(await read("c.scales.x.ticks.every(t=>/^\\d{4}$/.test(t.label))"));
	win.setContentSize(480,390);
	await delay(450);
	assert.ok((await count()) < wide);
	assert.ok(await js("document.body.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= innerWidth && historyChart.getBoundingClientRect().bottom <= signatureBanner.getBoundingClientRect().top"));
	win.setContentSize(1000,700);
	await delay(450);
	await toggle("added");
	await toggle("removed");
	for (const [key, interval] of [["2y",{years:2}], ["1y",{years:1}], ["6m",{months:6}]]) {
		await range(key);
		assert.deepEqual(await bounds(), [dayNumber(rangeStart(today,interval)), end]);
		assert.deepEqual(await visible(), [true,true,true]);
		assert.equal(await js("document.querySelector('.badge').textContent"),total);
		assert.equal(await js("Object.keys(Chart.instances).length"),1);
	}
	const hover = day => js(`(() => {
		const c=Chart.getChart('historyChart'), rect=c.canvas.getBoundingClientRect();
		c.canvas.dispatchEvent(new MouseEvent('mousemove',{clientX:Math.round(rect.left+c.scales.x.getPixelForValue(${day})),clientY:rect.top+80}));
		return dayDetails.textContent;
	})()`);
	assert.match(await hover(end - 65), /Untracked/);
	assert.ok((await hover(end - 25)).includes(((end - 25) % 901 + (end - 25) % 137).toLocaleString()));
	await toggle("edits");
	await toggle("added");
	await toggle("removed");
	assert.match(await js("historyNotice.textContent"),/Turn on/);
	await toggle("edits");
	assert.deepEqual(await visible(), [false,false,true]);
	const original = await bounds();
	await js("for(let i=0;i<4;i++)zoomIn.click()");
	const zoomed = await bounds();
	assert.ok(zoomed[0] > original[0] && zoomed[1] < end);
	assert.equal(await js("density.textContent"),"Daily detail");
	await toggle("added");
	assert.deepEqual(await bounds(),zoomed);
	await click("#resetZoomBtn");
	assert.deepEqual(await bounds(),original);
	console.log("Empty, single day, 20-year history, ranges, widths, gap, toggles, hover and reset passed.");

	const point = await read("({x:Math.round(c.canvas.getBoundingClientRect().left+c.width/2),y:Math.round(c.canvas.getBoundingClientRect().top+c.height/2)})");
	const send = event => win.webContents.sendInputEvent({ ...point, ...event });
	send({type:"mouseWheel",deltaX:0,deltaY:120,canScroll:true});
	await until(async () => (await bounds())[0] > original[0], "wheel zoom");
	await delay(350);
	const beforePan = await bounds();
	send({type:"mouseMove"});
	send({type:"mouseDown",button:"left",clickCount:1});
	for(let i=1;i<=6;i++) {
		send({type:"mouseMove",x:point.x+i*5,button:"left",modifiers:["leftButtonDown"]});
		await delay(35);
	}
	send({type:"mouseUp",x:point.x+30,button:"left",clickCount:1});
	await delay(150);
	const afterPan = await bounds();
	assert.ok(afterPan[0] < beforePan[0] && afterPan[0] >= original[0]);
	assert.ok(Math.abs((afterPan[1]-afterPan[0]) - (beforePan[1]-beforePan[0])) < .001);
	await range("all");
	assert.deepEqual(await bounds(), [end - 7305,end]);
	assert.deepEqual(await visible(), [true,false,true]);
	await js("for(let i=0;i<14;i++)zoomIn.click()");
	assert.equal(await js("density.textContent"), "Daily detail");
	assert.ok(await read("c.data.datasets[2].data.every((p,i,a)=>i===0 || p.x===a[i-1].x+1)"));
	// A fractional left edge must not show a date before the visible range.
	const leftDay = end - 100;
	await js("Chart.getChart('historyChart').zoomScale('x', { min: " + (leftDay - .8) + ", max: " + (leftDay + .2) + " })");
	assert.ok((await hover(leftDay - .75)).startsWith(await js("historyDates.textContent")));
	await click("#zoomOut");
	await click("#resetZoomBtn");
	assert.deepEqual(await bounds(), [end - 7305,end]);
	await close();
	console.log("Wheel input, horizontal drag, range changes after zoom, daily restoration and lifetime reset passed.");
}
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
