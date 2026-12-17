// tracker/utils/health.js
const fs = require("fs");
const { dbPath } = require("../storage");
const { openReader } = require("../db");

function dbExistsAndWritable() {
	try {
		if (!fs.existsSync(dbPath)) {
			return { ok: false, reason: "not_found" };
		}
		fs.accessSync(dbPath, fs.constants.R_OK | fs.constants.W_OK);
		return { ok: true };
	} catch (err) {
		return { ok: false, reason: "unreadable", error: err };
	}
}

function recentSuccess(hours = 36) {
	let db; // declare outside so we can close it in finally
	try {
		if (!fs.existsSync(dbPath)) {
			return { ok: false, reason: "not_found" };
		}

		db = openReader();
		const stmt = db.prepare(
			"SELECT finished_at FROM runs WHERE status='success' ORDER BY finished_at DESC LIMIT 1"
		);
		const row = stmt.get();

		if (!row) {
			return { ok: false, reason: "no_runs" };
		}

		const lastRun = new Date(row.finished_at.replace(" ", "T"));
		const ageHrs = (Date.now() - lastRun.getTime()) / (1000 * 60 * 60);

		if (ageHrs > hours) {
			return { ok: false, reason: "stale", lastSuccess: lastRun };
		}

		return { ok: true, lastRun };
	} catch (err) {
		return { ok: false, reason: "query_failed", error: err };
	} finally {
		if (db) db.close(); // ✅ always closes the connection
	}
}

module.exports = { dbExistsAndWritable, recentSuccess };
