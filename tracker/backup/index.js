const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { acquireLock, releaseLock } = require("../utils/lock");
const { ensureStorage, configDir, backupDir } = require("../storage");
const { deviceKey, keyId } = require("./key");
const { snapshot, seal, readArchive, replaceData } = require("./archive");
const drive = require("./drive");

const stateFile = path.join(configDir, "backups.json");

function readState() {
	if (!fs.existsSync(stateFile)) return { enabled: false, pending: [] };
	return JSON.parse(fs.readFileSync(stateFile, "utf8"));
}

function writeState(state) {
	const temp = stateFile + "." + crypto.randomUUID();
	fs.writeFileSync(temp, JSON.stringify(state, null, 2), { flag: "wx" });
	fs.renameSync(temp, stateFile);
}

async function locked(action) {
	if (!acquireLock().ok) throw new Error("Another operation is running. Please retry when it finishes.");
	try {
		ensureStorage();
		return await action();
	} finally {
		releaseLock();
	}
}

function status() {
	const state = readState();
	return {
		enabled: state.enabled, folder: state.folder || null, pending: state.pending.length,
		lastLocal: state.lastLocal, lastCopied: state.lastCopied, lastName: state.lastName,
		warning: state.warning,
	};
}

function setDestination(folder) {
	return locked(async () => {
		await drive.destination(folder);
		const state = readState();
		if (state.folder !== folder) {
			state.folder = folder;
			state.lastCopied = null;
			state.lastName = null;
			state.warning = null;
			writeState(state);
		}
		return status();
	});
}

function setAutomatic(enabled) {
	if (typeof enabled !== "boolean") throw new Error("Invalid backup preference.");
	return locked(() => {
		writeState({ ...readState(), enabled });
		return status();
	});
}

function createLocal(kind, key) {
	const data = snapshot();
	const stamp = data.created.replace(/[-:.]/g, "");
	const name = ["gt", keyId(key), kind, stamp, crypto.randomBytes(6).toString("hex")].join("-") + ".gtbackup";
	const file = path.join(backupDir, name);
	const bytes = seal(data, key);
	const temp = file + ".part";
	try {
		fs.writeFileSync(temp, bytes, { flag: "wx" });
		const restored = readArchive(temp, key);
		if (JSON.stringify(restored) !== JSON.stringify(data)) throw new Error("Snapshot comparison failed.");
		fs.renameSync(temp, file);
	} finally {
		fs.rmSync(temp, { force: true });
	}
	return name;
}

// Prune only this key's own daily snapshots after a verified upload.
// Manual backups, rollback snapshots and pending uploads are never expired.
async function rotate(state, key, provider) {
	const prefix = "gt-" + keyId(key) + "-daily-";
	const versions = (await provider.list()).map(file => file.name)
		.filter(name => drive.pattern.test(name) && name.startsWith(prefix)).sort().reverse();
	for (const name of versions.slice(30)) {
		if (state.pending.includes(name) || name === state.lastName) continue;
		await provider.removeDaily(name);
		fs.rmSync(path.join(backupDir, name), { force: true });
	}
}

function backup({ daily = false, keySource = deviceKey } = {}) {
	return locked(async () => {
		const state = readState();
		if (daily && !state.enabled) return;
		const provider = drive.syncedFolder(state.folder);
		const key = keySource();
		const name = createLocal(daily ? "daily" : "manual", key);
		state.lastLocal = new Date().toISOString();
		state.pending.unshift(name);
		state.warning = null;
		writeState(state);
		// Prioritize the latest snapshot, then retry interrupted uploads.
		for (const item of state.pending.slice(0, 4)) {
			if (!drive.pattern.test(item)) throw new Error("Invalid pending filename.");
			const file = path.join(backupDir, item);
			try {
				readArchive(file, key);
				await provider.upload(file);
			} catch (error) {
				state.warning = "Saved locally. Sync folder unavailable or copy failed. Pending backups retry on the next run.";
				writeState(state);
				if (item === name) throw new Error(state.warning);
				continue;
			}
			state.pending = state.pending.filter(candidate => candidate !== item);
			if (item === name) {
				state.lastCopied = new Date().toISOString();
				state.lastName = name;
			}
			writeState(state);
		}
		if (daily) {
			try {
				await rotate(state, key, provider);
			} catch {
				state.warning = "Folder copy verified. Old versions could not be rotated.";
				writeState(state);
			}
		}
		return status();
	});
}

function restore(data, keySource = deviceKey) {
	return locked(() => {
		const rollback = createLocal("rollback", keySource());
		replaceData(data);
		return rollback;
	});
}

module.exports = { status, setDestination, setAutomatic, backup, restore };
