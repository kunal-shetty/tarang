import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { DAILY_LIMITS } from "../src/budget.ts";
import { signLine, verifyLine } from "../src/signature.ts";
import { post } from "./helpers.ts";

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
