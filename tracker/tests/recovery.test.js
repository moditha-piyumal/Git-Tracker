const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { scanFolders } = require("../repoScanner");
const { schedule } = require("../schedule");

test("reject invalid schedules before contacting Windows", async () => {
	for (const time of ["24:00", "12:60", "", "23:00; echo", "1:00", 2300]) {
		await assert.rejects(schedule({ time, enabled: true }), /valid local time/);
	}
	await assert.rejects(schedule({ time: "23:00", enabled: "yes" }));
});

test("recover only tracked dates and avoid duplicate scheduled work", async t => {
	const temp = path.resolve(__dirname, "../../.tmp");
	fs.mkdirSync(temp, { recursive: true });
	const base = fs.mkdtempSync(path.join(temp, "recovery-"));
	const previous = process.env.APPDATA;
	process.env.APPDATA = base;
	const db = require("../db").openDatabase();
	const { runTracker } = require("../coreTracker");
	const { acquireLock, releaseLock } = require("../utils/lock");
	t.after(() => {
		db.close();
		if (previous === undefined) delete process.env.APPDATA;
		else process.env.APPDATA = previous;
		if (path.dirname(base) === temp && path.basename(base).startsWith("recovery-")) {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});
	const repo = path.join(base, "sample");
	fs.mkdirSync(repo);
	const git = (args, env = {}) => execFileSync("git", [
		"-c", "user.name=Test", "-c", "user.email=test@example.invalid",
		"-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args,
	], { cwd: repo, env: { ...process.env, ...env }, windowsHide: true });
	const at = dayTime => new Date("2026-01-" + dayTime);
	function commit(when, text) {
		const time = at(when).toISOString();
		fs.writeFileSync(path.join(repo, "file.txt"), text);
		git(["add", "file.txt"]);
		git(["commit", "-qm", "commit with\tmisleading\ttext"], {
			GIT_AUTHOR_DATE: time, GIT_COMMITTER_DATE: time,
		});
	}
	const run = time => runTracker({ now: at(time), scheduled: true });
	const totals = () => db.prepare("SELECT date_yyyy_mm_dd, insertions, deletions, commits FROM daily_totals ORDER BY 1").raw().all();
	git(["init", "-q"]);
	commit("01T23:59:59", "legacy\n");
	await scanFolders(db, [repo], undefined, at("02T10:00:00"));
	commit("02T12:00:00", "legacy\nnew\n");
	await run("02T23:00:00");
	assert.deepEqual(totals(), [["2026-01-02", 1, 0, 1]]);
	commit("02T23:59:59", "legacy\nnew\nlate\n");
	await run("02T23:59:59");
	assert.equal(db.prepare("SELECT COUNT(*) FROM runs").pluck().get(), 1);

	commit("03T00:00:00", "new\nlate\n");
	commit("05T01:00:00", "new\nlate\nextra\n");
	await run("05T09:00:00");
	const expected = [
		["2026-01-02", 2, 0, 2],
		["2026-01-03", 0, 1, 1],
		["2026-01-04", 0, 0, 0],
		["2026-01-05", 1, 0, 1],
	];
	assert.deepEqual(totals(), expected);
	await runTracker({ now: at("05T12:00:00") });
	assert.deepEqual(totals(), expected);
	assert.equal(db.prepare("SELECT COUNT(*) FROM runs").pluck().get(), 3);
	assert.ok(acquireLock().ok);
	await assert.rejects(run("06T00:00:00"), /already running/);
	releaseLock();

	// Simulate an unavailable Git database without touching historical rows.
	const bad = path.join(base, "broken");
	fs.mkdirSync(bad);
	fs.writeFileSync(path.join(bad, ".git"), "invalid");
	await scanFolders(db, [repo, bad], undefined, at("05T15:00:00"));
	await assert.rejects(runTracker({ now: at("05T16:00:00") }), /Could not read/);
	assert.deepEqual(totals(), expected);
	assert.equal(db.prepare("SELECT status FROM runs ORDER BY id DESC LIMIT 1").pluck().get(), "failed");
	await scanFolders(db, [], undefined, at("05T18:00:00"));
	commit("06T11:00:00", "during pause\n");
	await scanFolders(db, [repo], undefined, at("07T09:00:00"));
	await run("07T23:00:00");
	assert.deepEqual(totals(), [...expected, ["2026-01-07", 0, 0, 0]]);
	assert.deepEqual(db.pragma("foreign_key_check"), []);
});
