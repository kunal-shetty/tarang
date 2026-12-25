import { addMeanings, parseStories, rankStories, writeScript } from "./bulletin.ts";
import type { Spend } from "./budget.ts";
import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";
import { isLanguage, LANGUAGES } from "./languages.ts";
import { romanise, speak, translate } from "./sarvam.ts";
import { signLine, verifyLine } from "./signature.ts";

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
	const allowed = await ctx.exports.DailyBudget.getByName("global").spend(kind, amount);
	if (!allowed) {
		throw new ApiError(503, "daily_limit", "Tara has finished for today. Tune in again tomorrow.");
	}
}

/** Ranks the stories, writes the script and signs each line. */
async function bulletin(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const body = await readJson(request);
	const { language } = body;
	if (!isLanguage(language)) {
		throw new ApiError(400, "bad_language", "Unknown language.");
	}
	const stories = parseStories(body["stories"]);
	await charge(ctx, "bulletins", 1);

	const start = Date.now();
	const [ranked, meanings] = await Promise.all([
		rankStories(env.SARVAM_API_KEY, stories),
		addMeanings(env.SARVAM_API_KEY, stories),
	]);
	const rankedAt = Date.now();
	const script = await writeScript(env.SARVAM_API_KEY, ranked, meanings, language);
	const lines = await Promise.all(
		script.map(async (line) => ({
			kind: line.kind,
			sourceIds: line.sourceIds,
			...(await signLine(env.SARVAM_API_KEY, line.text, language)),
		})),
	);
	const timing = { rankMs: rankedAt - start, writeMs: Date.now() - rankedAt };
	// Counts and timings only: message text is never logged.
	console.log(JSON.stringify({ event: "bulletin", language, stories: stories.length, ...timing }));
	return Response.json({ id: crypto.randomUUID(), language, lines, timing });
}

/** Streams one signed line as MP3. */
async function speech(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
	const line = await verifyLine(env.SARVAM_API_KEY, await readJson(request));
	await charge(ctx, "characters", line.text.length);
	const audio = await speak(env.SARVAM_API_KEY, line.text, LANGUAGES[line.language].code);
	return new Response(audio.body, {
		headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
	});
}

/** English meaning and Roman spelling of one signed line, only when the listener asks. */
async function caption(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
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

const ROUTES: Record<
	string,
	(request: Request, env: Env, ctx: ExecutionContext) => Promise<Response>
> = { "/bulletin": bulletin, "/speech": speech, "/caption": caption };

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const { pathname } = new URL(request.url);
		if (pathname === "/health") {
			return Response.json({ ok: true });
		}
		const route = Object.hasOwn(ROUTES, pathname) ? ROUTES[pathname] : undefined;
		try {
			if (!route) {
				throw new ApiError(404, "not_found", "Nothing on this frequency.");
			}
			if (request.method !== "POST") {
				throw new ApiError(405, "use_post", "Use POST.");
			}
			const key = request.headers.get("cf-connecting-ip") ?? "local";
			const { success } = await env.REQUEST_LIMIT.limit({ key });
			if (!success) {
				throw new ApiError(429, "slow_down", "Too many requests. Wait a minute.");
			}
			return await route(request, env, ctx);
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
