import { env } from "cloudflare:workers";
import { getReady, readForms } from "./act.ts";
import {
	addMeanings,
	checkLine,
	MAX_TEXT_CHARS,
	MIN_FAITHFUL,
	parseStories,
	rankStories,
	writeScript,
} from "./bulletin.ts";
import type { Spend } from "./budget.ts";
import { draftWords, readCaller, sumUp } from "./call.ts";
import { connect } from "./connector.ts";
import {
	callSettings,
	checkCode,
	checkHours,
	checkSetup,
	findCall,
	openToken,
	placeCall,
	readPhone,
	readTurns,
	sealToken,
} from "./dial.ts";
import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";
import { isLanguage, LANGUAGES } from "./languages.ts";
import { readPhoto } from "./photo.ts";
import {
	dictate,
	readDocument,
	romanise,
	speak,
	speakAs,
	transcribe,
	translate,
} from "./sarvam.ts";
import { signLine, signParts, verifyLine, verifyParts } from "./signature.ts";
import { openTalk, talkSettings } from "./talk.ts";
import { makeTodo } from "./todo.ts";
import { readRecording, readVoiceLine, understandRequest } from "./voice.ts";

export { DailyBudget } from "./budget.ts";

const MAX_JSON_BYTES = 64 * 1024;

async function readJson(request: Request): Promise<Record<string, unknown>> {
	const bytes = Number(request.headers.get("content-length") ?? Number.NaN);
	if (!Number.isFinite(bytes)) {
		throw new ApiError(411, "length_required", "Missing length.");
	}
	if (bytes > MAX_JSON_BYTES) {
		throw new ApiError(413, "too_large", "Too many stories at once.");
	}
	try {
		const body: unknown = await request.json();
		if (isRecord(body)) {
			return body;
		}
	} catch {
		// Falls through to the error below.
	}
	throw new ApiError(400, "bad_json", "The request was not valid JSON.");
}

async function charge(ctx: ExecutionContext, kind: Spend, amount: number): Promise<void> {
	if (env.SARVAM_URL.startsWith("http://127.0.0.1")) {
		return; // The pretend Sarvam costs nothing.
	}
	const allowed = await ctx.exports.DailyBudget.getByName("global").spend(kind, amount);
	if (!allowed) {
		throw new ApiError(503, "daily_limit", "Tara has finished for today. Tune in again tomorrow.");
	}
}

/** Ranks the stories, writes the script and signs each line. */
async function bulletin(request: Request, ctx: ExecutionContext): Promise<Response> {
	const body = await readJson(request);
	const { language } = body;
	if (!isLanguage(language)) {
		throw new ApiError(400, "bad_language", "Unknown language.");
	}
	const stories = parseStories(body["stories"]);
	// A brief sums up one shared item, without the greeting and goodbye of a full bulletin.
	const brief = body["brief"] === true;
	if (brief && stories.length !== 1) {
		throw new ApiError(400, "bad_stories", "A brief covers exactly one story.");
	}
	const wish = typeof body["request"] === "string" ? body["request"].trim().slice(0, 300) : "";
	await charge(ctx, "bulletins", 1);

	const start = Date.now();
	const [ranked, meanings] = await Promise.all([
		rankStories(env.SARVAM_API_KEY, stories, wish),
		addMeanings(env.SARVAM_API_KEY, stories),
	]);
	const rankedAt = Date.now();
	const script = await writeScript(env.SARVAM_API_KEY, ranked, meanings, language, brief);
	const lines = await Promise.all(
		script.map(async (line) => ({
			kind: line.kind,
			sourceIds: line.sourceIds,
			faithful: line.faithful,
			...(await signLine(env.SARVAM_API_KEY, line.text, language)),
		})),
	);
	const timing = { rankMs: rankedAt - start, writeMs: Date.now() - rankedAt };
	// Counts and timings only: message text is never logged.
	console.log(JSON.stringify({ event: "bulletin", language, stories: stories.length, ...timing }));
	const order = ranked.map((story) => story.id);
	return Response.json({ id: crypto.randomUUID(), language, order, lines, timing });
}

const MAX_CLAIM_CHARS = 400;

/** "Try to fool Tara": Prism compares a line the visitor wrote with the message behind it. */
async function check(request: Request, ctx: ExecutionContext): Promise<Response> {
	const body = await readJson(request);
	const text = typeof body["text"] === "string" ? body["text"].trim() : "";
	const [story] = parseStories([body["story"]]);
	if (!story || !text || text.length > MAX_CLAIM_CHARS) {
		throw new ApiError(400, "bad_line", "Write a line of up to 400 letters for Tara to check.");
	}
	await charge(ctx, "checks", 1);
	const faithful = await checkLine(env.SARVAM_API_KEY, text, story);
	return Response.json({ faithful, passed: faithful >= MIN_FAITHFUL });
}

