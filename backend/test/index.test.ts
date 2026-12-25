import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { DAILY_LIMITS } from "../src/budget.ts";
import { checkScript, parseStories } from "../src/bulletin.ts";
import { signLine, verifyLine } from "../src/signature.ts";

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

const line = (kind: string, ids: Array<string>): object => ({ kind, text: "x", source_ids: ids });

describe("script check", () => {
	it("drops lines with invented or missing sources", () => {
		const lines = checkScript(
			{
				lines: [
					line("opening", []),
					line("headline", ["s1"]),
					line("headline", ["nope"]),
					line("roundup", []),
				],
			},
			["s1"],
			["s2"],
		);
		expect(lines.map((item) => item.kind)).toEqual(["opening", "headline"]);
	});
	it("keeps at most three headlines", () => {
		const lines = checkScript(
			{ lines: Array.from({ length: 5 }, () => line("headline", ["s1"])) },
			["s1"],
			[],
		);
		expect(lines).toHaveLength(3);
	});
	it("rejects a script with no headline", () => {
		expect(() => checkScript({ lines: [line("opening", [])] }, ["s1"], [])).toThrow();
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
