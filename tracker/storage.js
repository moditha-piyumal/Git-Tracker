const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

// Electron and standalone Node processes must resolve the same per-user paths,
// regardless of the working directory chosen by Windows Task Scheduler.
const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
if (!path.isAbsolute(appData)) throw new Error("APPDATA must be an absolute path.");

const root = path.join(appData, "Git Tracker");
const dataDir = path.join(root, "data");
const logDir = path.join(root, "logs");
const configDir = path.join(root, "config");
const backupDir = path.join(root, "backups");
const dbPath = path.join(dataDir, "gittracker.db");
const badgesPath = path.join(dataDir, "unlocked_badges.json");
const lockPath = path.join(dataDir, "tracker.lock");

function ensureStorage() {
	for (const dir of [dataDir, logDir, configDir, backupDir]) {
		fs.mkdirSync(dir, { recursive: true });
	}
	// Exclusive creation preserves existing badges on upgrades and concurrent starts.
	try {
		fs.writeFileSync(badgesPath, "[]\n", { flag: "wx" });
	} catch (err) {
		if (err.code !== "EEXIST") throw err;
	}
}

module.exports = {
	root, dataDir, logDir, configDir, backupDir, dbPath, badgesPath, lockPath,
	ensureStorage,
};