/** "Do it for me": a reply and a calendar entry for one message, ready for the listener to send. */
async function act(request: Request, ctx: ExecutionContext): Promise<Response> {
	const body = await readJson(request);
	const [story] = parseStories([body["story"]]);
	if (!story) {
		throw new ApiError(400, "bad_stories", "Tara needs a message.");
	}
	await charge(ctx, "actions", 1);
	return Response.json(await getReady(env.SARVAM_API_KEY, story, readForms(body["forms"])));
}

/** "Call for me", first step: the words Tara would say on the phone, for the user to approve. */
async function callDraft(request: Request, ctx: ExecutionContext): Promise<Response> {
	checkSetup();
	const body = await readJson(request);
	const [story] = parseStories([body["story"]]);
	if (!story) {
		throw new ApiError(400, "bad_stories", "Tara needs a message.");
	}
	const caller = readCaller(body["caller"]);
	await charge(ctx, "actions", 1);
	const { opening, ask } = await draftWords(env.SARVAM_API_KEY, story, caller);
	const signature = await signParts(env.SARVAM_API_KEY, "words", [opening, ask, caller]);
	return Response.json({ opening, ask, signature });
}

/** Second step: rings the number, with the approved words only. The number is passed on, never kept. */
async function callPlace(request: Request, ctx: ExecutionContext): Promise<Response> {
	checkSetup();
	const { phone, caller, opening, ask, signature, code, agreed } = await readJson(request);
	if (
		typeof caller !== "string" ||
		typeof opening !== "string" ||
		typeof ask !== "string" ||
		typeof signature !== "string" ||
		(await verifyParts(env.SARVAM_API_KEY, "words", [opening, ask, caller], signature)) === null
	) {
		throw new ApiError(403, "bad_signature", "These words have expired. Ask Tara for new ones.");
	}
	if (agreed !== true) {
		throw new ApiError(400, "not_agreed", "Only call someone who has agreed to be called.");
	}
	const number = readPhone(phone);
	checkHours(Date.now());
	await checkCode(code);
	await charge(ctx, "calls", 1);
	const attempt = await placeCall(number, { opening, ask, caller });
	console.log(JSON.stringify({ event: "call_placed" }));
	return Response.json({ call: await sealToken(attempt) });
}

/** Last step: how the call went and what the other person said. The website asks until it is over. */
async function callResult(request: Request, ctx: ExecutionContext): Promise<Response> {
	checkSetup();
	const { call } = await readJson(request);
	const { attempt, placedAt } = await openToken(call);
	const { status, interaction } = await findCall(attempt, placedAt);
	const nothing = { answer: null, quote: null };
	if (status !== "done" || !interaction) {
		return Response.json({ status, ...nothing });
	}
	const turns = await readTurns(interaction, placedAt);
	if (!turns) {
		return Response.json({ status: "calling", ...nothing });
	}
	if (!turns.some(({ role }) => role === "user")) {
		return Response.json({ status, ...nothing });
	}
	await charge(ctx, "actions", 1);
	return Response.json({ status, ...(await sumUp(env.SARVAM_API_KEY, turns)) });
}

/** "Make my to-do list": a Managed Agent finds what the stories ask the listener to do. */
async function todo(request: Request, ctx: ExecutionContext): Promise<Response> {
	const body = await readJson(request);
	const { language } = body;
	if (!isLanguage(language)) {
		throw new ApiError(400, "bad_language", "Unknown language.");
	}
	const stories = parseStories(body["stories"]);
	if (!env.TODO_AGENT) {
		throw new ApiError(404, "not_found", "Tara is not making lists yet.");
	}
	await charge(ctx, "todos", 1);
	const tasks = await makeTodo(env.SARVAM_API_KEY, stories, language, (work) => {
		ctx.waitUntil(work);
	});
	return Response.json({ tasks });
}

/** Tarang's connector for Sarvam Cowork. */
async function mcp(request: Request, ctx: ExecutionContext): Promise<Response> {
	return connect(request, {
		charge: (kind, amount) => charge(ctx, kind, amount),
		afterwards: (work) => {
			ctx.waitUntil(work);
		},
	});
}

/** Streams one signed line as MP3. */
async function speech(request: Request, ctx: ExecutionContext): Promise<Response> {
	const line = await verifyLine(env.SARVAM_API_KEY, await readJson(request));
	await charge(ctx, "characters", line.text.length);
	const audio = await speak(env.SARVAM_API_KEY, line.text, LANGUAGES[line.language].code);
	return new Response(audio.body, {
		headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
	});
}

/** Streams one signed line in the listener's own voice. The recording is passed on, never kept. */
async function ownVoice(request: Request, ctx: ExecutionContext): Promise<Response> {
	const { line: unchecked, voice } = await readVoiceLine(request);
	const line = await verifyLine(env.SARVAM_API_KEY, unchecked);
	await charge(ctx, "clonedCharacters", line.text.length);
	const { code } = LANGUAGES[line.language];
	const audio = await speakAs(env.SARVAM_API_KEY, voice, line.text, code);
	return new Response(audio.body, {
		headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
	});
}

