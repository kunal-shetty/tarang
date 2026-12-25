import { env } from "cloudflare:workers";
import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";

const POLL_MS = 1500;
/** Keeps one list well under the 50 outgoing requests a Worker may make. */
const MAX_POLLS = 26;

function failed(status: number, code: string): never {
	console.error(JSON.stringify({ event: "sarvam_error", path: "agent", status, code }));
	if (status === 402) {
		throw new ApiError(503, "credits_exhausted", "Tara has run out of credits.");
	}
	throw new ApiError(502, "sarvam_error", "Tara could not make a list. Try again.");
}

/** Managed Agents has its own address and takes the Sarvam key as a bearer token. */
async function send(key: string, method: string, path: string, body?: object): Promise<Response> {
	let response: Response;
	try {
		response = await fetch(env.MANAGED_AGENTS_URL + path, {
			method,
			headers: {
				authorization: `Bearer ${key}`,
				"x-panja-origin": "managed_agents",
				...(body && { "content-type": "application/json" }),
			},
			...(body && { body: JSON.stringify(body) }),
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		throw new ApiError(504, "sarvam_timeout", "Sarvam took too long to answer.");
	}
	if (!response.ok) {
		await response.body?.cancel();
		return failed(response.status, "http");
	}
	return response;
}

async function sendJson(
	key: string,
	method: string,
	path: string,
	body?: object,
): Promise<Record<string, unknown>> {
	const data: unknown = await (await send(key, method, path, body)).json();
	return isRecord(data) ? data : failed(200, "bad_reply");
}

function idFrom(value: unknown): string {
	return typeof value === "string" && value ? encodeURIComponent(value) : failed(200, "no_id");
}

/**
 * Gives one of our Managed Agents a single message and returns its structured answer. Sarvam keeps
 * sessions until they are deleted, so `afterwards` receives the deletion, whatever happens.
 */
export async function askAgent(
	key: string,
	agentId: string,
	text: string,
	afterwards: (work: Promise<void>) => void,
): Promise<unknown> {
	const { id: rawId } = await sendJson(key, "POST", "/v1/conversations", { agentId });
	const session = `/v1/conversations/${idFrom(rawId)}`;
	try {
		const { responseId } = await sendJson(key, "POST", "/v1/responses", {
			id: rawId,
			agentId,
			stream: false,
			message: { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text }] },
		});
		const turn = `${session}/responses/${idFrom(responseId)}`;
		for (let poll = 0; poll < MAX_POLLS; poll++) {
			await scheduler.wait(POLL_MS);
			const { status } = await sendJson(key, "GET", `${turn}/status`);
			if (status === "completed") {
				return (await sendJson(key, "GET", turn))["structuredOutput"];
			}
			if (status !== "in_progress") {
				return failed(200, String(status));
			}
		}
		throw new ApiError(504, "sarvam_timeout", "Tara's list took too long. Try again.");
	} finally {
		afterwards(forget(key, session));
	}
}

async function forget(key: string, session: string): Promise<void> {
	try {
		const response = await send(key, "DELETE", session);
		await response.body?.cancel();
	} catch {
		console.error(JSON.stringify({ event: "session_not_deleted" }));
	}
}
