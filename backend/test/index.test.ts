import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { DAILY_LIMITS } from "../src/budget.ts";
import {
	checkScript,
	mostlyIndian,
	parseStories,
	pickDraft,
	planScript,
	rankStories,
} from "../src/bulletin.ts";
import type { ScriptLine } from "../src/bulletin.ts";
import { connect, readMessages } from "../src/connector.ts";
import { usesOwnScript } from "../src/languages.ts";
import { writeDrafts } from "../src/sarvam.ts";
import { signLine, verifyLine } from "../src/signature.ts";
import { checkTasks, makeTodo } from "../src/todo.ts";

const post = (path: string, body: unknown): Promise<Response> => {
	const text = JSON.stringify(body);
	return exports.default.fetch(`https://example.com${path}`, {
		method: "POST",
		body: text,
		headers: { "content-length": String(new TextEncoder().encode(text).length) },
	});
};

describe("stories", () => {
	it("accepts the bundled sample", () => {
		expect(parseStories(sample)).toHaveLength(sample.length);
	});
	it("rejects empty, oversized and duplicate lists", () => {
		const [first] = sample;
		expect(() => parseStories([])).toThrow();
		expect(() => parseStories([first, first])).toThrow();
		expect(() =>
			parseStories(Array.from({ length: 31 }, (_, i) => ({ ...first, id: `x${i}` }))),
		).toThrow();
	});
});

describe("script check", () => {
	const stories = parseStories(sample);
	const slots = planScript(stories.slice(0, 3), stories.slice(3));
	const full = Object.fromEntries(slots.map((slot) => [slot.key, "x"]));
	it("ties every headline to one story and the roundup to the rest", () => {
		const lines = checkScript(full, slots);
		expect(lines.map((item) => item.kind)).toEqual([
			"opening",
			"headline",
			"headline",
			"headline",
			"roundup",
			"signoff",
		]);
		expect(lines.flatMap((item) => item.sourceIds)).toEqual(stories.map((story) => story.id));
	});
	it("leaves out the roundup when there is nothing to round up", () => {
		expect(planScript(stories.slice(0, 1), []).map((slot) => slot.key)).toEqual([
			"opening",
			"headline_1",
			"signoff",
		]);
	});
	it("rejects missing, empty and overlong lines", () => {
		expect(() => checkScript({ ...full, headline_2: undefined }, slots)).toThrow();
		expect(() => checkScript({ ...full, opening: "  " }, slots)).toThrow();
		expect(() => checkScript({ ...full, signoff: "x".repeat(601) }, slots)).toThrow();
		expect(() => checkScript({ lines: [] }, slots)).toThrow();
	});
});

const draft = (name: string): Array<ScriptLine> => [
	{ kind: "opening", text: name, sourceIds: [] },
	{ kind: "headline", text: name, sourceIds: ["s1"] },
	{ kind: "roundup", text: name, sourceIds: ["s2"] },
];

describe("choosing a draft", () => {
	it("prefers the draft with the strongest weakest line", () => {
		const chosen = pickDraft(
			[draft("a"), draft("b")],
			[
				[1, 0.99, 0.4],
				[1, 0.8, 0.8],
			],
		);
		expect(chosen.map((item) => item.text)).toEqual(["b", "b", "b"]);
	});
	it("drops a line that Prism says is wrong", () => {
		const chosen = pickDraft([draft("a")], [[1, 0.05, 0.9]]);
		expect(chosen.map((item) => item.kind)).toEqual(["opening", "roundup"]);
	});
	it("refuses a script with no true news in it", () => {
		expect(() => pickDraft([draft("a")], [[1, 0.1, 0.1]])).toThrow();
	});
});

