import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { parseStories, planScript, rankStories } from "../src/bulletin.ts";
import { signLine } from "../src/signature.ts";
import { mockSarvam, post, sendAudio } from "./helpers.ts";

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
		const calls = mockSarvam({ "/voices/clone/stream": {} });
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

describe("voice", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("hears a request and the language it asks for", async () => {
		const calls = mockSarvam({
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
		mockSarvam({
			"/speech-to-text": { transcript: "umm" },
			"/v2/systemone": { answers: { understood: { type: "noul", noul: 0.1 } } },
		});
		expect((await sendAudio("/ask")).status).toBe(422);
		mockSarvam({ "/speech-to-text": { transcript: "  " } });
		expect((await sendAudio("/ask")).status).toBe(422);
	});

	it("turns a spoken reminder into text", async () => {
		mockSarvam({ "/v2/dictate": { text: " Bijli ka bill bharna hai. " } });
		expect(await (await sendAudio("/tell", "audio/mp4")).json()).toEqual({
			text: "Bijli ka bill bharna hai.",
		});
	});

	it("takes a reminder in place of a request, only from an app that expects one", async () => {
		mockSarvam({
			"/speech-to-text": { transcript: "bijli ka bill bharna hai" },
			"/v2/systemone": {
				answers: {
					understood: { type: "noul", noul: 0.1 },
					kind: { type: "choice", choice: "reminder" },
				},
			},
			"/v2/dictate": { text: "Bijli ka bill bharna hai." },
		});
		expect(await (await sendAudio("/ask?reminders=1")).json()).toEqual({
			reminder: "Bijli ka bill bharna hai.",
		});
		const calls = mockSarvam({
			"/speech-to-text": { transcript: "bijli ka bill bharna hai" },
			"/v2/systemone": { answers: { understood: { type: "noul", noul: 0.1 } } },
		});
		expect((await sendAudio("/ask")).status).toBe(422);
		expect(calls.map(({ path }) => path)).not.toContain("/v2/dictate");
	});

	it("refuses other files and long recordings before calling Sarvam", async () => {
		const calls = mockSarvam({});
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
		mockSarvam({ ...keep(["s1", "s2"]) });
		expect((await rankStories("key", stories, "family")).map(({ id }) => id)).toEqual(["s1", "s2"]);
		mockSarvam({ ...keep([]) });
		await expect(rankStories("key", stories, "cricket")).rejects.toThrow("No news like that");
	});

	it("reads a photo in reading order, without table markup", async () => {
		const blocks = [
			{ text: "<table><tr><td>Sunday</td><td>11 AM</td></tr></table>", reading_order: 2 },
			{ text: "Society meeting", reading_order: 1 },
		];
		mockSarvam({
			"/doc-ai/v1/job/parse": { job_id: "j1" },
			"/doc-ai/v1/job/j1/status": { status: "completed" },
			"/doc-ai/v1/job/j1/results": { documents: [{ pages: [{ blocks }] }] },
		});
		const { text } = await (await sendAudio("/read", "image/jpeg")).json<{ text: string }>();
		expect(text.replaceAll(/\s+/g, " ")).toBe("Society meeting Sunday 11 AM");
	});

	it("says so when a photo cannot be read", async () => {
		mockSarvam({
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
