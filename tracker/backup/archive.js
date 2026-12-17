const crypto = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const fs = require("node:fs");
const { Database, openReader, openDatabase } = require("../db");
const { runMigrations } = require("../db/migrate");
const { badgesPath } = require("../storage");
const { awardKey, readAwards } = require("../utils/metrics");
const { keyId } = require("./key");

const columns = {
	repos: "id,path,name,is_active,created_at",
	runs: "id,run_ts,started_at,finished_at,status,error_message,duration_ms,scanned_repos,version",
	daily_repo_stats: "id,repo_id,date_yyyy_mm_dd,insertions,deletions,edits,commits",
	daily_totals: "id,date_yyyy_mm_dd,insertions,deletions,edits,commits",
	settings: "key,value",
};
const tables = Object.keys(columns);
const limit = 128 * 1024 * 1024;
const magic = Buffer.from("GTB1");

function check(db) {
	if (db.pragma("integrity_check", { simple: true }) !== "ok" || db.pragma("foreign_key_check").length) {
		throw new Error("Database verification failed.");
	}
}

// Export only known application data, not SQLite files, credentials or executable SQL.
// A single SQLite read transaction includes committed WAL records.
function snapshot() {
	const db = openReader();
	try {
		return db.transaction(() => {
			check(db);
			const rows = {};
			for (const table of tables) {
				rows[table] = db.prepare("SELECT " + columns[table] + " FROM " + table + " ORDER BY 1").raw().all();
			}
			const badges = JSON.parse(fs.readFileSync(badgesPath, "utf8"));
			return { created: new Date().toISOString(), rows, badges };
		}).deferred();
	} finally {
		db.close();
	}
}

function seal(data, key) {
	const plain = Buffer.from(JSON.stringify(data));
	if (plain.length > limit) throw new Error("Backup exceeds the supported size.");
	const iv = crypto.randomBytes(12);
	const header = Buffer.concat([magic, Buffer.from(keyId(key), "hex"), iv]);
	const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
	cipher.setAAD(header);
	return Buffer.concat([header, cipher.update(gzipSync(plain)), cipher.final(), cipher.getAuthTag()]);
}

function insertRows(db, data) {
	for (const table of tables) {
		const placeholders = columns[table].split(",").map(() => "?").join(",");
		const insert = db.prepare("INSERT INTO " + table + " (" + columns[table] + ") VALUES (" + placeholders + ")");
		for (const row of data.rows[table]) insert.run(...row);
	}
	check(db);
}

function badgeCount(data) {
	const saved = data.rows.settings.find(([key]) => key === awardKey);
	return new Set([...data.badges, ...readAwards(saved?.[1]).map(a => a.name)]).size;
}

function unseal(bytes, key) {
	if (bytes.length < 41 || bytes.length > limit || !magic.equals(bytes.subarray(0, 4))) {
		throw new Error("This is not a supported Git Tracker backup.");
	}
	let data;
	try {
		const cipher = crypto.createDecipheriv("aes-256-gcm", key, bytes.subarray(12, 24));
		cipher.setAAD(bytes.subarray(0, 24));
		cipher.setAuthTag(bytes.subarray(-16));
		const zipped = Buffer.concat([cipher.update(bytes.subarray(24, -16)), cipher.final()]);
		data = JSON.parse(gunzipSync(zipped, { maxOutputLength: limit }));
	} catch {
		throw new Error("The recovery key is incorrect or the backup is damaged.");
	}
	if (!Number.isFinite(Date.parse(data.created)) || !Array.isArray(data.badges) ||
		!data.badges.every(item => typeof item === "string") ||
		!tables.every(table => Array.isArray(data.rows?.[table]))) {
		throw new Error("Invalid backup contents.");
	}
	const test = new Database(":memory:");
	try {
		test.pragma("foreign_keys = ON");
		runMigrations(test);
		test.transaction(() => insertRows(test, data))();
		require("../repoScanner").getFolders(test);
		badgeCount(data);
	} finally {
		test.close();
	}
	return data;
}

function readArchive(file, key) {
	if (fs.statSync(file).size > limit) throw new Error("Backup is too large.");
	return unseal(fs.readFileSync(file), key);
}

function writeBadges(bytes) {
	const temp = badgesPath + "." + crypto.randomUUID() + ".tmp";
	try {
		fs.writeFileSync(temp, bytes, { flag: "wx" });
		fs.renameSync(temp, badgesPath);
	} finally {
		fs.rmSync(temp, { force: true });
	}
}

// The caller holds the tracker lock, has verified the archive and has already
// saved a separate encrypted rollback snapshot.
function replaceData(data) {
	const previous = fs.readFileSync(badgesPath);
	const db = openDatabase();
	let changed = false;
	try {
		db.transaction(() => {
			for (const table of [...tables].reverse()) db.prepare("DELETE FROM " + table).run();
			insertRows(db, data);
			writeBadges(JSON.stringify(data.badges, null, 2));
			changed = true;
		}).immediate();
	} catch (error) {
		if (changed) writeBadges(previous);
		throw error;
	} finally {
		db.close();
	}
}

module.exports = { badgeCount, snapshot, seal, readArchive, unseal, replaceData };
