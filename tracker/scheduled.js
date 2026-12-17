// Dedicated Windows task entry point. No dashboard, tray, or resident timer.
const { app } = require("electron");
const log = require("./utils/logger");

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
	const { runTracker } = require("./coreTracker");
	try {
		await runTracker({ scheduled: true });
	} finally {
		// A partial Git failure must not prevent protecting the last good data.
		try {
			const result = await require("./backup").backup({ daily: true });
			if (result) log.info("Encrypted backup copied to the sync folder.");
		} catch (error) {
			log.warn("Backup: " + error.message);
		}
	}
	app.exit(0);
}).catch(error => {
	log.error(error.stack || error.message);
	app.exit(1);
});
