const { openDatabase } = require("./db");
const { getFolders, scanFolders } = require("./repoScanner");
const { localDay, collectActivity, saveActivity } = require("./activity");
const { recordMilestones } = require("./utils/metrics");
const { acquireLock, releaseLock } = require("./utils/lock");
const log = require("./utils/logger");

async function runTracker({ scheduled = false, now = new Date() } = {}) {
	if (!acquireLock().ok) throw new Error("Tracker or folder scan already running.");
	let db;
	const started = Date.now();
	const day = localDay(now);
	try {
		db = openDatabase();
		const folders = getFolders(db);
		if (!folders.length) {
			console.log("No configured folders. Tracking skipped.");
			return;
		}
		if (scheduled && db.prepare(
			"SELECT value FROM settings WHERE key = 'last_automatic_day'"
		).pluck().get() === day) {
			log.info("Automatic tracking already completed today.");
			return;
		}

		log.section(scheduled ? "Daily tracking" : "Manual tracking");
		const { skipped, repoStarts } = await scanFolders(db, folders, undefined, now);
		for (const entry of skipped) log.warn("Skipped " + entry.path + " (" + entry.code + ")");
		const { results, failures } = collectActivity(db, repoStarts, now, log);
		if (!results.length && !failures.length && !skipped.length) {
			log.info("No repositories found. Tracking skipped.");
			return;
		}

		const issue = failures.length || (!results.length && skipped.length)
			? "Could not read " + failures.length + " repositories. Skipped " + skipped.length + " locations."
			: null;
		const dayCount = db.transaction(() => {
			const count = saveActivity(db, results);
			if (!issue && !skipped.length) recordMilestones(db, day);
			db.prepare(`
				INSERT INTO runs (started_at, finished_at, status, duration_ms, scanned_repos, error_message)
				VALUES (datetime(?, 'unixepoch', 'localtime'), datetime('now', 'localtime'), ?, ?, ?, ?)
			`).run(started / 1000, issue ? "failed" : "success", Date.now() - started, results.length, issue);
			if (scheduled && !issue) {
				db.prepare(`
					INSERT INTO settings (key, value) VALUES ('last_automatic_day', ?)
					ON CONFLICT(key) DO UPDATE SET value = excluded.value
				`).run(day);
			}
			return count;
		}).immediate();
		log.info("Updated " + results.length + " repositories across " + dayCount + " days.");
		if (issue) throw new Error(issue);
	} finally {
		try {
			db?.close();
		} finally {
			releaseLock();
		}
	}
}

if (require.main === module) {
	runTracker().catch(error => {
		log.error(error.stack || error.message);
		process.exitCode = 1;
	});
}

module.exports = { runTracker };