describe("alphabet check", () => {
	it("accepts the right script with a few Latin names", () => {
		expect(usesOwnScript("Rahul ಅವರು ಸಂಜೆ ಆರು ಗಂಟೆಗೆ ಮ್ಯಾಚ್ ಇದೆ ಎಂದು ಹೇಳಿದ್ದಾರೆ", "kannada")).toBe(true);
		expect(usesOwnScript("Rahul पूछ रहे हैं कि match कब है", "hinglish")).toBe(true);
	});
	it("rejects a message quoted in its original language", () => {
		expect(usesOwnScript("Aai ಅವರು: घरी येताना दूध आणि कोथिंबीर घेऊन ये", "kannada")).toBe(false);
		expect(usesOwnScript("Namaskara, naanu ತಾರಾ. neevu ಕೇಳುತ್ತಿದ್ದೀರಿ", "kannada")).toBe(false);
	});
});

describe("translation", () => {
	it("is only for messages mostly in an Indian script", () => {
		expect(mostlyIndian("घरी येताना दूध घेऊन ये. OK?")).toBe(true);
		expect(mostlyIndian("Meeting on Sunday at the clubhouse. लिफ्ट बंद रहेगी।")).toBe(false);
		expect(mostlyIndian("👍")).toBe(false);
	});
});

describe("Hinglish", () => {
	it("needs some Hindi", () => {
		expect(usesOwnScript("this is what you shared", "hinglish")).toBe(false);
		const names =
			"Sunrise Heights Society की annual general meeting Sunday को Clubhouse, Ground Floor में है।";
		expect(usesOwnScript(names, "hinglish")).toBe(true);
		expect(usesOwnScript("Review अब 4:30 बजे है, meeting link वही है।", "hinglish")).toBe(true);
	});
});

describe("signatures", () => {
	it("accepts its own line and rejects a changed one", async () => {
		const signed = await signLine("secret", "नमस्ते", "hindi");
		await expect(verifyLine("secret", signed)).resolves.toEqual(signed);
		await expect(verifyLine("secret", { ...signed, text: "free speech" })).rejects.toThrow();
		await expect(verifyLine("other", signed)).rejects.toThrow();
		await expect(verifyLine("secret", { ...signed, expires: 1 })).rejects.toThrow();
	});
});

describe("routes", () => {
	it("refuses unsigned speech, unknown languages and unknown paths", async () => {
		expect((await post("/speech", { text: "hi", language: "hindi" })).status).toBe(403);
		expect((await post("/bulletin", { language: "klingon", stories: sample })).status).toBe(400);
		expect((await post("/nope", {})).status).toBe(404);
		expect((await exports.default.fetch("https://example.com/bulletin")).status).toBe(405);
	});
	it("has the bindings it needs", () => {
		expect(env.REQUEST_LIMIT).toBeDefined();
	});
	it("stops spending at the daily cap", async () => {
		const budget = exports.DailyBudget.getByName("test");
		expect(await budget.spend("bulletins", DAILY_LIMITS.bulletins)).toBe(true);
		expect(await budget.spend("bulletins", 1)).toBe(false);
	});
});

const sendAudio = (path: string, type = "audio/webm;codecs=opus", size = 2000): Promise<Response> =>
	exports.default.fetch(`https://example.com${path}`, {
		method: "POST",
		body: new Uint8Array(size),
		headers: { "content-type": type, "content-length": String(size) },
	});

/** Answers Sarvam's endpoints from a table, and records what was sent. */
const fakeSarvam = (replies: Record<string, object>): Array<{ path: string; model: string }> => {
	const calls: Array<{ path: string; model: string }> = [];
	vi.stubGlobal("fetch", (url: string, init: { body?: string | FormData }) => {
		const path = new URL(url).pathname;
		const model = typeof init.body === "object" ? String(init.body.get("model")) : "";
		calls.push({ path, model });
		return Promise.resolve(Response.json(replies[path]));
	});
	return calls;
};

const prompt = { name: "x", schema: {}, system: "", user: "" };
const answer = (refused: string): void => {
	vi.stubGlobal("fetch", (_url: string, init: { body: string }) => {
		const { model }: { model: string } = JSON.parse(init.body);
		return Promise.resolve(
			model === refused
				? Response.json({}, { status: 400 })
				: Response.json({ choices: [{ message: { content: JSON.stringify(model) } }] }),
		);
	});
};

