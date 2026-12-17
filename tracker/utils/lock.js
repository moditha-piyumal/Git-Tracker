// tracker/utils/lock.js
const fs = require("fs");
const { dataDir, lockPath } = require("../storage");
const MAX_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

// 1️⃣ Create or verify the lock
function acquireLock() {
	try {
		fs.mkdirSync(dataDir, { recursive: true });
		if (fs.existsSync(lockPath)) {
			const stats = fs.statSync(lockPath);
			const age = Date.now() - stats.mtimeMs;

			if (age < MAX_AGE_MS) {
				// lock is fresh → another run likely active
				return { ok: false, reason: "active" };
			} else {
				// lock stale → delete and continue
				fs.unlinkSync(lockPath);
			}
		}

		const data = `PID=${process.pid}\nSTART=${new Date().toISOString()}\n`;
		fs.writeFileSync(lockPath, data, { flag: "wx" });
		return { ok: true };
	} catch (err) {
		if (err.code === "EEXIST") return { ok: false, reason: "active" };
		return { ok: false, reason: "error", error: err };
	}
}

// 2️⃣ Release the lock (cleanup)
function releaseLock() {
	try {
		if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
		return true;
	} catch {
		return false;
	}
}

module.exports = { acquireLock, releaseLock };
