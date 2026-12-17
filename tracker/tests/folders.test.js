const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { scanFolders, getSettings, uniqueFolders } = require("../repoScanner");

test("folder selection and discovery", async t => {
	const temp = path.resolve(__dirname, "../../.tmp");
	fs.mkdirSync(temp, { recursive: true });
	const base = fs.mkdtempSync(path.join(temp, "folders-"));
	const env = { ...process.env, APPDATA: base };
	const previous = process.env.APPDATA;
	process.env.APPDATA = base;
	const { openDatabase } = require("../db");
	let db = openDatabase();
	t.after(() => {
		db.close();
		if (previous === undefined) delete process.env.APPDATA;
		else process.env.APPDATA = previous;
		if (path.dirname(base) === temp && path.basename(base).startsWith("folders-")) {
			fs.rmSync(base, { recursive: true, force: true });
		}
	});

	function fixture(folder) {
		fs.mkdirSync(folder, { recursive: true });
		const git = (...args) => execFileSync("git", args, { cwd: folder, windowsHide: true });
		git("init", "-q");
		fs.writeFileSync(path.join(folder, "sample.txt"), "sample\n");
		git("add", "sample.txt");
		git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
			"-c", "commit.gpgsign=false", "commit", "-qm", "fixture");
	}
	const run = () => execFileSync(process.execPath, [path.resolve(__dirname, "../coreTracker.js")],
		{ cwd: base, env, encoding: "utf8" });
	const first = path.join(base, "Project files");
	const nested = path.join(first, "team", "app");
	const second = path.join(base, "other", "app");
	const missing = path.join(base, "unavailable");
	fixture(nested);
	fixture(second);
	for (const ignored of ["node_modules", "dist", ".cache", "build"]) {
		fs.mkdirSync(path.join(first, ignored, "ignored", ".git"), { recursive: true });
	}

	await t.test("root, nested, overlapping and duplicate selections persist without history", async () => {
		const result = await scanFolders(db, [first, second, nested, first]);
		assert.deepEqual(result.folders, [first, second, nested]);
		assert.deepEqual(new Set(result.repositories), new Set([nested, second]));
		if (process.platform === "win32") assert.equal(uniqueFolders([first, first.toUpperCase()]).length, 1);
		db.close();
		db = openDatabase();
		assert.deepEqual(getSettings(db).folders, result.folders);
		for (const table of ["runs", "daily_totals", "daily_repo_stats"]) {
			assert.equal(db.prepare("SELECT COUNT(*) FROM " + table).pluck().get(), 0);
		}
	});

	await t.test("cancel and invalid selections leave saved settings unchanged", async () => {
		const original = getSettings(db);
		await assert.rejects(scanFolders(db, ["relative"]), /absolute/);
		const controller = new AbortController();
		controller.abort();
		await assert.rejects(scanFolders(db, [], controller.signal), { name: "AbortError" });
		assert.deepEqual(getSettings(db), original);
	});

	await t.test("a missing root does not block other roots or lose its selection", async () => {
		const result = await scanFolders(db, [first, missing, second]);
		assert.deepEqual(result.skipped.map(item => item.path), [missing]);
		assert.equal(result.repositories.length, 2);
		assert.ok(getSettings(db).folders.includes(missing));
	});

	await t.test("tracker finds new repos, preserves totals and reuses IDs after removal", async () => {
		const added = path.join(first, "new");
		fixture(added);
		run();
		assert.equal(getSettings(db).repositories.length, 3);
		const id = db.prepare("SELECT id FROM repos WHERE path = ?").pluck().get(second);
		const totals = () => db.prepare("SELECT edits, commits FROM daily_totals").all();
		assert.deepEqual(totals(), [{ edits: 3, commits: 3 }]);
		await scanFolders(db, [first]);
		run();
		assert.deepEqual(totals(), [{ edits: 3, commits: 3 }]);
		assert.equal(db.prepare("SELECT is_active FROM repos WHERE id = ?").pluck().get(id), 0);
		await scanFolders(db, []);
		assert.match(run(), /Tracking skipped/);
		assert.equal(getSettings(db).repositories.length, 0);
		await scanFolders(db, [second]);
		assert.equal(db.prepare("SELECT id FROM repos WHERE is_active = 1").pluck().get(), id);
		assert.equal(db.prepare("SELECT COUNT(*) FROM daily_repo_stats").pluck().get(), 3);
		assert.deepEqual(db.pragma("foreign_key_check"), []);
	});
});
