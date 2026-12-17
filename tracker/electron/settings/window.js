const { BrowserWindow, dialog, ipcMain } = require("electron");
const path = require("node:path");
const { openDatabase, openReader } = require("../../db");
const { getSettings, scanFolders, uniqueFolders } = require("../../repoScanner");
const { schedule } = require("../../schedule");
const { acquireLock, releaseLock } = require("../../utils/lock");

function registerSettings(dashboard, afterRestore) {
	let win;
	let scan;
	const allowed = new Set();

	ipcMain.on("open-settings", event => {
		if (event.sender !== dashboard.webContents) return;
		if (win) return win.focus();
		win = new BrowserWindow({
			parent: dashboard, modal: true,
			icon: path.join(__dirname, "../../../assets/git-tracker.ico"),
			width: 760, height: 730, minWidth: 560, minHeight: 450,
			autoHideMenuBar: true,
			backgroundColor: "#1e1e1e",
			webPreferences: {
				preload: path.join(__dirname, "preload.js"),
				contextIsolation: true, sandbox: true, nodeIntegration: false,
			},
		});
		win.on("close", () => scan?.abort());
		win.on("closed", () => {
			if (!dashboard.isDestroyed()) dashboard.webContents.send("settings-changed");
			win = null;
			allowed.clear();
		});
		win.loadFile(path.join(__dirname, "settings.html"));
	});

	function verifySender(event) {
		if (!win || event.sender !== win.webContents) throw new Error("Settings are unavailable.");
	}

	require("./backup").registerBackup({ verifySender, getWindow: () => win, afterRestore });

	ipcMain.handle("settings:schedule", async (event, changes) => {
		verifySender(event);
		try {
			return await schedule(changes);
		} catch (err) {
			console.error("Task Scheduler:", err.stderr || err.message);
			return { error: "Windows could not confirm the schedule. Check Task Scheduler and try again." };
		}
	});

	ipcMain.handle("settings:read", event => {
		verifySender(event);
		const db = openReader();
		try {
			const settings = getSettings(db);
			for (const folder of settings.folders) allowed.add(folder);
			return settings;
		} finally {
			db.close();
		}
	});

	ipcMain.handle("settings:choose", async event => {
		verifySender(event);
		const result = await dialog.showOpenDialog(win, {
			title: "Choose folders to scan",
			buttonLabel: "Add folders",
			properties: ["openDirectory", "multiSelections"],
		});
		if (result.canceled || !win || win.webContents !== event.sender) return [];
		const selected = uniqueFolders(result.filePaths);
		for (const folder of selected) allowed.add(folder);
		return selected;
	});

	ipcMain.handle("settings:scan", async (event, folders) => {
		verifySender(event);
		if (!Array.isArray(folders) || !folders.every(folder => allowed.has(folder))) {
			throw new Error("Choose folders using the folder picker.");
		}
		if (scan || !acquireLock().ok) {
			return { error: "Could not start a scan. Check whether the tracker is running and try again." };
		}
		scan = new AbortController();
		let db;
		try {
			db = openDatabase();
			const { folders: saved, repositories, skipped } = await scanFolders(db, folders, scan.signal);
			if (!dashboard.isDestroyed()) dashboard.webContents.send("settings-changed");
			return { folders: saved, repositories, skipped };
		} finally {
			db?.close();
			releaseLock();
			scan = null;
		}
	});
}

module.exports = { registerSettings };
