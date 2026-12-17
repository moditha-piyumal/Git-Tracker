// Windows uses the same packaged executable for the UI and one-shot jobs.
const { app } = require("electron");
const path = require("node:path");
const { root } = require("./storage");

app.setAppUserModelId("com.modithapiyumal.gittracker");
app.setPath("userData", path.join(root, "runtime"));
delete process.env.GIT_TRACKER_DB_PATH;

const mode = process.argv[1];
if (mode === "--scheduled") {
	require("./scheduled");
} else if (["--track-now", "--install-task", "--remove-task"].includes(mode)) {
	app.disableHardwareAcceleration();
	app.whenReady().then(async () => {
		if (mode === "--track-now") {
			await require("./coreTracker").runTracker();
		} else {
			await require("./schedule").manageInstallation(mode === "--install-task" ? "install" : "remove");
		}
		app.exit(0);
	}).catch(error => {
		require("./utils/logger").error(error.message);
		app.exit(1);
	});
} else {
	require("./electron/main");
}
