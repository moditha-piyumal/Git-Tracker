const { dbPath, ensureStorage } = require("../storage");
const { runMigrations } = require("./migrate");
// The installer includes its own native SQLite build. The source checkout
// keeps the Node 20 and development Electron bindings separate.
const packaged = process.versions.electron && !process.env.ELECTRON_RUN_AS_NODE &&
	require("electron").app.isPackaged;
const Database = packaged
	? require("better-sqlite3/win32-x64")
	: process.versions.electron
		? require("../../electron_modules/node_modules/better-sqlite3")
		: require("better-sqlite3");

function openDatabase() {
	ensureStorage();
	const db = new Database(dbPath);
	try {
		db.pragma("journal_mode = WAL");
		db.pragma("foreign_keys = ON");
		runMigrations(db);
		return db;
	} catch (err) {
		db.close();
		throw err;
	}
}

function openReader(file = dbPath) {
	return new Database(file, { readonly: true, fileMustExist: true });
}

module.exports = { Database, openDatabase, openReader };
