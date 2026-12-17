const fs = require("fs");
const path = require("path");

const { logDir } = require("../../storage");
const logFile = path.join(logDir, "ui-errors.log");

// Timestamp helper (YYYY-MM-DD HH:mm:ss)
function ts() {
	const now = new Date();
	const date = now.toLocaleDateString("en-CA"); // YYYY-MM-DD
	const time = now.toLocaleTimeString("en-GB", { hour12: false });
	return `${date} ${time}`;
}

// Safe stringify for context objects
function toJSON(val) {
	try {
		return JSON.stringify(val);
	} catch {
		return String(val);
	}
}

function logUIError(message, context = null) {
	try {
		fs.mkdirSync(logDir, { recursive: true });
		const line =
			`[${ts()}] [UI-ERROR] ${message}` +
			(context ? ` | context=${toJSON(context)}` : "") +
			"\n";
		fs.appendFileSync(logFile, line, "utf8");
		// Breadcrumb for you to see in DevTools
		console.log("[UI-LOG] wrote UI-ERROR to", logFile, "|", message);
	} catch (e) {
		console.error("[UI-LOG] Failed to write UI-ERROR:", e);
	}
}

module.exports = { logUIError };