describe("writers", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("has 105B and a Token Factory model both write every script", async () => {
		answer("none");
		expect(await writeDrafts("key", prompt, String)).toEqual([
			"sarvam-105b",
			"sarvam-105b",
			"gemma4",
		]);
	});
	it("goes on air when either of them fails", async () => {
		answer("gemma4");
		expect(await writeDrafts("key", prompt, String)).toEqual(["sarvam-105b", "sarvam-105b"]);
		answer("sarvam-105b");
		expect(await writeDrafts("key", prompt, String)).toEqual(["gemma4"]);
	});
});

const sendVoice = async (line: unknown, header = "RIFF"): Promise<Response> => {
	const form = new FormData();
	form.set("line", JSON.stringify(line));
	form.set("voice", new File([header, new Uint8Array(2000)], "voice.wav"));
	const packed = new Response(form);
	const type = packed.headers.get("content-type") ?? "";
	const body = await packed.arrayBuffer();
	return exports.default.fetch("https://example.com/voice", {
		method: "POST",
		body,
		headers: { "content-type": type, "content-length": String(body.byteLength) },
	});
};

describe("own voice", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	it("reads only lines this server wrote, and only from a WAV", async () => {
		const calls = fakeSarvam({ "/voices/clone/stream": {} });
		const line = await signLine(env.SARVAM_API_KEY, "नमस्ते", "hindi");
		expect((await sendVoice(line)).status).toBe(200);
		expect((await sendVoice({ ...line, text: "anything I like" })).status).toBe(403);
		expect((await sendVoice(line, "OggS")).status).toBe(400);
		expect(calls.map(({ path }) => path)).toEqual(["/voices/clone/stream"]);
	});
});

describe("live talk", () => {
	it("is off until there is an agent, and only opens through the SDK's path", async () => {
		const settings = await exports.default.fetch("https://example.com/talk");
		const { ready } = await settings.json<{ ready: boolean }>();
		expect(ready).toBe(env.AGENT_APP !== "");
		const path = "https://example.com/talk/orgs/a/workspaces/b/apps/c";
		expect((await exports.default.fetch(`${path}/other`)).status).toBe(404);
		if (!ready) {
			expect((await exports.default.fetch(`${path}/url`)).status).toBe(404);
		}
	});
});

describe("to-do list", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	const stories = parseStories(sample);
	const session = "/v1/conversations/c1";
	const replies = (status: string): Record<string, object> => ({
		"/translate": { translated_text: "Bring milk and coriander." },
		"/v1/conversations": { id: "c1" },
		"/v1/responses": { responseId: "r1" },
		[`${session}/responses/r1/status`]: { status },
		[`${session}/responses/r1`]: {
			structuredOutput: {
				tasks: [
					{ story_id: "s1", task: "Tell Rahul about the ball", when: "6 PM" },
					{ story_id: "s7", task: "Buy shoes", when: null },
				],
			},
		},
		[session]: {},
		"/v2/systemone": {
			answers: { t0: { type: "noul", noul: 0.9 }, t1: { type: "noul", noul: 0.1 } },
		},
	});

	it("keeps only tasks that come from a real story", () => {
		const tasks = [
			{ story_id: "s1", task: " Reply to Rahul ", when: " " },
			{ story_id: "made-up", task: "Send money", when: null },
			{ story_id: "s2", task: "", when: null },
			{ story_id: "s3", task: "x".repeat(201), when: null },
			"nonsense",
		];
		expect(checkTasks({ tasks }, stories)).toEqual([
			{ storyId: "s1", text: "Reply to Rahul", when: null },
		]);
		expect(() => checkTasks("no list", stories)).toThrow();
	});
	it("drops tasks Prism doubts and deletes the session", async () => {
		const calls = fakeSarvam(replies("completed"));
		const work: Array<Promise<void>> = [];
		const tasks = await makeTodo("key", stories, "english", (item) => {
			work.push(item);
		});
		expect(tasks).toEqual([{ storyId: "s1", text: "Tell Rahul about the ball", when: "6 PM" }]);
		await Promise.all(work);
		expect(calls.filter(({ path }) => path === session)).toHaveLength(1);
	});
	it("deletes the session when the agent fails", async () => {
		const calls = fakeSarvam(replies("failed"));
		const work: Array<Promise<void>> = [];
		await expect(
			makeTodo("key", stories, "english", (item) => {
				work.push(item);
			}),
		).rejects.toThrow("could not make a list");
		await Promise.all(work);
		expect(calls.filter(({ path }) => path === session)).toHaveLength(1);
	});
	it("refuses unknown languages", async () => {
		expect((await post("/todo", { language: "klingon", stories: sample })).status).toBe(400);
	});
});

