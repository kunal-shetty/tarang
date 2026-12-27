/* Lets plain Node run the Worker's own TypeScript, so the evals test the real code. */
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

const WORKERS = "cloudflare:workers";

export function resolve(specifier, context, next) {
	return specifier === WORKERS
		? { url: WORKERS, format: "module", shortCircuit: true }
		: next(specifier, context);
}

export async function load(url, context, next) {
	if (url === WORKERS) {
		// The few settings that making a bulletin and a to-do list need.
		const source = `export const env = {
			SARVAM_URL: process.env.SARVAM_URL ?? "https://api.sarvam.ai",
			MANAGED_AGENTS_URL: process.env.MANAGED_AGENTS_URL,
			TODO_AGENT: process.env.TODO_AGENT,
		};`;
		return { format: "module", source, shortCircuit: true };
	}
	if (url.startsWith("file:") && url.endsWith(".ts")) {
		const source = stripTypeScriptTypes(await readFile(new URL(url), "utf8"));
		return { format: "module", source, shortCircuit: true };
	}
	return next(url, context);
}
