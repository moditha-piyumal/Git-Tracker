const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { configDir } = require("../storage");

const keyPath = path.join(configDir, "backup-key.dpapi");

// Pass secrets through a private pipe, never through arguments, env or logs.
// DPAPI CurrentUser also works in the daily task's separate Electron process.
function dpapi(input, protect) {
	const method = protect ? "Protect" : "Unprotect";
	const command = [
		"$ErrorActionPreference = 'Stop'",
		"Add-Type -AssemblyName System.Security",
		"$data = [Convert]::FromBase64String([Console]::In.ReadToEnd())",
		"$result = [Security.Cryptography.ProtectedData]::" + method + "($data,$null,'CurrentUser')",
		"[Console]::Write([Convert]::ToBase64String($result))",
	].join("; ");
	const powershell = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
	const result = spawnSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", command], {
		windowsHide: true, timeout: 15000, input: input.toString("base64"), encoding: "utf8",
	});
	if (result.status !== 0 || !result.stdout) throw new Error("Windows could not access the protected backup key.");
	return Buffer.from(result.stdout, "base64");
}

function deviceKey() {
	if (!fs.existsSync(keyPath)) {
		const key = crypto.randomBytes(32);
		const wrapped = dpapi(key, true);
		if (!dpapi(wrapped, false).equals(key)) throw new Error("Could not verify key protection.");
		fs.writeFileSync(keyPath, wrapped, { flag: "wx" });
		return key;
	}
	const key = dpapi(fs.readFileSync(keyPath), false);
	if (key.length !== 32) throw new Error("Invalid protected key.");
	return key;
}

function keyId(key) {
	return crypto.createHash("sha256").update(key).digest("hex").slice(0, 16);
}

function exportKey(file, key = deviceKey()) {
	if (!file.toLowerCase().endsWith(".gtkey")) throw new Error("Use a .gtkey file.");
	fs.writeFileSync(file, "GT1-" + keyId(key) + "-" + key.toString("base64"), { flag: "wx", mode: 0o600 });
}

function readKey(file) {
	if (fs.statSync(file).size > 128) throw new Error("Invalid recovery key file.");
	const match = /^GT1-([a-f0-9]{16})-([A-Za-z0-9+/]{43}=)$/.exec(fs.readFileSync(file, "utf8").trim());
	const key = match && Buffer.from(match[2], "base64");
	if (!match || key.length !== 32 || keyId(key) !== match[1]) throw new Error("Invalid recovery key file.");
	return key;
}

module.exports = { deviceKey, keyId, exportKey, readKey };