describe("Cowork connector", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	const spent: Array<string> = [];
	const rpc = async (method: string, params?: object, id: number | undefined = 1) =>
		connect(
			new Request("https://example.com/mcp", {
				method: "POST",
				body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
			}),
			{
				charge: (kind) => {
					spent.push(kind);
					return Promise.resolve();
				},
				afterwards: () => {},
			},
		);

	it("introduces itself and lists its tools", async () => {
		const hello = await rpc("initialize", { protocolVersion: "2025-06-18" });
		expect(await hello.json()).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
		expect(await (await rpc("tools/list")).json()).toMatchObject({
			result: {
				tools: [{ name: "get_bulletin" }, { name: "get_todo_list" }, { name: "get_radio_link" }],
			},
		});
	});
	it("stays quiet for notifications and refuses what it does not know", async () => {
		const note = { jsonrpc: "2.0", method: "notifications/initialized" };
		expect((await post("/mcp", note)).status).toBe(202);
		expect((await exports.default.fetch("https://example.com/mcp")).status).toBe(405);
		expect((await post("/mcp", [])).status).toBe(400);
		expect(await (await rpc("nope")).json()).toMatchObject({ error: { code: -32_601 } });
		const unknown = await rpc("tools/call", { name: "delete_everything" });
		expect(await unknown.json()).toMatchObject({ error: { code: -32_602 } });
	});
	it("uses Cowork's messages, and the sample only when there are none", () => {
		expect(readMessages(undefined)).toMatchObject({ isSample: true });
		const own = readMessages([{ sender: "Calendar", text: "Dentist at 5" }]);
		expect(own.isSample).toBe(false);
		expect(own.stories).toMatchObject([{ id: "m1", sender: "Calendar", minutesAgo: 0 }]);
		expect(() => readMessages([])).toThrow();
		expect(() => readMessages([{ sender: "Aai" }])).toThrow();
	});
	it("makes a to-do list that says who asked", async () => {
		spent.length = 0;
		fakeSarvam({
			"/v1/conversations": { id: "c1" },
			"/v1/responses": { responseId: "r1" },
			"/v1/conversations/c1/responses/r1/status": { status: "completed" },
			"/v1/conversations/c1/responses/r1": {
				structuredOutput: { tasks: [{ story_id: "m1", task: "Bring milk", when: "7 PM" }] },
			},
			"/v1/conversations/c1": {},
			"/v2/systemone": { answers: { t0: { type: "noul", noul: 0.9 } } },
		});
		const response = await rpc("tools/call", {
			name: "get_todo_list",
			arguments: { language: "english", messages: [{ sender: "Aai", text: "Bring milk by 7" }] },
		});
		expect(await response.json()).toMatchObject({
			result: { content: [{ text: "- Bring milk (7 PM), from Aai" }] },
		});
		expect(spent).toEqual(["connector", "todos"]);
	});
	it("explains a bad language and gives links for free", async () => {
		spent.length = 0;
		const bad = await rpc("tools/call", {
			name: "get_radio_link",
			arguments: { language: "klingon" },
		});
		expect(await bad.json()).toMatchObject({ result: { isError: true } });
		const link = await rpc("tools/call", {
			name: "get_radio_link",
			arguments: { language: "marathi" },
		});
		expect(await link.json()).toMatchObject({
			result: { content: [{ text: "https://example.com/?language=marathi" }] },
		});
		expect(spent).toEqual([]);
	});
});

