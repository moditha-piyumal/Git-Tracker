const { execFileSync } = require("node:child_process");

function localDay(date) {
	const pad = number => String(number).padStart(2, "0");
	return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}

// Git timestamps are seconds since the epoch. Group by local committer date,
// independent of commit messages, filename characters and the author's timezone.
function readActivity(folder, firstDay, now) {
	const start = new Date(firstDay + "T00:00:00");
	if (!Number.isFinite(start.getTime()) || start > now) throw new Error("Invalid recovery interval.");
	const days = new Map();
	for (const cursor = new Date(start); cursor <= now; cursor.setDate(cursor.getDate() + 1)) {
		days.set(localDay(cursor), { insertions: 0, deletions: 0, commits: 0 });
	}
	const git = (...args) => execFileSync("git", args, {
		cwd: folder, windowsHide: true, encoding: "utf8", timeout: 120000,
		maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
	});
	let output;
	try {
		output = git("log", "--no-color", "--no-show-signature", "--no-merges", "-M",
			"--format=commit:%ct", "--numstat",
			"--since=@" + Math.floor(start.getTime() / 1000),
			"--until=@" + Math.floor(now.getTime() / 1000));
	} catch (error) {
		// An unborn branch is a valid empty repository. Other Git errors must
		// leave the previous rows and the recovery boundary intact.
		if (error.status === 128 && git("rev-list", "--all", "--max-count=1").trim() === "") return days;
		throw error;
	}
	let stats;
	for (const line of output.split(/\r?\n/)) {
		if (line.startsWith("commit:")) {
			stats = days.get(localDay(new Date(Number(line.slice(7)) * 1000)));
			if (stats) stats.commits++;
			continue;
		}
		const change = /^(\d+)\t(\d+)\t/.exec(line);
		if (stats && change) {
			stats.insertions += Number(change[1]);
			stats.deletions += Number(change[2]);
		}
	}
	return days;
}

function collectActivity(db, starts, now, log) {
	const repos = db.prepare("SELECT id, path FROM repos WHERE is_active = 1").all();
	const lastDate = db.prepare("SELECT MAX(date_yyyy_mm_dd) FROM daily_repo_stats WHERE repo_id = ?").pluck();
	const results = [];
	const failures = [];
	for (const repo of repos) {
		// Include the last recorded day again to capture commits after that run.
		const first = starts.get(repo.path) || localDay(now);
		const last = lastDate.get(repo.id);
		const since = last && last > first ? last : first;
		try {
			results.push({ id: repo.id, days: readActivity(repo.path, since, now) });
		} catch (error) {
			log.error(repo.path + " — " + error.message);
			failures.push(repo.path);
		}
	}
	return { results, failures };
}

function saveActivity(db, results) {
	const save = db.prepare(
		"INSERT INTO daily_repo_stats (repo_id,date_yyyy_mm_dd,insertions,deletions,edits,commits) " +
		"VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(repo_id,date_yyyy_mm_dd) DO UPDATE SET " +
		"insertions=excluded.insertions, deletions=excluded.deletions, edits=excluded.edits, commits=excluded.commits"
	);
	const total = db.prepare(
		"INSERT INTO daily_totals (date_yyyy_mm_dd,insertions,deletions,edits,commits) " +
		"SELECT date_yyyy_mm_dd,SUM(insertions),SUM(deletions),SUM(insertions + deletions),SUM(commits) " +
		"FROM daily_repo_stats WHERE date_yyyy_mm_dd = ? GROUP BY date_yyyy_mm_dd " +
		"ON CONFLICT(date_yyyy_mm_dd) DO UPDATE SET insertions=excluded.insertions, " +
		"deletions=excluded.deletions, edits=excluded.edits, commits=excluded.commits"
	);
	const touched = new Set();
	for (const { id, days } of results) {
		for (const [date, stats] of days) {
			const { insertions, deletions, commits } = stats;
			save.run(id, date, insertions, deletions, insertions + deletions, commits);
			touched.add(date);
		}
	}
	// Include rows from removed and temporarily inaccessible repositories.
	for (const day of touched) total.run(day);
	return touched.size;
}

module.exports = { localDay, collectActivity, saveActivity };
