const { dialog, ipcMain, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const backups = require("../../backup");
const { readArchive, badgeCount } = require("../../backup/archive");
const { deviceKey, exportKey, readKey, keyId } = require("../../backup/key");
const { backupDir, root } = require("../../storage");

function within(folder, file) {
	if (!folder) return false;
	const rel = path.relative(folder, file);
	return !path.isAbsolute(rel) && rel.split(path.sep)[0] !== "..";
}

async function saveKey(win) {
	const key = deviceKey();
	const result = await dialog.showSaveDialog(win, {
		title: "Save the recovery key to a private offline location",
		defaultPath: "Git-Tracker-" + keyId(key) + ".gtkey",
		filters: [{ name: "Git Tracker recovery key", extensions: ["gtkey"] }],
	});
	if (result.canceled) return;
	const file = result.filePath;
	const folder = backups.status().folder;
	if ([root, folder, process.env.OneDrive, path.resolve(__dirname, "../../..")].some(dir => within(dir, file)) ||
		/[\\/]My Drive[\\/]/i.test(file)) {
		throw new Error("Choose a private location outside the project, sync folders and app storage.");
	}
	if (fs.existsSync(file)) throw new Error("Choose a new filename for the recovery key.");
	exportKey(file, key);
	return "Recovery key exported. Keep this file private and separate from your backups.";
}

async function chooseRestore(win, afterRestore) {
	const destination = backups.status().folder;
	const result = await dialog.showOpenDialog(win, {
		title: "Select an encrypted Git Tracker backup",
		defaultPath: destination && fs.existsSync(destination) ? destination : backupDir,
		properties: ["openFile"],
		filters: [{ name: "Git Tracker backup", extensions: ["gtbackup"] }],
	});
	if (result.canceled) return;
	const file = result.filePaths[0];
	let data;
	try {
		data = readArchive(file, deviceKey());
	} catch {
		const key = await dialog.showOpenDialog(win, {
			title: "Could not unlock automatically. Select the recovery key from the original PC",
			properties: ["openFile"],
			filters: [{ name: "Git Tracker recovery key", extensions: ["gtkey"] }],
		});
		if (key.canceled) return;
		data = readArchive(file, readKey(key.filePaths[0]));
	}
	const { response } = await dialog.showMessageBox(win, {
		type: "warning", title: "Restore backup", defaultId: 0, cancelId: 0,
		buttons: ["Cancel", "Replace current data"],
		message: "Restore your data from " + new Date(data.created).toLocaleString() + "?",
		detail: data.rows.daily_totals.length + " days, " + data.rows.repos.length + " repositories, " +
			badgeCount(data) + " badges. This replaces your activity, folder selections and badges. " +
			"Current data will first be backed up locally. Your Windows schedule and backup destination stay unchanged.",
	});
	if (response !== 1) return;
	const rollback = await backups.restore(data);
	await dialog.showMessageBox(win, {
		message: "Restored successfully. Review your repository folders on this PC.",
		detail: "Previous data was saved in " + path.join(backupDir, rollback),
	});
	win.close();
	afterRestore();
}

function registerBackup({ verifySender, getWindow, afterRestore }) {
	ipcMain.handle("settings:backup", async (event, action, value) => {
		verifySender(event);
		const win = getWindow();
		let message;
		try {
			switch (action) {
				case "status": break;
				case "automatic":
					await backups.setAutomatic(value);
					break;
				case "destination": {
					const result = await dialog.showOpenDialog(win, {
						title: "Choose your private Google Drive backup folder",
						properties: ["openDirectory", "createDirectory"],
					});
					if (!result.canceled) await backups.setDestination(result.filePaths[0]);
					break;
				}
				case "now":
					await backups.backup();
					message = "Encrypted copy verified in the folder. Google Drive handles online sync.";
					break;
				case "export": message = await saveKey(win); break;
				case "restore": await chooseRestore(win, afterRestore); break;
				case "local": {
					const error = await shell.openPath(backupDir);
					if (error) throw new Error("Could not open the local backup folder.");
					break;
				}
				default: throw new Error("Unsupported backup action.");
			}
			return { ...backups.status(), message };
		} catch (error) {
			return { ...backups.status(), error: error.message };
		}
	});
}

module.exports = { registerBackup };
