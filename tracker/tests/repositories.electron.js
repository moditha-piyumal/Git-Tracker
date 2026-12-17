// Launch with the development Electron binary. All data is synthetic.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "repositories-"));
console.log("Test profile", scratch);
process.env.APPDATA = scratch;
delete process.env.GIT_TRACKER_DB_PATH;
app.setPath("userData", scratch);
app.disableHardwareAcceleration();
app.on("browser-window-created", (_, win) => {
	win.setOpacity(0);
	win.webContents.setBackgroundThrottling(false);
});

const { localDay } = require("../activity");
const { openDatabase } = require("../db");
const { recordMilestones } = require("../utils/metrics");
const db = openDatabase();
const now = new Date();
const day = offset => {
	const d = new Date(now);
	d.setDate(d.getDate() + offset);
	return localDay(d);
};
const names = [
	"git-tracker", "atlas-web", "design-system", "notes-api", "workspace-tools",
	"image-parser", "site", "site", "research (prototype)", "a-very-long-repository-name-for-an-experiment",
];
const seed = db.transaction((recent, older) => {
	db.exec("DELETE FROM daily_repo_stats; DELETE FROM daily_totals; DELETE FROM repos");
	const repo = db.prepare("INSERT INTO repos(id,name,path) VALUES(?,?,?)");
	const add = db.prepare("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,edits) VALUES(?,?,?,?,0)");
	for (let i = 0; i < Math.max(recent.length, older.length); i++) {
		const name = names[i] || "project-" + i;
		repo.run(i + 1, name, "C:/Projects/group-" + i + "/" + name);
		if (recent[i]) add.run(i + 1, day(-1), recent[i]-1, 1);
		if (older[i]) add.run(i + 1, day(-65), older[i]-1, 1);
	}
	db.exec("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,edits) " +
		"SELECT date_yyyy_mm_dd,SUM(insertions),SUM(deletions),SUM(insertions + deletions) FROM daily_repo_stats GROUP BY date_yyyy_mm_dd");
	recordMilestones(db,day(0));
});

