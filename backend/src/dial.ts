import { env } from "cloudflare:workers";
import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";
import { languageOf } from "./call.ts";
import type { Turn, Words } from "./call.ts";
import { signParts, verifyParts } from "./signature.ts";

/* The phone side of "Call for me": who may be rung and when, and Sarvam's outbound calls. */

const isReady = (): boolean =>
	Boolean(env.CALL_APP && env.CALL_CONNECTION && env.CALL_PHONE) && Number(env.CALL_VERSION) >= 1;

/** Whether the website may offer calls. Not until an agent is set in cloudflare.config.ts. */
export function callSettings(): Response {
	return Response.json({ ready: isReady() });
}

export function checkSetup(): void {
	if (!isReady()) {
		throw new ApiError(404, "not_found", "Tara is not making calls yet.");
	}
}

/**
 * An Indian mobile number as +91 and ten digits. Other countries are refused, and most landlines:
 * some, such as those that start with 080, look the same as a mobile number.
 */
export function readPhone(value: unknown): string {
	const plain = typeof value === "string" ? value.replaceAll(/[\s()-]/g, "") : "";
	const [, digits] = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(plain) ?? [];
	if (!digits) {
		throw new ApiError(400, "bad_phone", "Give an Indian mobile number with ten digits.");
	}
	return `+91${digits}`;
}

const FIRST_HOUR = 10;
const LAST_HOUR = 19;

/** From 10:00 until just before 19:00 in India. */
export function isCallingTime(now: number): boolean {
	const hour = new Date(now + 5.5 * 3_600_000).getUTCHours();
	return hour >= FIRST_HOUR && hour < LAST_HOUR;
}

export function checkHours(now: number): void {
	if (env.CALL_URL.startsWith("http://127.0.0.1")) {
		return; // The pretend Sarvam rings nobody, so it can be tried at night.
	}
	if (!isCallingTime(now)) {
		throw new ApiError(403, "too_late", "Tara only calls between 10 AM and 7 PM, India time.");
	}
}

const MIN_CODE_CHARS = 8;

