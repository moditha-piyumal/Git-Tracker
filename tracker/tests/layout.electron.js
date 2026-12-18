// Run in development Electron. The test profile never uses the scheduled task.
const { app, BrowserWindow } = require("electron");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const fs = require("node:fs");
const path = require("node:path");

const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "layout-"));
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
	await until(() => js("document.querySelectorAll('.empty').length === 6"), "empty states");
	assert.equal(await js("document.querySelector('.empty button').textContent"), "Choose folders");
	assert.equal(await js("document.querySelectorAll('#awards .medal').length"), 10);
	assert.equal(await js("document.querySelectorAll('#chartNav button').length"), 6);
	assert.ok(await js("document.querySelector('#motivationMessage').textContent.length > 0"));
	const layout = () => js(`(() => {
		const rect = selector => document.querySelector(selector).getBoundingClientRect();
		const main = document.getElementById("pages");
		const sections = [...main.children];
		const active = document.querySelector('#chartNav [aria-current]').getAttribute('aria-controls');
		return {
			height: innerHeight, width: innerWidth,
			frame: [rect("header").bottom, rect("footer").top],
			overflow: document.body.scrollWidth > innerWidth || main.scrollWidth > main.clientWidth,
			separate: rect("header").bottom <= rect("main").top + 1 &&
				rect("main").bottom <= rect(".sb7-ember-layer").top + 1 &&
				rect("footer").bottom <= innerHeight + 1 &&
				getComputedStyle(document.querySelector(".sb7-ember-layer")).overflow === "hidden",
			index: sections.findIndex(s=>s.id === active),
			top: main.scrollTop, viewport: main.clientHeight,
			starts: sections.map(s=>s.offsetTop), heights: sections.map(s=>s.offsetHeight)
		};
	})()`);
	// Electron can still resize the content area as the native menu appears.
	// Compare navigation frames at a known viewport size.
	win.setContentSize(940, 650);
	await until(() => js("innerWidth === 940 && innerHeight === 650"), "initial viewport");
	const initial = await layout();
	const assertFrame = view => {
		assert.ok(view.separate && !view.overflow, JSON.stringify(view));
		assert.ok(view.heights.every(h => h >= view.viewport - 1));
	};
	assertFrame(initial);
	const settled = async index => {
		await until(async () => {
			const v = await layout();
			return v.index === index && Math.abs(v.top - v.starts[index]) < 2;
		}, "page " + index);
		assert.deepEqual((await layout()).frame, initial.frame);
	};
	const key = name => js('document.body.dispatchEvent(new KeyboardEvent("keydown",{bubbles:true,key:"' + name + '"}))');
	const jump = i => js("document.querySelectorAll('#chartNav button')[" + i + "].click()");
	await jump(5);
	await settled(5);
	await key("Home");
	await settled(0);
	await key("PageDown");
	await settled(1);
	await key("PageUp");
	await settled(0);
	await delay(250);
	win.webContents.sendInputEvent({type: "mouseWheel", x: 300, y: 340, deltaX: 0, deltaY: -120, canScroll: true});
	await settled(1);
	await key("End");
	await settled(5);
	console.log("Navigation dots, Home/End, Page Up/Down and wheel snap passed.");

	for (const [width, height] of [[1300,800],[940,650],[790,615],[660,560],[480,390],[570,460]]) {
		win.setContentSize(width, height);
		await delay(350);
		const view = await layout();
		assertFrame(view);
		if (width >= 790) assert.ok(view.heights.every(h => Math.abs(h-view.viewport) < 2), JSON.stringify(view));
	}
	await jump(4);
	await until(async () => {
		const v = await layout();
		return v.index === 4 && Math.abs(v.top - v.starts[4]) < 2;
	}, "stacked repositories");
	const start = await layout();
	assert.ok(start.heights[4] > start.viewport);
	await key("PageDown");
	await delay(750);
	const middle = await layout();
	assert.equal(middle.index, 4);
	assert.ok(middle.top > start.top);
	console.log("Resize, header and footer clearance, and small-window scrolling passed.");
}
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
