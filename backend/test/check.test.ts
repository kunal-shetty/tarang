import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { mockSarvam, post } from "./helpers.ts";

const [story] = sample;

describe("try to fool Tara", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("passes a faithful line and stops a wrong one", async () => {
		mockSarvam({ "/v2/systemone": { answers: { line: { type: "noul", noul: 0.9 } } } });
		const right = await post("/check", { text: "The party is at 8.", story });
		expect(await right.json()).toEqual({ faithful: 0.9, passed: true });
		mockSarvam({ "/v2/systemone": { answers: { line: { type: "noul", noul: 0.1 } } } });
		const wrong = await post("/check", { text: "The party is at 9.", story });
		expect(await wrong.json()).toEqual({ faithful: 0.1, passed: false });
	});
	it("refuses an empty line, a very long one and a missing message", async () => {
		const calls = mockSarvam({});
		expect((await post("/check", { text: " ", story })).status).toBe(400);
		expect((await post("/check", { text: "x".repeat(401), story })).status).toBe(400);
		expect((await post("/check", { text: "Hello" })).status).toBe(400);
		expect(calls).toHaveLength(0);
	});
});
