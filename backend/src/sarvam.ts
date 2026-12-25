import { env } from "cloudflare:workers";
import { ApiError } from "./errors.ts";

const SCRIPT_MODEL = "sarvam-105b";
/** Token Factory model that writes the script when 105B is busy or down. */
const BACKUP_SCRIPT_MODEL = "gemma4";
export const VOICE_MODEL = "bulbul:v4-flash";
export const TARA_VOICE = "simran_enhi_companion";

const RETRYABLE = new Set([429, 500, 502, 503]);

async function send(
	key: string,
	path: string,
	body: BodyInit,
	timeoutMs: number,
	json: boolean,
): Promise<Response> {
	const headers: Record<string, string> = { "api-subscription-key": key };
	if (json) {
		headers["content-type"] = "application/json";
	}
	try {
		return await fetch(env.SARVAM_URL + path, {
			method: "POST",
			headers,
			body,
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch {
		throw new ApiError(504, "sarvam_timeout", "Sarvam took too long to answer.");
	}
}

async function post(
	key: string,
	path: string,
	body: BodyInit,
	timeoutMs: number,
	json: boolean,
): Promise<Response> {
	let response = await send(key, path, body, timeoutMs, json);
	if (RETRYABLE.has(response.status)) {
		await response.body?.cancel();
		await scheduler.wait(600);
		response = await send(key, path, body, timeoutMs, json);
	}
	if (response.ok) {
		return response;
	}

	// Sarvam's error text can quote the input, so only the code is logged.
	let code = "unknown";
	try {
		const parsed: { error?: { code?: string } } = await response.json();
		code = parsed.error?.code ?? code;
	} catch {
		// The body was not JSON; the status is enough.
	}
	console.error(JSON.stringify({ event: "sarvam_error", path, status: response.status, code }));
	if (response.status === 402) {
		throw new ApiError(503, "credits_exhausted", "Tara has run out of credits.");
	}
	if (response.status === 401 || response.status === 403) {
		throw new ApiError(500, "bad_api_key", "The Sarvam key is missing or wrong.");
	}
	if (response.status === 429) {
		throw new ApiError(503, "sarvam_busy", "Sarvam is busy. Try again in a moment.");
	}
	throw new ApiError(502, "sarvam_error", "Sarvam could not complete the request.");
}

function postJson(key: string, path: string, body: unknown, timeoutMs = 20_000): Promise<Response> {
	return post(key, path, JSON.stringify(body), timeoutMs, true);
}

export type Question =
	| { type: "noul"; instructions: string }
	| { type: "score"; instructions: string; criteria: Array<string> }
	| { type: "choice"; instructions: string; criteria: Record<string, string> };

export type Answer =
	| { type: "noul"; noul: number }
	| { type: "score"; score: number }
	| { type: "choice"; choice: string };

/** Sarvam Prism: calibrated answers instead of generated text. */
export async function decide(
	key: string,
	state: unknown,
	questions: Record<string, Question>,
): Promise<Record<string, Answer>> {
	const response = await postJson(key, "/v2/systemone", {
		model: "sarvam-prism",
		state,
		questions,
	});
	const data: { answers: Record<string, Answer> } = await response.json();
	return data.answers;
}

export interface Prompt {
	name: string;
	schema: object;
	system: string;
	user: string;
}

async function complete(key: string, model: string, prompt: Prompt): Promise<unknown> {
	const { name, schema, system, user } = prompt;
	const response = await postJson(
		key,
		"/v2/chat/completions",
		{
			model,
			messages: [
				{ role: "system", content: system },
				{ role: "user", content: user },
			],
			// 105B reasons unless this is null; gemma4 does not reason unless asked.
			...(model === SCRIPT_MODEL && { reasoning_effort: null }),
			temperature: 0.6,
			max_tokens: 2000,
			response_format: { type: "json_schema", json_schema: { name, schema, strict: true } },
		},
		15_000,
	);
	const data: { choices: Array<{ message: { content: string | null } }> } = await response.json();
	const content = data.choices[0]?.message.content;
	if (!content) {
		throw new ApiError(502, "empty_script", "Tara lost her script. Try again.");
	}
	try {
		return JSON.parse(content);
	} catch {
		throw new ApiError(502, "bad_script", "Tara lost her script. Try again.");
	}
}

/** Several 105B drafts at once. A Token Factory model writes one if none of them is usable. */
export async function writeDrafts<T>(
	key: string,
	prompt: Prompt,
	count: number,
	check: (value: unknown) => T,
): Promise<Array<T>> {
	const results = await Promise.allSettled(
		Array.from({ length: count }, async () => check(await complete(key, SCRIPT_MODEL, prompt))),
	);
	const drafts = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
	if (drafts.length > 0) {
		return drafts;
	}
	for (const result of results) {
		// Another model cannot fix an empty balance or a bad key.
		if (
			result.status === "rejected" &&
			result.reason instanceof ApiError &&
			(result.reason.code === "credits_exhausted" || result.reason.code === "bad_api_key")
		) {
			throw result.reason;
		}
	}
	console.warn(JSON.stringify({ event: "backup_writer", model: BACKUP_SCRIPT_MODEL }));
	return [check(await complete(key, BACKUP_SCRIPT_MODEL, prompt))];
}

/** Bulbul over HTTP streaming, so playback can start before the clip is finished. */
export async function speak(key: string, text: string, languageCode: string): Promise<Response> {
	return postJson(key, "/text-to-speech/stream", {
		text,
		language_code: languageCode,
		model: VOICE_MODEL,
		speaker: TARA_VOICE,
		speech_sample_rate: 24_000,
		output_audio_codec: "mp3",
		enable_preprocessing: true,
	});
}

/** Saaras: speech to text for voice requests. */
export async function transcribe(key: string, audio: File): Promise<string> {
	const form = new FormData();
	form.set("file", audio);
	form.set("model", "saaras:v4");
	form.set("mode", "transcribe");
	form.set("language_code", "unknown");
	const response = await post(key, "/speech-to-text", form, 20_000, false);
	const data: { transcript: string } = await response.json();
	return data.transcript.trim();
}

/** Dictate: a spoken note becomes clean text, with no fillers or false starts. */
export async function dictate(key: string, audio: File): Promise<string> {
	const form = new FormData();
	form.set("file", audio);
	form.set("mode", "codemix");
	const response = await post(key, "/v2/dictate", form, 20_000, false);
	const data: { text: string } = await response.json();
	return data.text.trim();
}

export async function detectLanguage(key: string, text: string): Promise<string | null> {
	const response = await postJson(key, "/text-lid", { input: text.slice(0, 1000) }, 5000);
	const data: { language_code: string | null } = await response.json();
	return data.language_code;
}

export async function translate(
	key: string,
	text: string,
	source: string,
	target: string,
): Promise<string> {
	const response = await postJson(key, "/translate", {
		input: text,
		source_language_code: source,
		target_language_code: target,
		model: "mayura:v1",
	});
	const data: { translated_text: string } = await response.json();
	return data.translated_text;
}

export async function romanise(key: string, text: string, source: string): Promise<string> {
	const response = await postJson(key, "/transliterate", {
		input: text,
		source_language_code: source,
		target_language_code: "en-IN",
	});
	const data: { transliterated_text: string } = await response.json();
	return data.transliterated_text;
}
