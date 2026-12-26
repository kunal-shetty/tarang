/* Fails if a key or keystore is about to be published: npm run check:secrets */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"])
	.toString()
	.split("\0")
	.filter(Boolean);
const KEY = /\bsk_[A-Za-z0-9_]{16,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const PRIVATE_FILE = /(^|\/)\.env$|\.(jks|keystore)$/;
// The real values, when this computer has them, whatever they look like.
let known = [];
try {
	known = readFileSync("backend/.env", "utf8")
		.split("\n")
		.filter((line) => /^\w+=/.test(line))
		.map((line) => line.replace(/^[^=]*=/, "").trim().replace(/^["']|["']$/g, ""))
		.filter((value) => value.length >= 16 && !value.startsWith("paste-"));
} catch {
	// No .env here, such as in CI.
}
const found = files.filter((file) => {
	if (PRIVATE_FILE.test(file)) {
		return true;
	}
	let text;
	try {
		text = readFileSync(file, "latin1");
	} catch {
		return false; // Deleted but not yet committed.
	}
	return KEY.test(text) || known.some((value) => text.includes(value));
});
if (found.length > 0) {
	console.error(`These files hold a secret:\n${found.join("\n")}`);
	process.exit(1);
}
console.log(`No secrets in ${files.length} files`);