/** "Talk to Tara": opens one live conversation with her voice agent. */
async function talk(_request: Request, ctx: ExecutionContext): Promise<Response> {
	if (!env.AGENT_APP) {
		throw new ApiError(404, "not_found", "Tara is not taking calls yet.");
	}
	await charge(ctx, "talks", 1);
	return openTalk();
}

/** English meaning and Roman spelling of one signed line, only when the listener asks. */
async function caption(request: Request, ctx: ExecutionContext): Promise<Response> {
	const line = await verifyLine(env.SARVAM_API_KEY, await readJson(request));
	if (line.language === "english") {
		return Response.json({ english: line.text, roman: line.text });
	}
	await charge(ctx, "requests", 1);
	const { code } = LANGUAGES[line.language];
	const [english, roman] = await Promise.all([
		translate(env.SARVAM_API_KEY, line.text, code, "en-IN"),
		romanise(env.SARVAM_API_KEY, line.text, code),
	]);
	return Response.json({ english, roman });
}

/**
 * "Ask Tara": Saaras hears a spoken request and Prism works out what it means. With ?reminders=1,
 * the listener may also say a reminder, which Dictate then tidies.
 */
async function ask(request: Request, ctx: ExecutionContext): Promise<Response> {
	const recording = await readRecording(request);
	await charge(ctx, "recordings", 1);
	const heard = await transcribe(env.SARVAM_API_KEY, recording);
	if (!heard) {
		throw new ApiError(422, "not_understood", "Tara did not catch that. Try asking again.");
	}
	const reminders = new URL(request.url).searchParams.has("reminders");
	const { language, isReminder } = await understandRequest(env.SARVAM_API_KEY, heard, reminders);
	if (isReminder) {
		await charge(ctx, "recordings", 1);
		return Response.json({ reminder: (await dictate(env.SARVAM_API_KEY, recording)) || heard });
	}
	return Response.json({ heard, language });
}

/** "Tell Tara": Dictate turns a spoken reminder into a story for the next bulletin. */
async function tell(request: Request, ctx: ExecutionContext): Promise<Response> {
	const recording = await readRecording(request);
	await charge(ctx, "recordings", 1);
	const text = await dictate(env.SARVAM_API_KEY, recording);
	if (!text) {
		throw new ApiError(422, "not_understood", "Tara did not catch that. Try again.");
	}
	return Response.json({ text });
}

/** "Show Tara": Document AI finds the words in a photo of a notice. */
async function read(request: Request, ctx: ExecutionContext): Promise<Response> {
	const photo = await readPhoto(request);
	await charge(ctx, "photos", 1);
	const start = Date.now();
	const text = await readDocument(env.SARVAM_API_KEY, photo);
	console.log(JSON.stringify({ event: "photo", readMs: Date.now() - start }));
	if (!text) {
		throw new ApiError(422, "unreadable", "Tara could not find any words in that photo.");
	}
	return Response.json({ text: text.slice(0, MAX_TEXT_CHARS) });
}

const ROUTES: Record<string, (request: Request, ctx: ExecutionContext) => Promise<Response>> = {
	"/bulletin": bulletin,
	"/speech": speech,
	"/voice": ownVoice,
	"/caption": caption,
	"/ask": ask,
	"/tell": tell,
	"/read": read,
	"/todo": todo,
	"/act": act,
	"/check": check,
	"/call/draft": callDraft,
	"/call/place": callPlace,
	"/call/result": callResult,
	"/mcp": mcp,
};

/** The path the voice agent SDK asks for. */
const TALK_PATH = /^\/talk\/orgs\/[^/]+\/workspaces\/[^/]+\/apps\/[^/]+\/url$/;

export default {
	async fetch(request, _env, ctx): Promise<Response> {
		const { pathname } = new URL(request.url);
		if (pathname === "/health") {
			return Response.json({ ok: true });
		}
		if (pathname === "/talk") {
			return talkSettings();
		}
		if (pathname === "/call") {
			return callSettings();
		}
		const isTalk = TALK_PATH.test(pathname);
		const posted = Object.hasOwn(ROUTES, pathname) ? ROUTES[pathname] : undefined;
		const route = isTalk ? talk : posted;
		try {
			if (!route) {
				throw new ApiError(404, "not_found", "Nothing on this frequency.");
			}
			if (!isTalk && request.method !== "POST") {
				throw new ApiError(405, "use_post", "Use POST.");
			}
			const key = request.headers.get("cf-connecting-ip") ?? "local";
			const { success } = await env.REQUEST_LIMIT.limit({ key });
			if (!success) {
				throw new ApiError(429, "slow_down", "Too many requests. Wait a minute.");
			}
			return await route(request, ctx);
		} catch (error) {
			if (error instanceof ApiError) {
				return Response.json(
					{ error: { code: error.code, message: error.message } },
					{ status: error.status },
				);
			}
			console.error(
				JSON.stringify({
					event: "unhandled",
					path: pathname,
					name: error instanceof Error ? error.name : "unknown",
				}),
			);
			return Response.json(
				{ error: { code: "internal", message: "Signal lost. Try again." } },
				{ status: 500 },
			);
		}
	},
} satisfies ExportedHandler<Env>;
