const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const run = promisify(execFile);

// Task Scheduler is the source of truth. Never pass renderer input as code.
function schedule(changes) {
	return runTaskCommand(changes === undefined ? "read" : "save", changes);
}

function manageInstallation(mode) {
	if (!["install", "remove"].includes(mode) || !require("electron").app.isPackaged) {
		throw new Error("Installer commands require the packaged app.");
	}
	return runTaskCommand(mode);
}

async function runTaskCommand(mode, changes) {
	const packaged = process.versions.electron && !process.env.ELECTRON_RUN_AS_NODE &&
		require("electron").app.isPackaged;
	if (process.platform !== "win32") throw new Error("Windows Task Scheduler is required.");
	if (changes !== undefined && (!changes || typeof changes.enabled !== "boolean" ||
		typeof changes.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(changes.time))) {
		throw new Error("Choose a valid local time.");
	}
	const script = fs.readFileSync(path.join(__dirname, "schedule.ps1"), "utf8");
	const powershell = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const { stdout } = await run(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
		windowsHide: true,
		timeout: 30000,
		env: {
			...process.env,
			GT_MODE: mode,
			GT_TIME: changes?.time || "23:00",
			GT_ENABLED: mode === "install" || changes?.enabled ? "yes" : "no",
			GT_EXE: process.versions.electron ? process.execPath : require("electron"),
			GT_ENTRY: packaged ? "" : path.join(__dirname, "scheduled.js"),
		},
	});
	const result = JSON.parse(stdout);
	if (changes && (result.enabled !== changes.enabled || result.time !== changes.time)) {
		throw new Error("Windows did not confirm the new schedule.");
	}
	return result;
}

module.exports = { schedule, manageInstallation };
