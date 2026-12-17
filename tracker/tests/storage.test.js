const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

test("Git Tracker storage", async (t) => {
	const project = path.resolve(__dirname, "../..");
	const tempDir = path.join(project, ".tmp");
	fs.mkdirSync(tempDir, { recursive: true });
	const sandbox = fs.mkdtempSync(path.join(tempDir, "storage-"));
	const original = process.env.APPDATA;
	process.env.APPDATA = sandbox;
	t.after(() => {
		if (original === undefined) delete process.env.APPDATA;
		else process.env.APPDATA = original;
		if (path.dirname(sandbox) === tempDir && path.basename(sandbox).startsWith("storage-")) {
			fs.rmSync(sandbox, { recursive: true, force: true });
		}
	});

	const storage = require("../storage");
	const { openDatabase, openReader } = require("../db");
	const run = (file) => execFileSync(process.execPath, [path.resolve(__dirname, "..", file)], {
		cwd: sandbox, encoding: "utf8",
	});
	assert.equal(storage.root, path.join(sandbox, "Git Tracker"));
	assert.equal(storage.dbPath, path.join(storage.root, "data", "gittracker.db"));

	await t.test("an unconfigured scheduled launch creates no history", () => {
		assert.match(run("coreTracker.js"), /Tracking skipped/);
		for (const dir of ["data", "logs", "config", "backups"]) {
			assert.ok(fs.statSync(path.join(storage.root, dir)).isDirectory());
		}
		assert.deepEqual(JSON.parse(fs.readFileSync(storage.badgesPath)), []);
		assert.equal(fs.existsSync(storage.lockPath), false);
		assert.deepEqual(fs.readdirSync(storage.logDir), []);
		run("db/smoke.js");
		run("db/migrate.js");
		const db = openReader();
		try {
			for (const table of ["repos", "daily_repo_stats", "daily_totals", "runs", "settings"]) {
				assert.equal(db.prepare("SELECT COUNT(*) FROM " + table).pluck().get(), 0, table);
			}
			assert.equal(db.pragma("integrity_check", { simple: true }), "ok");
			assert.deepEqual(db.pragma("foreign_key_check"), []);
			assert.equal(db.readonly, true);
		} finally {
			db.close();
		}
	});

	await t.test("restarting keeps new records and badges intact", () => {
		const db = openDatabase();
		try {
			assert.equal(db.pragma("journal_mode", { simple: true }), "wal");
			assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
			db.prepare("INSERT INTO daily_totals (date_yyyy_mm_dd, edits) VALUES (?, ?)").run("2030-01-02", 42);
			fs.writeFileSync(storage.badgesPath, '["Test badge"]');
		} finally {
			db.close();
		}
		run("db/migrate.js");
		const reader = openReader();
		try {
			assert.deepEqual(reader.prepare("SELECT edits FROM daily_totals").pluck().all(), [42]);
			assert.deepEqual(JSON.parse(fs.readFileSync(storage.badgesPath)), ["Test badge"]);
		} finally {
			reader.close();
		}
	});

	await t.test("health checks, locks and loggers share per-user storage", () => {
		const { dbExistsAndWritable, recentSuccess } = require("../utils/health");
		const { acquireLock, releaseLock } = require("../utils/lock");
		assert.equal(dbExistsAndWritable().ok, true);
		assert.equal(recentSuccess().reason, "no_runs");
		assert.equal(acquireLock().ok, true);
		assert.ok(fs.existsSync(storage.lockPath));
		assert.equal(releaseLock(), true);
		require("../utils/logger").info("Test");
		require("../electron/modules/uiLogger").logUIError("Test");
		assert.ok(fs.existsSync(path.join(storage.logDir, "ui-errors.log")));
		assert.ok(fs.readdirSync(storage.logDir).some((name) => name.startsWith("tracker-")));
	});
});
