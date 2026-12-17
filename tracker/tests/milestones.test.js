const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

test("a recovered crossing survives a later deletion, encrypted backup and restore without opening History", async t => {
	const base = path.resolve(__dirname, "../../.tmp");
	fs.mkdirSync(base, { recursive: true });
	const profile = fs.mkdtempSync(path.join(base, "award-"));
	const original = process.env.APPDATA;
	process.env.APPDATA = profile;
	const { openDatabase } = require("../db");
	const { runTracker } = require("../coreTracker");
	const { scanFolders } = require("../repoScanner");
	const { awardKey, fullHistory } = require("../utils/metrics");
	const service = require("../backup");
	const { readArchive, badgeCount } = require("../backup/archive");
	const db = openDatabase();
	t.after(() => {
		db.close();
		if (original === undefined) delete process.env.APPDATA;
		else process.env.APPDATA = original;
		if (path.dirname(profile) === base && path.basename(profile).startsWith("award-")) {
			fs.rmSync(profile, { recursive: true, force: true });
		}
	});
	const repo = path.join(profile, "Project");
	const sync = path.join(profile, "Sync");
	fs.mkdirSync(repo);
	fs.mkdirSync(sync);
	function git(args, time) {
		const env = { ...process.env };
		if (time) env.GIT_AUTHOR_DATE = env.GIT_COMMITTER_DATE = new Date(time).toISOString();
		execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.invalid",
			"-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args],
			{ cwd: repo, env, windowsHide: true });
	}
	git(["init", "-q"]);
	await scanFolders(db, [repo], undefined, new Date("2024-02-28T11:00:00"));
	const file = path.join(repo, "lines.txt");
	fs.writeFileSync(file, "line\n".repeat(20000));
	git(["add", "lines.txt"]);
	git(["commit", "-qm", "Cross two milestones"], "2024-02-29T15:00:00");
	fs.writeFileSync(file, "");
	git(["commit", "-qam", "Remove lines"], "2024-03-01T10:00:00");
	await runTracker({ scheduled: true, now: new Date("2024-03-02T23:00:00") });
	const history = () => fullHistory(db, "2024-03-02");
	assert.equal(history().totalNet, 0);
	const expected = history().awards;
	assert.deepEqual(expected.map(a => [a.threshold, a.date]), [[10000,"2024-02-29"],[20000,"2024-02-29"]]);
	const key = randomBytes(32);
	const keySource = () => key;
	await service.setDestination(sync);
	await service.setAutomatic(true);
	const saved = await service.backup({ daily: true, keySource });
	const data = readArchive(path.join(sync, saved.lastName), key);
	assert.equal(badgeCount(data), 2);
	db.prepare("DELETE FROM settings WHERE key=?").run(awardKey);
	assert.deepEqual(history().awards, []);
	await service.restore(data, keySource);
	assert.deepEqual(history().awards, expected);
	assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
});
