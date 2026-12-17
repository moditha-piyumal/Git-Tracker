const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

test("encrypted backup and recovery", async t => {
	const temp = path.resolve(__dirname, "../../.tmp");
	fs.mkdirSync(temp, { recursive: true });
	const scratch = fs.mkdtempSync(path.join(temp, "backup-"));
	const previous = process.env.APPDATA;
	process.env.APPDATA = scratch;
	const storage = require("../storage");
	const { openDatabase } = require("../db");
	const service = require("../backup");
	const { snapshot, readArchive, seal, unseal } = require("../backup/archive");
	const { readKey, exportKey } = require("../backup/key");
	const folder = path.join(scratch, "Synced folder");
	const key = crypto.randomBytes(32);
	const keySource = () => key;
	const db = openDatabase();
	t.after(() => {
		db.close();
		if (previous === undefined) delete process.env.APPDATA;
		else process.env.APPDATA = previous;
		if (path.dirname(scratch) === temp && path.basename(scratch).startsWith("backup-")) {
			fs.rmSync(scratch, { recursive: true, force: true });
		}
	});

	db.exec("INSERT INTO repos(path,name) VALUES ('private-project', 'private-project'); " +
		"INSERT INTO daily_repo_stats(repo_id,date_yyyy_mm_dd,edits) VALUES (1,'2026-09-10',65); " +
		"INSERT INTO daily_totals(date_yyyy_mm_dd,edits) VALUES ('2026-09-10',65); " +
		"INSERT INTO runs(status) VALUES ('success'); " +
		"INSERT INTO settings(key,value) VALUES ('scan_folders','[]')");
	fs.writeFileSync(storage.badgesPath, '["Private badge"]');
	const original = snapshot();
	fs.mkdirSync(folder);
	await service.setDestination(folder);
	await assert.rejects(service.setDestination(storage.dataDir));
	await t.test("daily opt-in, snapshot of live WAL, encrypted verified copy", async () => {
		await service.backup({ daily: true, keySource });
		assert.deepEqual(fs.readdirSync(folder), []);
		await service.setAutomatic(true);
		const result = await service.backup({ daily: true, keySource });
		assert.equal(result.pending, 0);
		const saved = path.join(folder, result.lastName);
		const bytes = fs.readFileSync(saved);
		assert.ok(!bytes.includes("private-project") && !bytes.includes("Private badge"));
		assert.ok(!bytes.includes(key));
		assert.deepEqual(readArchive(saved, key).rows, original.rows);
		assert.notDeepEqual(seal(original, key), seal(original, key));
		assert.throws(() => unseal(bytes, crypto.randomBytes(32)));
		bytes[35] ^= 1;
		assert.throws(() => unseal(bytes, key));
		assert.throws(() => unseal(bytes.subarray(0, 27), key));
		const invalid = structuredClone(original);
		invalid.rows.daily_repo_stats[0][1] = 999;
		assert.throws(() => unseal(seal(invalid, key), key));
		assert.deepEqual(snapshot().rows, original.rows);
	});

	await t.test("portable recovery key, full restore and local rollback copy", async () => {
		const keyFile = path.join(scratch, "offline.gtkey");
		exportKey(keyFile, key);
		assert.throws(() => exportKey(keyFile, key));
		const archive = readArchive(path.join(folder, service.status().lastName), readKey(keyFile));
		db.exec("DELETE FROM daily_totals; DELETE FROM repos");
		fs.writeFileSync(storage.badgesPath, "[]");
		const before = snapshot();
		const rollback = await service.restore(archive, keySource);
		assert.deepEqual(snapshot().rows, original.rows);
		assert.deepEqual(snapshot().badges, original.badges);
		assert.deepEqual(readArchive(path.join(storage.backupDir, rollback), key).rows, before.rows);
		assert.equal(fs.readdirSync(folder).length, 1);
	});

	await t.test("interrupted sync keeps local data and retries later", async () => {
		const offline = path.join(scratch, "offline");
		fs.renameSync(folder, offline);
		await assert.rejects(service.backup({ keySource }), /Saved locally/);
		assert.equal(service.status().pending, 1);
		assert.ok(!fs.existsSync(folder));
		fs.renameSync(offline, folder);
		assert.equal((await service.backup({ keySource })).pending, 0);
		assert.equal(fs.readdirSync(folder).length, 3);
		assert.deepEqual(snapshot().rows, original.rows);
	});

	await t.test("retain 30 daily versions without removing manual or unrelated files", async () => {
		fs.writeFileSync(path.join(folder, "untouched.txt"), "example");
		for (let n = 0; n < 31; n++) await service.backup({ daily: true, keySource });
		const files = fs.readdirSync(folder);
		assert.equal(files.filter(file => file.includes("-daily-")).length, 30);
		assert.equal(files.filter(file => file.includes("-manual-")).length, 2);
		assert.ok(files.includes("untouched.txt"));
	});
});
