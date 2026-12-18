// Launch with the development Electron binary. All data is synthetic.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const temp = path.resolve(__dirname, "../../.tmp");
fs.mkdirSync(temp, { recursive: true });
const scratch = fs.mkdtempSync(path.join(temp, "polish-"));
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
const today = localDay(new Date());
const day = offset => new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0,10);
const addRun = db.prepare("INSERT INTO runs(finished_at,status,duration_ms,scanned_repos) VALUES(?,?,?,?)");
const addDay = db.prepare("INSERT INTO daily_totals(date_yyyy_mm_dd,insertions,deletions,commits) VALUES(?,?,?,?)");
async function test() {
	const win = BrowserWindow.getAllWindows()[0];
	win.showInactive();
	const web = win.webContents;
	const js = code => web.executeJavaScript(code);
	const check = async (code, expected) => assert.deepEqual(await js(code), expected, code);
	async function waitFor(code) {
		for (let i=0;i<100;i++) {
			if (await js(code)) return;
			await delay(50);
		}
		throw new Error("Timed out waiting for " + code + " — " + await js("statusBanner.textContent"));
	}
	const chart = (name,expr) => "(() => {const c=Chart.getChart('" + name + "');return " + expr + "})()";
	async function jump(id) {
		await js("pages.scrollTop=document.getElementById('" + id + "').offsetTop");
		await waitFor("document.querySelector('#chartNav [aria-current]').getAttribute('aria-controls')==='" + id + "'");
		await delay(100);
	}
	async function capture(name) {
		if (!process.env.GIT_TRACKER_TEST_PREVIEWS) return;
		web.invalidate();
		await delay(200);
		const page = await web.capturePage();
		assert.ok(!page.isEmpty());
		fs.writeFileSync(path.join(scratch, name + ".png"), page.toPNG());
	}
	async function hover(name, i) {
		const p = await js(chart(name,"(() => {const r=c.canvas.getBoundingClientRect(),pt=c.getDatasetMeta(0).data["+i+"];return {x:Math.round(r.left+pt.x), y:Math.round(r.top+pt.y)}})()"));
		web.sendInputEvent({ type:"mouseMove", ...p });
		await delay(160);
		return js(chart(name,"[...c.tooltip.title,...c.tooltip.body.flatMap(v=>v.lines.concat(v.after))].join(' ')"));
	}
	const away = () => web.sendInputEvent({type:"mouseMove",x:15,y:25});
	await waitFor("document.querySelectorAll('.empty').length===6");
	await check("Object.keys(Chart.instances).length", 0);
	await check("dailyDates.textContent + commitPeriod.textContent + commitNote.textContent", "");
	db.exec("INSERT INTO repos(name,path) VALUES('atlas','Projects/atlas')");
	addRun.run(day(-50)+" 00:02:10","failed",null,0);
	win.emit("focus");
	await waitFor("failedRuns.textContent==='1 failed'");
	await check("document.querySelector('#runs .empty strong').textContent","No durations recorded for these runs");
	await check("statusBanner.textContent.includes(' ms') || statusBanner.textContent.includes('null')",false);
	addRun.run(day(-49)+" 10:05:21","failed",0,0);
	win.emit("focus");
	await waitFor("failedRuns.textContent==='2 failed'");
	await check("runTimelineChart.hidden",false);
	await check("statusBanner.textContent.includes('0 ms')",true);
	await check(chart("runTimelineChart","c.data.datasets[0].data"),[null,0]);
	addDay.run(day(0), 12, 0, 1);
	await js("refreshDashboard()");
	await delay(400);
	const charts = ["dailyEditsChart", "commitsChart"];
	for (const name of charts) {
		await check(chart(name,"c.data.labels"), [today]);
		await check(chart(name,"Math.abs(c.scales.x.getPixelForValue(0) - (c.chartArea.left+c.chartArea.right)/2)<1"), true);
	}
	await check("commitNote.textContent.startsWith('1 day tracked.')", true);
	addDay.run(day(-1), 20000, 2500, 5);
	await js("refreshDashboard()");
	await delay(400);
	for (const name of charts) {
		await check(chart(name,"c.data.labels"), [day(-1),today]);
		await check(chart(name,"Math.abs(c.scales.x.getPixelForValue(1)-c.scales.x.getPixelForValue(0)-c.chartArea.width)<1"), true);
	}
	await check("dailyDates.textContent === commitPeriod.textContent && !!dailyDates.textContent", true);
	await check("commitSummary.textContent", "6 commits");
	await check("commitNote.textContent.startsWith('All 2 days tracked.')", true);
	await capture("two-day-edits");
	await jump("commits");
	await capture("two-day-commits");
	await jump("edits");
	db.exec("DELETE FROM daily_totals");
	addDay.run(day(-1),0,0,0);
	addRun.run(day(-48)+" 09:40:01","success",1,1);
	win.emit("focus");
	await waitFor("commitSummary.textContent==='0 commits'");
	await check("document.querySelector('#awardCount').textContent","0 / 10");
	await check(chart("commitsChart","c.data.datasets[0].data.at(-2)"),0);
	await check(chart("commitsChart","c.data.datasets[0].data.at(-1)"),null);
	await js("window.focusChecks=0; ipcRenderer.on('dashboard-changed',()=>window.focusChecks++); void 0");
	for(let i=0;i<8;i++) win.emit("focus");
	await delay(200);
	await check("window.focusChecks",0);
	console.log("Run-only startup, missing timing, real zero, award-free refresh and eight unchanged focus events passed.");
	db.transaction(() => {
		db.exec("DELETE FROM daily_totals");
		const addRepo = db.prepare("INSERT INTO repos(name,path) VALUES(?,?)");
		const stat = db.prepare("INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,insertions,deletions,commits) VALUES (?,?,?,?,?)");
		for (const name of ["git-tracker","workspace","notes","portal","bot","search","editor"]) addRepo.run(name,"Projects/"+name);
		for(let i=0;i<7305;i++) {
			if(i===11 || i===12 || i===39) continue;
			const commits = i%7===3 ? 0 : Math.floor((Math.sin(i*1.5)+1)*4.5) + i%4;
			const added = commits*(19+i%61), removed = commits*(i%39);
			addDay.run(day(-i),added,removed,commits);
			if (i<366) stat.run((i%17)%8+1,day(-i),added,removed,commits);
		}
		for(let i=0;i<32;i++) {
			const failed = i===10 || i===26;
			addRun.run(day(i-31)+" 21:15:02",failed?"failed":"success",failed?1450+i*20:400+(i*57)%405+Math.round(Math.sin(i)*170),failed?5:8);
		}
		recordMilestones(db,today);
	})();
	win.emit("focus");
	await waitFor("successfulRuns.textContent==='28 successful'");
	await check("window.focusChecks",1);
	await check("commitNote.textContent.includes('28 of 30 days')",true);
	await check("document.querySelectorAll('#runs .empty').length",0);
	await check(chart("commitsChart","c.scales.y.ticks.every(t=>Number.isInteger(t.value))"),true);
	await check(chart("runTimelineChart","c.data.datasets[0].pointStyle[24]"),"triangle");
	await check(chart("runTimelineChart","c.data.datasets[0].pointStyle[23]"),"circle");
	await js("for(let i=0;i<10&&!document.querySelector('#unlock').hidden;i++)document.querySelector('#unlock .close-medal').click()");
	await js("document.activeElement.blur()");
	win.setContentSize(1100,760);
	await delay(380);
	await jump("commits");
	await capture("commits");
	assert.match(await hover("commitsChart",20),/commit/);
	await capture("commits-hover");
	away();
	await jump("runs");
	await capture("runs");
	const failure = await hover("runTimelineChart",24);
	assert.match(failure,/21:15:02/);
	assert.match(failure,/Failed · 1,970 ms/);
	assert.match(failure,/5 repos scanned/);
	await capture("failed-run");
	away();
	const ids = "['commitsChart','runTimelineChart','dailyEditsChart','netLinesChart','repoMonthChart','repoYearChart'].map(name=>Chart.getChart(name).id)";
	const initial = await js(ids);
	await js("window.firstShield=document.querySelector('#awards button');void 0");
	const timings = [];
	for(let i=0;i<12;i++) {
		const start=performance.now();
		await js("refreshDashboard()");
		timings.push(performance.now()-start);
		await check("Object.keys(Chart.instances).length",6);
		await check(ids,initial);
	}
	await check("window.firstShield === document.querySelector('#awards button')",true);
	console.log("12 repeated dashboard refreshes including IPC on 7,302 days (ms)",timings.map(Math.round).join(", "));
	addRun.run(today+" 22:59:01","success",777,7);
	win.emit("focus");
	await waitFor(chart("runTimelineChart","c.data.datasets[0].data.at(-1)===777"));
	assert.match(await hover("runTimelineChart",28),/Successful · .*8 repos scanned/);
	assert.match(await hover("runTimelineChart",23),/Failed · 1,970 ms/);
	away();
	for(const [width,height] of [[1320,830],[984,735],[940,650],[800,615],[660,560],[570,460],[480,390]]) {
		win.setContentSize(width,height);
		await delay(300);
		await check("pages.scrollWidth<=pages.clientWidth && document.body.scrollWidth<=innerWidth",true);
		for(const id of ["commits","runs"]) {
			await jump(id);
			await check("document.querySelector('#"+id+" canvas').getBoundingClientRect().height>90",true);
			await check("document.querySelector('#"+id+" canvas').getBoundingClientRect().top>=pages.getBoundingClientRect().top-1",true);
			await check("document.querySelector('#"+id+" canvas').getBoundingClientRect().bottom<=pages.getBoundingClientRect().bottom+1",true);
			if(width===800 || width===480) await capture(id+"-"+width);
		}
	}
	console.log("Seven sizes, timestamp, colours, shapes, commit and refreshed duration tooltips passed.");
	win.setContentSize(1100,760);
	await delay(330);
	await js("window.dispatchEvent(new Event('blur'))");
	await check("signatureBanner.classList.contains('paused')===!document.hasFocus()",true);
	web.debugger.attach();
	await web.debugger.sendCommand("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
	await waitFor("matchMedia('(prefers-reduced-motion: reduce)').matches");
	for(const id of ["edits","commits","net","calendar","repositories","runs"]) {
		await jump(id);
		if(id==="edits") {
			await js("document.querySelector('#dailySeries input[value=added]').click()");
			await check(chart("dailyEditsChart","c.options.animation"),false);
			await js("document.querySelector('#dailySeries input[value=added]').click()");
		}
		if(id==="calendar") await waitFor("months.childElementCount===12");
		await check("document.getAnimations().filter(a=>a.playState==='running').length",0);
		if (!["commits","runs"].includes(id)) await capture(id);
	}
	web.debugger.detach();
	db.exec("DELETE FROM daily_totals; DELETE FROM daily_repo_stats; DELETE FROM runs; DELETE FROM settings");
	await js("refreshDashboard()");
	await check("document.querySelectorAll('.empty').length",6);
	await check("Object.keys(Chart.instances).length",0);
	await check("document.querySelectorAll('#netMarkers button').length",0);
	await check("document.querySelectorAll('#repositories li').length",0);
	assert.equal(fs.existsSync(path.join(require("../storage").logDir,"ui-errors.log")),false);
	db.close();
	console.log("All six sections with reduced motion, no renderer errors, clean refresh back to empty passed.");
}
require("../electron/main");
app.whenReady().then(test).then(() => app.exit(0), error => {
	console.error(error);
	app.exit(1);
});
