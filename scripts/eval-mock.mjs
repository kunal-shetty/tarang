/* Runs the bulletin eval against the pretend Sarvam in backend/test/mock-sarvam.mjs. */
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

const url = "http://127.0.0.1:8799";
const server = spawn(process.execPath, ["backend/test/mock-sarvam.mjs", "--server-only"], {
	stdio: "ignore",
});
try {
	for (let i = 0; i < 50; i++) {
		if (await fetch(url).then(() => true, () => false)) {
			break;
		}
		await wait(100);
	}
	const run = spawn(
		process.execPath,
		["--import", "./evals/register.mjs", "evals/bulletins.mjs", "--only", "hinglish:evening"],
		{ stdio: "inherit", env: { ...process.env, SARVAM_URL: url } },
	);
	process.exitCode = await new Promise((resolve) => run.on("exit", (code) => resolve(code ?? 1)));
} finally {
	server.kill();
}
