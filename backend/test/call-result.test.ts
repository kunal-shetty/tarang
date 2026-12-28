import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";
import { checkQuote } from "../src/call.ts";
import { readAttempt, sealToken } from "../src/dial.ts";
import { signParts } from "../src/signature.ts";
import {
	attempt,
	codeOf,
	mockCall,
	NOON,
	NUMBER,
	said,
	turns,
	setUpCalls,
} from "./call-helpers.ts";
import { post } from "./helpers.ts";

const answer = "Pehle khana kha lijiye.";
const result = async (): Promise<unknown> => {
	const response = await post("/call/result", { call: await sealToken("try-1") });
	return response.json();
};

const status = (changes: object): string => readAttempt({ ...attempt, ...changes }, 0);

setUpCalls();

describe("the other person's words", () => {
	it("quotes only what they really said", () => {
		expect(checkQuote(said, turns)).toBe(said);
		expect(checkQuote(` ${said} `, turns)).toBe(said);
		expect(checkQuote("Usko bolo khana kha lo", turns)).toBeNull();
		expect(checkQuote("Main bata doongi.", turns)).toBeNull(); // Tara said this.
		expect(checkQuote("Arre! Main", turns)).toBeNull();
		expect(checkQuote("", turns)).toBeNull();
		expect(checkQuote("!", turns)).toBeNull();
		expect(checkQuote(undefined, turns)).toBeNull();
	});
	it("does not cut a word in half", () => {
		const no = [{ role: "user" as const, content: "Impossible, nahin aana" }];
		expect(checkQuote("possible", no)).toBeNull();
		expect(checkQuote("nahin aa", no)).toBeNull();
		expect(checkQuote("nahin aana", no)).toBe("nahin aana");
	});
});

describe("how a call went", () => {
	it("reads Sarvam's record of it", () => {
		expect(status({})).toBe("done");
		expect(status({ end_datetime: null })).toBe("calling");
		expect(status({ connectivity_status: "no_answer" })).toBe("missed");
		expect(status({ connectivity_status: "busy" })).toBe("missed");
		expect(status({ ended_by: "VOICEMAIL" })).toBe("missed");
		expect(status({ connectivity_status: "failed" })).toBe("failed");
		expect(readAttempt(undefined, 0)).toBe("calling");
		expect(readAttempt(undefined, 16 * 60_000)).toBe("failed");
	});
	it("tells what the person said, and never the number", async () => {
		const sent = mockCall({ written: { answer, quote: said } });
		const told = await result();
		expect(told).toEqual({ status: "done", answer, quote: said });
		expect(JSON.stringify([told, sent])).not.toContain(NUMBER);
		expect(sent[1]?.url).toContain("/tara-calls/transcripts/20261228%2Fabc");
	});
	it("drops a made-up quote, a made-up number and an answer Prism does not trust", async () => {
		mockCall({ written: { answer, quote: "Paise bhejo" } });
		expect(await result()).toEqual({ status: "done", answer, quote: null });
		mockCall({ written: { answer: "8 baje aaiye.", quote: said } });
		expect(await result()).toEqual({ status: "done", answer: null, quote: said });
		mockCall({ written: { answer, quote: said }, trust: 0.2 });
		expect(await result()).toEqual({ status: "done", answer: null, quote: said });
	});
	it("waits for the call and for the transcript", async () => {
		const waiting = { status: "calling", answer: null, quote: null };
		mockCall({ items: [] });
		expect(await result()).toEqual(waiting);
		mockCall({ items: [{ ...attempt, attempt_id: "somebody-else" }] });
		expect(await result()).toEqual(waiting);
		mockCall({ messages: [] });
		expect(await result()).toEqual(waiting);
	});
	it("says nothing for someone who said nothing", async () => {
		const sent = mockCall({ messages: turns.slice(0, 1) });
		expect(await result()).toEqual({ status: "done", answer: null, quote: null });
		expect(sent).toHaveLength(2);
	});
	it("opens only its own calls, and not for ever", async () => {
		const sent = mockCall();
		const call = await sealToken("try-1");
		const id = btoa("try-1");
		const wrong = [
			call.replace(id, btoa("try-2")),
			`${id}.${await signParts(env.SARVAM_API_KEY, "words", [id])}`,
			"try-1",
			null,
		];
		for (const value of wrong) {
			expect(await codeOf(await post("/call/result", { call: value }))).toBe("bad_call");
		}
		vi.spyOn(Date, "now").mockReturnValue(NOON + 3 * 3_600_000);
		expect(await codeOf(await post("/call/result", { call }))).toBe("bad_call");
		expect(sent).toHaveLength(0);
	});
});
