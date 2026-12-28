import { exports } from "cloudflare:workers";
import { vi } from "vite-plus/test";

export const post = (path: string, body: unknown): Promise<Response> => {
	const text = JSON.stringify(body);
	return exports.default.fetch(`https://example.com${path}`, {
		method: "POST",
		body: text,
		headers: { "content-length": String(new TextEncoder().encode(text).length) },
	});
};

export const sendAudio = (
	path: string,
	type = "audio/webm;codecs=opus",
	size = 2000,
): Promise<Response> =>
	exports.default.fetch(`https://example.com${path}`, {
		method: "POST",
		body: new Uint8Array(size),
		headers: { "content-type": type, "content-length": String(size) },
	});

/** Answers Sarvam's endpoints from a table, and records what was sent. */

export const mockSarvam = (
	replies: Record<string, object>,
): Array<{ path: string; model: string; body: string }> => {
	const calls: Array<{ path: string; model: string; body: string }> = [];
	vi.stubGlobal("fetch", (url: string, init: { body?: string | FormData }) => {
		const path = new URL(url).pathname;
		const model = typeof init.body === "object" ? String(init.body.get("model")) : "";
		calls.push({ path, model, body: typeof init.body === "string" ? init.body : "" });
		return Promise.resolve(Response.json(replies[path]));
	});
	return calls;
};
