import { env } from "cloudflare:workers";
import { ApiError } from "./errors.ts";

const SCRIPT_MODEL = "sarvam-105b";
/** Token Factory model that writes a draft of every script, beside 105B's. */
const GUEST_MODEL = "gemma4";
export const VOICE_MODEL = "bulbul:v4-flash";
export const TARA_VOICE = "simran_enhi_companion";

const RETRYABLE = new Set([429, 500, 502, 503]);

async function send(
	key: string,
	path: string,
	body: BodyInit,
	timeoutMs: number,
	json: boolean,
	extra: Record<string, string> = {},
): Promise<Response> {
	const headers: Record<string, string> = { "api-subscription-key": key, ...extra };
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
	extra: Record<string, string> = {},
): Promise<Response> {
	let response = await send(key, path, body, timeoutMs, json, extra);
	if (RETRYABLE.has(response.status)) {
		await response.body?.cancel();
		await scheduler.wait(600);
		response = await send(key, path, body, timeoutMs, json, extra);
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

/** One answer from 105B, or from the Token Factory model if 105B cannot give one. */
export async function write(key: string, prompt: Prompt): Promise<unknown> {
	try {
		return await complete(key, SCRIPT_MODEL, prompt);
	} catch (error) {
		if (error instanceof ApiError && ["credits_exhausted", "bad_api_key"].includes(error.code)) {
			throw error;
		}
		return complete(key, GUEST_MODEL, prompt);
	}
}

/** 105B writes this many drafts, and the Token Factory model writes one more. */
const OWN_DRAFTS = 2;
/** How long a finished 105B draft waits for the other writer. */
const GUEST_GRACE_MS = 2500;
const GUEST_LIMIT_MS = 32_000;

/** Drafts from two different models at once, so one model's blind spot cannot sink the bulletin. */
export async function writeDrafts<T>(
	key: string,
	prompt: Prompt,
	check: (value: unknown) => T,
): Promise<Array<T>> {
	const write = async (model: string): Promise<T> => check(await complete(key, model, prompt));
	const guest = write(GUEST_MODEL).then(
		(draft) => [draft],
		() => [],
	);
	const own = await Promise.allSettled(
		Array.from({ length: OWN_DRAFTS }, () => write(SCRIPT_MODEL)),
	);
	const drafts = own.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
	const failures = own.flatMap((result) =>
		result.status === "rejected" && result.reason instanceof ApiError ? [result.reason] : [],
	);
	// Another model cannot fix an empty balance or a bad key.
	const fatal = failures.find(({ code }) => code === "credits_exhausted" || code === "bad_api_key");
	if (fatal && drafts.length === 0) {
		throw fatal;
	}
	const patience = drafts.length > 0 ? GUEST_GRACE_MS : GUEST_LIMIT_MS;
	const extra = await Promise.race([guest, scheduler.wait(patience).then(() => [])]);
	console.log(JSON.stringify({ event: "drafts", own: drafts.length, guest: extra.length }));
	const all = [...drafts, ...extra];
	if (all.length === 0) {
		throw failures[0] ?? new ApiError(502, "bad_script", "Tara lost her script. Try again.");
	}
	return all;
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

/** Instant voice cloning: one line in the voice of the recording sent with it. */
export async function speakAs(
	key: string,
	voice: File,
	text: string,
	languageCode: string,
): Promise<Response> {
	const form = new FormData();
	form.set("ref_audio", voice);
	form.set("text", text);
	form.set("language_code", languageCode);
	form.set("output_audio_codec", "mp3");
	form.set("speech_sample_rate", "24000");
	return post(key, "/voices/clone/stream", form, 30_000, false);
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

async function getJson<T>(key: string, path: string): Promise<T> {
	let response: Response;
	try {
		response = await fetch(env.SARVAM_URL + path, {
			headers: { "api-subscription-key": key },
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		throw new ApiError(504, "sarvam_timeout", "Sarvam took too long to answer.");
	}
	if (!response.ok) {
		console.error(JSON.stringify({ event: "sarvam_error", path: "job", status: response.status }));
		await response.body?.cancel();
		throw new ApiError(502, "sarvam_error", "Sarvam could not complete the request.");
	}
	return response.json();
}

interface ParsedDocument {
	documents: Array<{
		pages?: Array<{ blocks?: Array<{ text?: string; reading_order?: number }> }>;
	}>;
}

const POLL_MS = 1500;
/** Keeps one photo well under the 50 outgoing requests a Worker may make. */
const MAX_POLLS = 26;

/** Document AI: the words in a photo, in reading order. Empty if there are none. */
export async function readDocument(key: string, photo: File): Promise<string> {
	const form = new FormData();
	form.set("file", photo);
	form.set("output_format", "md");
	form.set("content_type", "mixed");
	form.set("auto_orient", "true");
	// A retry with the same key does not start, or charge for, a second job.
	const extra = { "idempotency-key": crypto.randomUUID() };
	const started = await post(key, "/doc-ai/v1/job/parse", form, 20_000, false, extra);
	const { job_id: id }: { job_id: string } = await started.json();
	const job = `/doc-ai/v1/job/${encodeURIComponent(id)}`;
	for (let poll = 0; poll < MAX_POLLS; poll++) {
		const { status } = await getJson<{ status: string }>(key, `${job}/status`);
		if (status === "completed" || status === "partially_completed") {
			const { documents } = await getJson<ParsedDocument>(key, `${job}/results`);
			return documents
				.flatMap((document) => document.pages ?? [])
				.flatMap((page) =>
					(page.blocks ?? []).toSorted((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0)),
				)
				.map((block) => (block.text ?? "").replaceAll(/<[^>]*>/g, " ")) // Tables arrive as HTML.
				.join("\n")
				.replaceAll(/[ \t]+/g, " ")
				.trim();
		}
		if (status === "failed" || status === "rejected") {
			throw new ApiError(422, "unreadable", "Tara could not read that photo.");
		}
		await scheduler.wait(POLL_MS);
	}
	throw new ApiError(504, "sarvam_timeout", "Reading that photo took too long. Try again.");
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