/** Only someone who knows the owner's code may ring a person. No code set means nobody may. */
export async function checkCode(value: unknown): Promise<void> {
	const secret: string = env.CALL_CODE ?? "";
	if (secret.length < MIN_CODE_CHARS) {
		throw new ApiError(503, "calls_off", "Calls are off until the owner sets a longer CALL_CODE.");
	}
	const given = typeof value === "string" ? value : "";
	const [a, b] = await Promise.all(
		// Digests have one length, so the comparison takes the same time for any guess.
		[secret, given].map((text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
	);
	if (!a || !b || !crypto.subtle.timingSafeEqual(a, b)) {
		throw new ApiError(403, "bad_code", "That is not the calling code.");
	}
}

const TOKEN_MS = 2 * 3_600_000;

/** Lets the website ask about this one call. It holds Sarvam's id for the call, not the number. */
export async function sealToken(attempt: string): Promise<string> {
	const id = btoa(encodeURIComponent(attempt));
	return `${id}.${await signParts(env.SARVAM_API_KEY, "call", [id], TOKEN_MS)}`;
}

export async function openToken(value: unknown): Promise<{ attempt: string; placedAt: number }> {
	const [, id, signature] = /^([^.]+)\.(.+)$/.exec(typeof value === "string" ? value : "") ?? [];
	const expires =
		id && signature ? await verifyParts(env.SARVAM_API_KEY, "call", [id], signature) : null;
	if (!id || expires === null) {
		throw new ApiError(403, "bad_call", "Tara no longer has the answer to that call.");
	}
	return { attempt: decodeURIComponent(atob(id)), placedAt: expires - TOKEN_MS };
}

/** One request to the voice agents API. Errors are logged without the address or the body. */
async function agents(step: string, path: string, body?: object): Promise<unknown> {
	let response: Response;
	try {
		response = await fetch(env.CALL_URL + path, {
			method: body ? "POST" : "GET",
			headers: {
				"x-api-key": env.SARVAM_AGENT_KEY,
				...(body && { "content-type": "application/json" }),
			},
			...(body && { body: JSON.stringify(body) }),
			signal: AbortSignal.timeout(15_000),
		});
	} catch {
		throw new ApiError(504, "sarvam_timeout", "Sarvam took too long to answer.");
	}
	if (!response.ok) {
		console.error(JSON.stringify({ event: "sarvam_error", path: step, status: response.status }));
		await response.body?.cancel();
		throw new ApiError(502, "sarvam_error", "Sarvam could not complete the request.");
	}
	return response.json();
}

/** Rings the number and returns Sarvam's id for the call. Never tried twice, or it may ring twice. */
export async function placeCall(phone: string, words: Words & { caller: string }): Promise<string> {
	const { opening, ask, caller } = words;
	const path = `/outbounds/v1/orgs/${env.AGENT_ORG}/workspaces/${env.AGENT_WORKSPACE}/outbounds`;
	let answer: unknown;
	try {
		answer = await agents("call", path, {
			app_config: {
				app_id: env.CALL_APP,
				app_version: Number(env.CALL_VERSION),
				connection_config: {
					connection_id: env.CALL_CONNECTION,
					agent_phone_number: env.CALL_PHONE,
				},
				agent_variables: { opening, ask, caller },
				// The approved sentence comes first, whatever greeting the agent has.
				app_overrides: {
					initial_bot_message: opening,
					initial_language_name: languageOf(opening, caller),
				},
			},
			user_config: { user_phone_number: phone },
		});
	} catch (error) {
		if (error instanceof ApiError && error.code === "sarvam_timeout") {
			const message = "The phone may be ringing already. Wait a few minutes before you try again.";
			throw new ApiError(504, "call_unsure", message);
		}
		throw new ApiError(502, "call_failed", "Tara could not place the call.");
	}
	const attempt = isRecord(answer) ? answer["attempt_id"] : undefined;
	if (typeof attempt !== "string" || !attempt) {
		throw new ApiError(502, "call_failed", "Tara could not place the call.");
	}
	return attempt;
}

const analytics = (): string =>
	`/analytics/v1/${env.AGENT_ORG}/${env.AGENT_WORKSPACE}/${env.CALL_APP}`;

/** Calls end within minutes, so one that is still open after this has gone wrong. */
const GIVE_UP_MS = 15 * 60_000;

export type CallStatus = "calling" | "done" | "missed" | "failed";

/** What Sarvam's record of the call means. The record also holds the full number: it stays here. */
export function readAttempt(item: unknown, waitedMs: number): CallStatus {
	const waiting = waitedMs > GIVE_UP_MS ? "failed" : "calling";
	if (!isRecord(item)) {
		return waiting; // Sarvam has not listed the call yet.
	}
	switch (item["connectivity_status"]) {
		case "no_answer":
		case "busy": {
			return "missed";
		}
		case "failed": {
			return "failed";
		}
		case "connected": {
			if (item["ended_by"] === "VOICEMAIL") {
				return "missed";
			}
			return item["end_datetime"] && item["interaction_id"] ? "done" : waiting;
		}
		default: {
			return waiting;
		}
	}
}

/** Finds one call in the agent's list, and the id of its conversation if there was one. */
export async function findCall(
	attempt: string,
	placedAt: number,
): Promise<{ status: CallStatus; interaction: string | null }> {
	const now = Date.now();
	const query = new URLSearchParams({
		start_datetime: new Date(placedAt - 5 * 60_000).toISOString(),
		end_datetime: new Date(now).toISOString(),
		filter_conditions: JSON.stringify([
			{ field: "attempt_id", operator: "equals", value: attempt },
		]),
	});
	const page = await agents("attempts", `${analytics()}/attempts?${query}`);
	const items: Array<unknown> = isRecord(page) && Array.isArray(page["items"]) ? page["items"] : [];
	const item = items.filter(isRecord).find((entry) => entry["attempt_id"] === attempt);
	const interaction = item?.["interaction_id"];
	return {
		status: readAttempt(item, now - placedAt),
		interaction: typeof interaction === "string" ? interaction : null,
	};
}

/** What was said, turn by turn. Null while Sarvam is still writing it down. */
export async function readTurns(
	interaction: string,
	placedAt: number,
): Promise<Array<Turn> | null> {
	const path = `${analytics()}/transcripts/${encodeURIComponent(interaction)}`;
	const transcript = await agents("transcript", path);
	const messages: Array<unknown> =
		isRecord(transcript) && Array.isArray(transcript["messages"]) ? transcript["messages"] : [];
	const turns = messages.filter(isRecord).flatMap(({ role, content }): Array<Turn> => {
		const known = role === "user" || role === "assistant";
		return known && typeof content === "string" && content.trim() ? [{ role, content }] : [];
	});
	return turns.length === 0 && Date.now() - placedAt < GIVE_UP_MS ? null : turns;
}