async function test() {
	const win = BrowserWindow.getAllWindows()[0];
	const js = code => win.webContents.executeJavaScript(code);
	const check = async (code, expected) => assert.deepEqual(await js(code), expected, code);
	const chart = (key, expr) => "(() => {const c=Chart.getChart('repo" + key + "Chart');return " + expr + "})()";
	async function capture(name) {
		if (!process.env.GIT_TRACKER_TEST_PREVIEWS) return;
		win.webContents.invalidate();
		await delay(250);
		const page = await win.webContents.capturePage();
		assert.ok(!page.isEmpty());
		fs.writeFileSync(path.join(scratch, name + ".png"), page.toPNG());
	}
	async function resize(width, height) {
		win.setContentSize(width,height);
		await delay(320);
		await js("pages.scrollTop=document.getElementById('repositories').offsetTop");
		await delay(260);
		await check("pages.scrollWidth <= pages.clientWidth",true);
		await check("[...document.querySelectorAll('#repositories .repo-row')].every(row=>row.scrollWidth<=row.clientWidth+1)",true);
	}
	async function refresh(recent, older) {
		seed(recent,older);
		await js("refreshDashboard()");
		assert.doesNotMatch(await js("statusBanner.textContent"),/Could not/);
	}
	for (let i=0;i<80 && !(await js("document.querySelectorAll('.empty').length===6"));i++) await delay(50);
	win.showInactive();
	await resize(1100,770);
	await check("document.querySelectorAll('#repositories .empty').length",2);
	await refresh([], [15]);
	await check("document.querySelectorAll('#repositories .empty').length",1);
	await check("repoYear.querySelector('.repo-share').textContent","100.0%");
	await capture("quiet-month");
	await refresh([7210, 4890, 2900, 1310, 980, 490, 300, 200, 139, 1], [12500, 52300, 10400, 35400, 2600, 17800, 1900, 500, 1020, 200]);
	await js("for (let i=0;i<10 && !document.querySelector('#unlock').hidden;i++) document.querySelector('#unlock .close-medal').click()");
	await resize(1150,800);
	for (const key of ["Month","Year"]) {
		await check(chart(key,"c.data.labels.length"),6);
		await check(chart(key,"c.data.datasets[0].data.reduce((a,b)=>a+b,0)===Number(c.canvas.closest('article').querySelector('strong').textContent.replace(/\\D/g,''))"),true);
	}
	await check(chart("Month","c.data.datasets[0].data"),[7210,4890,2900,1310,980,1130]);
	await check(chart("Year","c.data.labels[0]"),"atlas-web");
	await check(chart("Month","c.data.datasets[0].backgroundColor[1]"),await js(chart("Year","c.data.datasets[0].backgroundColor[0]")));
	await check("repoMonth.querySelector('.repo-share').textContent","39.1%");
	await capture("comparison");
	const point = async i => js(chart("Month","(() => {const r=c.canvas.getBoundingClientRect(), p=c.getDatasetMeta(0).data["+i+"].getCenterPoint();return {x:Math.round(r.left+p.x),y:Math.round(r.top+p.y)}})()"));
	const send = event => win.webContents.sendInputEvent(event);
	send({type:"mouseMove",...await point(0)});
	await delay(260);
	assert.match(await js("repoTooltip.innerText"),/7,210 edits · 39.1%/);
	await capture("hover");
	const others = await point(5);
	send({type:"mouseMove",...others});
	send({type:"mouseDown",...others,button:"left",clickCount:1});
	send({type:"mouseUp",...others,button:"left",clickCount:1});
	await delay(270);
	await check("repoOthers.open",true);
	await check("repoOthers.querySelectorAll('li').length",5);
	await check("repoOthers.querySelector('li:last-child .repo-share').textContent","<0.1%");
	assert.match(await js("repoOthers.innerText"),/group-6\/site/);
	assert.match(await js("repoOthers.innerText"),/group-7\/site/);
	await capture("others");
	send({type:"keyDown",keyCode:"Escape"});
	send({type:"keyUp",keyCode:"Escape"});
	await delay(180);
	await check("repoOthers.open",false);
	send({type:"mouseMove",x:30,y:50});
	await js("document.activeElement.blur()");
	for (const [w,h] of [[984,735],[800,615],[660,560],[480,390]]) {
		await resize(w,h);
		await check("[...document.querySelectorAll('#repositories .repo-total strong')].every(el=>el.clientWidth<=Math.min(el.closest('.chart-wrap').clientWidth,el.closest('.chart-wrap').clientHeight)*.69)",true);
		await capture("size-"+w);
	}
	await check("repoMonth.getBoundingClientRect().bottom<=pages.getBoundingClientRect().bottom+1",true);
	await js("pages.scrollTop=document.getElementById('repositories').offsetTop+document.getElementById('repositories').offsetHeight-pages.clientHeight");
	await delay(300);
	await check("repoYear.getBoundingClientRect().top>=pages.getBoundingClientRect().top-1 && repoYear.getBoundingClientRect().bottom<=pages.getBoundingClientRect().bottom+1",true);
	await capture("small-year");
	await refresh([1,2,3,4,5,6], Array(300).fill(1));
	await check("repoMonth.querySelector('button')===null",true);
	await js("repoYear.querySelector('button').click()");
	await check("repoOthers.querySelectorAll('li').length",295);
	await check("repoOthers.querySelector('ol').scrollHeight>repoOthers.querySelector('ol').clientHeight",true);
	await js("repoOthers.querySelector('button').click()");
	await refresh([1,2,3,4,5,6,7],[]);
	await check("repoMonth.querySelectorAll('li').length",6);
	await refresh([],[]);
	await check("document.querySelectorAll('#repositories .empty').length",2);
	await check("document.querySelectorAll('#repositories li').length",0);
	await check("!Chart.getChart('repoMonthChart') && !Chart.getChart('repoYearChart')",true);
	db.close();
	console.log("Both periods, empty, single, six, seven and 300 repositories, grouping, colours, hover, click, Escape, resizing and refresh passed.");
}
require("../electron/main");
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
