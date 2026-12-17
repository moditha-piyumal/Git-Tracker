const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { root } = require("../storage");

const pattern = /^gt-[0-9a-f]{16}-(daily|manual)-\d{8}T\d{9}Z-[a-f0-9]{12}\.gtbackup$/;

async function destination(folder) {
	if (!folder || !path.isAbsolute(folder)) throw new Error("Choose a synced folder first.");
	const resolved = await fs.realpath(folder);
	const relative = path.relative(root, resolved);
	if (!relative || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== "..")) {
		throw new Error("Choose a synced folder outside the Git Tracker profile.");
	}
	if (!(await fs.stat(resolved)).isDirectory()) throw new Error("Select a folder.");
	return folder;
}

// Never create the configured root. A disconnected mount must not silently
// turn into a local directory. Only encrypted bytes cross this boundary.
function syncedFolder(folder) {
	async function verify(local, target) {
		const digest = async file => crypto.createHash("sha256").update(await fs.readFile(file)).digest();
		if (!(await digest(local)).equals(await digest(target))) throw new Error("Backup copy did not match.");
	}

	async function upload(file) {
		await destination(folder);
		const name = path.basename(file);
		if (!pattern.test(name)) throw new Error("Invalid backup filename.");
		const target = path.join(folder, name);
		const temp = target + "." + crypto.randomUUID() + ".part";
		try {
			await fs.access(target);
		} catch (err) {
			if (err.code !== "ENOENT") throw err;
			try {
				await fs.copyFile(file, temp, fs.constants.COPYFILE_EXCL);
				await verify(file, temp);
				await fs.rename(temp, target);
			} finally {
				await fs.rm(temp, { force: true });
			}
		}
		await verify(file, target);
	}

	async function list() {
		return (await fs.readdir(folder, { withFileTypes: true })).filter(entry => entry.isFile());
	}

	async function removeDaily(name) {
		if (!pattern.test(name) || !name.includes("-daily-")) throw new Error("Invalid daily backup.");
		await fs.unlink(path.join(folder, name));
	}

	return { upload, list, removeDaily };
}

module.exports = { destination, syncedFolder, pattern };