describe("voice", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("hears a request and the language it asks for", async () => {
		const calls = fakeSarvam({
			"/speech-to-text": { transcript: "Marathi mein batao" },
			"/v2/systemone": {
				answers: {
					understood: { type: "noul", noul: 0.95 },
					language: { type: "choice", choice: "marathi" },
				},
			},
		});
		const response = await sendAudio("/ask");
		expect(await response.json()).toEqual({ heard: "Marathi mein batao", language: "marathi" });
		expect(calls[0]?.model).toBe("saaras:v4");
	});

	it("says so when it does not understand", async () => {
		fakeSarvam({
			"/speech-to-text": { transcript: "umm" },
			"/v2/systemone": { answers: { understood: { type: "noul", noul: 0.1 } } },
		});
		expect((await sendAudio("/ask")).status).toBe(422);
		fakeSarvam({ "/speech-to-text": { transcript: "  " } });
		expect((await sendAudio("/ask")).status).toBe(422);
	});

	it("turns a spoken reminder into text", async () => {
		fakeSarvam({ "/v2/dictate": { text: " Bijli ka bill bharna hai. " } });
		expect(await (await sendAudio("/tell", "audio/mp4")).json()).toEqual({
			text: "Bijli ka bill bharna hai.",
		});
	});

	it("refuses other files and long recordings before calling Sarvam", async () => {
		const calls = fakeSarvam({});
		expect((await sendAudio("/tell", "video/mp4")).status).toBe(415);
		expect((await sendAudio("/ask", "audio/webm", 600 * 1024)).status).toBe(413);
		expect(calls).toHaveLength(0);
	});

	it("keeps only the stories that were asked for", async () => {
		const stories = parseStories(sample);
		const keep = (ids: Array<string>): object => ({
			"/v2/systemone": {
				answers: Object.fromEntries(
					stories.map(({ id }) => [
						`keep_${id}`,
						{ type: "noul", noul: ids.includes(id) ? 0.9 : 0.1 },
					]),
				),
			},
		});
		fakeSarvam({ ...keep(["s1", "s2"]) });
		expect((await rankStories("key", stories, "family")).map(({ id }) => id)).toEqual(["s1", "s2"]);
		fakeSarvam({ ...keep([]) });
		await expect(rankStories("key", stories, "cricket")).rejects.toThrow("No news like that");
	});

	it("reads a photo in reading order, without table markup", async () => {
		const blocks = [
			{ text: "<table><tr><td>Sunday</td><td>11 AM</td></tr></table>", reading_order: 2 },
			{ text: "Society meeting", reading_order: 1 },
		];
		fakeSarvam({
			"/doc-ai/v1/job/parse": { job_id: "j1" },
			"/doc-ai/v1/job/j1/status": { status: "completed" },
			"/doc-ai/v1/job/j1/results": { documents: [{ pages: [{ blocks }] }] },
		});
		const { text } = await (await sendAudio("/read", "image/jpeg")).json<{ text: string }>();
		expect(text.replaceAll(/\s+/g, " ")).toBe("Society meeting Sunday 11 AM");
	});

	it("says so when a photo cannot be read", async () => {
		fakeSarvam({
			"/doc-ai/v1/job/parse": { job_id: "j1" },
			"/doc-ai/v1/job/j1/status": { status: "failed" },
		});
		expect((await sendAudio("/read", "image/png")).status).toBe(422);
		expect((await sendAudio("/read", "image/gif")).status).toBe(415);
	});

	it("plans a brief as one summary of one story", async () => {
		const stories = parseStories(sample);
		expect(planScript(stories.slice(0, 1), [], true).map(({ key }) => key)).toEqual(["summary"]);
		const response = await post("/bulletin", { language: "hindi", stories: sample, brief: true });
		expect(response.status).toBe(400);
	});
});
