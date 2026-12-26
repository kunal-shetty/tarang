import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { writeDrafts } from "../src/sarvam.ts";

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
