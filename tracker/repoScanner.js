const fs = require("node:fs/promises");
const path = require("node:path");
const { localDay } = require("./activity");

const ignored = new Set([
	"node_modules", "vendor", "dist", "build", "out", "coverage",
	"__pycache__", "venv", "$recycle.bin", "system volume information",
]);

function pathKey(folder) {
	return process.platform === "win32" ? folder.toLowerCase() : folder;
}

function uniqueFolders(folders) {
	if (!Array.isArray(folders)) throw new Error("Invalid folder list.");
	const unique = new Map();
	for (const folder of folders) {
		if (typeof folder !== "string" || !path.isAbsolute(folder)) {
			throw new Error("Choose a folder with an absolute path.");
		}
		const normalized = path.resolve(folder);
		unique.set(pathKey(normalized), normalized);
	}
	return [...unique.values()];
}

function getFolders(db) {
	const row = db.prepare("SELECT value FROM settings WHERE key = 'scan_folders'").get();
	return row ? uniqueFolders(JSON.parse(row.value)) : [];
}

function getSettings(db) {
	const repositories = db.prepare(
		"SELECT path FROM repos WHERE is_active = 1 ORDER BY path COLLATE NOCASE"
	).pluck().all();
	return { folders: getFolders(db), repositories };
}

// Use asynchronous directory reads so a large tree does not block the dashboard.
// Follow an explicitly selected root, but never descend through links or junctions.
async function discover(folders, signal, starts) {
	const repoStarts = new Map();
	const visited = new Set();
	const repositories = [];
	const skipped = [];
	for (const folder of folders) {
		signal?.throwIfAborted();
		let root;
		try {
			root = await fs.realpath(folder);
		} catch (error) {
			skipped.push({ path: folder, code: error.code });
			continue;
		}
		const pending = [root];
		while (pending.length) {
			signal?.throwIfAborted();
			const dir = pending.pop();
			const key = pathKey(dir);
			if (visited.has(key)) continue;
			visited.add(key);
			let entries;
			try {
				entries = await fs.readdir(dir, { withFileTypes: true });
			} catch (error) {
				skipped.push({ path: dir, code: error.code });
				continue;
			}
			for (const entry of entries) {
				const name = entry.name;
				// Linked worktrees and submodules have a .git file.
				if (name === ".git" && (entry.isDirectory() || entry.isFile())) {
					repositories.push(dir);
					repoStarts.set(dir, starts[pathKey(folder)]);
				} else if (entry.isDirectory() && !entry.isSymbolicLink() &&
					!name.startsWith(".") && !ignored.has(name.toLowerCase())) {
					pending.push(path.join(dir, name));
				}
			}
		}
	}
	return { repositories, skipped, repoStarts };
}

async function scanFolders(db, selected, signal, now = new Date()) {
	const folders = uniqueFolders(selected);
	// Keep the first opt-in day for each root, including unavailable or empty
	// folders. Removing a root drops its boundary so re-adding starts fresh.
	const prior = db.prepare("SELECT value FROM settings WHERE key = 'scan_starts'").pluck().get();
	const saved = prior ? JSON.parse(prior) : {};
	const starts = {};
	for (const folder of folders) {
		const key = pathKey(folder);
		starts[key] = saved[key] || localDay(now);
	}
	// The earliest continuous selection wins when roots overlap.
	const ordered = [...folders].sort((a, b) => starts[pathKey(a)].localeCompare(starts[pathKey(b)]));
	const { repositories, skipped, repoStarts } = await discover(ordered, signal, starts);
	signal?.throwIfAborted();

	// Only hold a SQLite write lock for the final reconciliation. Keep inactive
	// rows so re-adding a folder restores the same repo IDs and historical stats.
	db.transaction(() => {
		db.prepare(`
			INSERT INTO settings (key, value) VALUES ('scan_folders', ?)
			ON CONFLICT(key) DO UPDATE SET value = excluded.value
		`).run(JSON.stringify(folders));
		db.prepare("INSERT INTO settings (key, value) VALUES ('scan_starts', ?) " +
			"ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(starts));
		const existing = db.prepare("SELECT id, path FROM repos").all();
		const byPath = new Map(existing.map(row => [pathKey(row.path), row.id]));
		const activate = db.prepare("UPDATE repos SET is_active = 1, path = ? WHERE id = ?");
		const insert = db.prepare("INSERT INTO repos (path, name) VALUES (?, ?)");
		db.prepare("UPDATE repos SET is_active = 0 WHERE is_active = 1").run();
		for (const repo of repositories) {
			const id = byPath.get(pathKey(repo));
			if (id) activate.run(repo, id);
			else insert.run(repo, path.basename(repo) || repo);
		}
	}).immediate();

	return { ...getSettings(db), skipped, repoStarts };
}

module.exports = { getFolders, getSettings, scanFolders, uniqueFolders };
