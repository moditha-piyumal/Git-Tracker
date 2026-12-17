// tracker/electron/main.js
const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const { spawn, execFile } = require("child_process");
const icon = path.join(__dirname, "../../assets/git-tracker.ico");

const { localDay } = require("../activity");
const { dashboard, calendarDays, fullHistory, dashboardVersion } = require("../utils/metrics");
const { openDatabase, openReader } = require("../db");
// Demo databases are read-only and do not share the user's achievements.
const previewPath = app.isPackaged ? undefined : process.env.GIT_TRACKER_DB_PATH || undefined;
if (!previewPath) openDatabase().close();

// --- History window reference ---
let historyWin = null;
// Restoring a backup restores earned medals silently, including on a new PC.
let restored = false;
let displayedVersion;

function createWindow() {
	const win = new BrowserWindow({
		icon,
		width: 1000,
		minWidth: 480, minHeight: 440,
		height: 800,
		backgroundColor: "#1e1e1e",
		webPreferences: {
			nodeIntegration: true,
			contextIsolation: false,
		},
		title: "Git Tracker",
	});

	if (!previewPath) require("./settings/window").registerSettings(win, () => {
		if (historyWin && !historyWin.isDestroyed()) historyWin.close();
		restored = true;
		win.reload();
	});
	win.loadFile(path.join(__dirname, "dashboard.html"));
	if (!previewPath) {
		// Check only on return. A normal run can change charts without earning a medal.
		win.on("focus", () => {
			if (!displayedVersion || restored || win.getChildWindows().length) return;
			const state = readSnapshot((db, today) => ({ version: dashboardVersion(db, today) }));
			if (state.ok && state.version !== displayedVersion) win.webContents.send("dashboard-changed");
		});
		execFile("git", ["--version"], { windowsHide: true, timeout: 10000 }, error => {
			if (!error || win.isDestroyed()) return;
			dialog.showMessageBox(win, {
				type: "warning", title: "Git Tracker",
				message: "Git for Windows is required to track activity.",
				detail: "Install Git for Windows or add Git to PATH, then restart Git Tracker. Saved history and backups are still available.",
			});
		});
	}
}

// ----------------------------------------------------
// 🪟 Factory: History Window (Full Journey View)
// ----------------------------------------------------
function createHistoryWindow() {
	if (historyWin && !historyWin.isDestroyed()) {
		historyWin.focus();
		return;
	}

	historyWin = new BrowserWindow({
		icon,
		width: 1200,
		minWidth: 480, minHeight: 440,
		height: 800,
		backgroundColor: "#1e1e1e",
		webPreferences: {
			nodeIntegration: true,
			contextIsolation: false,
		},
		title: "Git Tracker — Full History",
	});

	historyWin.loadFile(path.join(__dirname, "history", "historyWindow.html"));

	historyWin.on("closed", () => {
		historyWin = null;
	});
}

// A single read transaction keeps the dashboard consistent if a scheduled
// writer commits between queries. Each request uses one local calendar day.
function readSnapshot(query) {
	let db;
	try {
		db = openReader(previewPath);
		const today = localDay(new Date());
		return { ok: true, ...db.transaction(() => query(db, today)).deferred() };
	} catch (err) {
		return { ok: false, message: "DB error: " + err.message };
	} finally {
		db?.close();
	}
}

ipcMain.handle("get-dashboard-data", () => {
	const data = readSnapshot(dashboard);
	if (!data.ok) return data;
	displayedVersion = data.version;
	data.preview = Boolean(previewPath);
	data.restored = restored;
	restored = false;
	const last = data.lastRun;
	if (!previewPath) {
		try {
			const { enabled, lastCopied, warning, pending } = require("../backup").status();
			data.backup = { enabled, lastCopied, warning, pending };
		} catch {
			data.backup = { warning: "Could not read backup status." };
		}
	}
	if (previewPath) {
		data.canTrack = false;
		data.message = "Preview mode";
	} else if (!data.canTrack) {
		data.message = "No active repositories. Choose folders in Settings.";
	} else if (!last) {
		data.message = "Repositories ready. Run the tracker to record today's activity.";
	} else {
		const stamp = last.finished_at ? " · " + last.finished_at.slice(0, 16) : "";
		const count = last.scanned_repos == null ? "" : " · " + last.scanned_repos + (last.scanned_repos === 1 ? " repo" : " repos");
		const elapsed = last.duration_ms == null ? "" : " · " + last.duration_ms + " ms";
		data.message = (last.status === "success" ? "Successful run" : "Failed run") + stamp + count + elapsed;
	}
	return data;
});

ipcMain.handle("get-calendar-days", (_, year, repoId) =>
	readSnapshot((db, today) => calendarDays(db, today, year, repoId)));

ipcMain.handle("get-all-daily-edits", () => readSnapshot(fullHistory));

ipcMain.handle("run-tracker-now", async () => {
	if (previewPath) return { ok: false };
	// Discovery time varies with folder size. Refresh only after the tracker exits.
	return new Promise((resolve) => {
		const args = app.isPackaged ? ["--track-now"] : [path.join(__dirname, "..", "coreTracker.js")];
		const tracker = spawn(process.execPath, args, {
			env: app.isPackaged ? process.env : { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
			windowsHide: true,
			stdio: "ignore",
		});
		tracker.on("error", () => resolve({ ok: false }));
		tracker.on("close", code => resolve({ ok: code === 0 }));
	});
});

// ----------------------------------------------------
// 🧠 IPC: Open History Window
// Opens the full-history window on demand
ipcMain.on("open-history-window", () => {
	createHistoryWindow();
});
// ----------------------------------------------------

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
