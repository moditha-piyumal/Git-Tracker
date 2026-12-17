// Run from the project root after npm run dist:win. No installer is launched.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { listPackage, extractFile } = require("@electron/asar");
const { productName, version, main } = require("./package.json");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const app = path.join(dist, "win-unpacked");
const archive = path.join(app, "resources", "app.asar");
const ico = readFileSync(path.join(root, "assets/git-tracker.ico"));
const entries = listPackage(archive).map(file => file.replaceAll("\\", "/").slice(1));
const manifest = JSON.parse(extractFile(archive, "package.json"));
assert.equal(manifest.version, version);
assert.equal(manifest.main, main);
assert.equal(version, require("../package.json").version);
for (const file of entries) {
	assert.doesNotMatch(file, /(^|\/)(data|backups|logs|tests|\.git|\.env)(\/|$)|\.(db(-wal|-shm)?|sqlite3?|key|gtkey|gtbackup|dpapi|log|pem)$/i);
	if (file.startsWith("tracker/") && path.extname(file)) {
		assert.match(file, /\.(js|ps1|css|html)$/);
		assert.ok(extractFile(archive, path.normalize(file)).equals(readFileSync(path.join(root, file))), file);
	}
}
for (const file of [main, "tracker/scheduled.js", "tracker/schedule.ps1", "tracker/electron/dashboard.html",
	"tracker/electron/settings/preload.js", "tracker/electron/history/historyRenderer.js"]) {
	assert.ok(entries.includes(file), file);
}
assert.deepEqual(entries.filter(file => file.endsWith(".node")), ["node_modules/better-sqlite3/prebuilds/win32-x64.node"]);
assert.ok(extractFile(archive, path.join("assets", "git-tracker.ico")).equals(ico));
const installer = path.join(dist, "Git-Tracker-Setup-" + version + ".exe");
for (const file of [path.join(app, productName + ".exe"), installer]) {
	const binary = readFileSync(file);
	assert.equal(binary.toString("ascii", 0, 2), "MZ");
	for (let i = 0; i < ico.readUInt16LE(4); i++) {
		const index = 6 + i * 16;
		const offset = ico.readUInt32LE(index + 12);
		const size = ico.readUInt32LE(index + 8);
		assert.ok(binary.includes(ico.subarray(offset, offset + size)), "Missing icon size in " + file);
	}
	console.log(path.basename(file), createHash("sha256").update(binary).digest("hex"));
}
console.log("Packaged sources, native module, data exclusions and icon resources verified.");
