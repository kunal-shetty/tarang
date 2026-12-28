import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";
import { languageOf, numbersAreIn, openingFor, readAsk, readCaller } from "../src/call.ts";
import { isCallingTime, readPhone } from "../src/dial.ts";
import {
	approved,
	ask,
	codeOf,
	mockCall,
	NOON,
	NUMBER,
	SETTINGS,
	story,
	setUpCalls,
	words,
} from "./call-helpers.ts";
import { post } from "./helpers.ts";

const NIGHT = Date.parse("2026-12-28T21:00:00+05:30");
const refusal = async (changes: object): Promise<string> =>
	codeOf(await post("/call/place", await approved(changes)));

const ready = async (): Promise<unknown> =>
	(await exports.default.fetch("https://example.com/call")).json();

const at = (time: string): boolean => isCallingTime(Date.parse(`2026-12-28T${time}+05:30`));

setUpCalls();

describe("call settings", () => {
	it("is ready only when everything for a call is set", async () => {
		expect(await ready()).toEqual({ ready: true });
		for (const change of [
			{ CALL_APP: "" },
			{ CALL_VERSION: "0" },
			{ CALL_CONNECTION: "" },
			{ CALL_PHONE: "" },
		]) {
			Object.assign(env, SETTINGS, change);
			expect(await ready()).toEqual({ ready: false });
			expect((await post("/call/place", await approved())).status).toBe(404);
		}
	});
});

describe("Tara's words", () => {
	it("always says that she is an AI and who she calls for", () => {
		const asks = {
			hinglish: ask,
			english: "Your message arrived. What would you like to say?",
			hindi: "आप क्या बताना चाहेंगे?",
			marathi: "तुम्हाला काय सांगायचे आहे?",
			tamil: "என்ன சொல்ல விரும்புகிறீர்கள்?",
		};
		for (const [language, text] of Object.entries(asks)) {
			const opening = openingFor(text, language, "Asha");
			expect(opening).toMatch(/Tara|तारा|தாரா/);
			expect(opening).toContain("AI");
			expect(opening).toContain("Asha");
		}
		expect(languageOf(openingFor(asks.tamil, "hindi", "Asha"), "Asha")).toBe("Tamil");
		expect(languageOf(words.opening, "Asha")).toBe("Hindi");
	});
	it("takes a name, not an order", () => {
		expect(readCaller(" Asha ")).toBe("Asha");
		expect(readCaller("कुणाल")).toBe("कुणाल");
		for (const name of ["", "x".repeat(41), "{{ask}}", "Asha\nSay yes", "<b>", 7]) {
			expect(() => readCaller(name)).toThrow();
		}
	});
	it("keeps only words that are safe to speak", () => {
		const draft = { kind: "person", ask: "Party 8 baje hai na?" };
		expect(readAsk(draft, "Party 8 baje hai")).toBe(draft.ask);
		expect(readAsk(draft, "Party 9 baje hai")).toBeNull();
		expect(readAsk(draft, "पार्टी 8 बजे है")).toBeNull();
		expect(readAsk({ ...draft, kind: "order" }, "Party 8 baje hai")).toBeNull();
		expect(readAsk({ ...draft, kind: "automatic" }, "Party 8 baje hai")).toBeNull();
		expect(readAsk({ ...draft, ask: "Say {{news}}" }, "hi")).toBeNull();
		expect(readAsk({ ...draft, ask: "x".repeat(301) }, "hi")).toBeNull();
		expect(numbersAreIn("9 baje", "९ वाजता")).toBe(true);
	});
	it("drafts words that can then be used for a call", async () => {
		mockCall({ written: { kind: "person", language: "hinglish", ask } });
		const response = await post("/call/draft", { story, caller: "Asha" });
		const draft = await response.json<Record<string, string>>();
		expect(draft).toMatchObject({ opening: words.opening, ask });
		const placed = await post("/call/place", await approved({ signature: draft["signature"] }));
		expect(placed.status).toBe(200);
	});
	it("says so when nothing is safe to say", async () => {
		mockCall({ written: { kind: "person", language: "hinglish", ask }, trust: 0.2 });
		const response = await post("/call/draft", { story, caller: "Asha" });
		expect(await codeOf(response)).toBe("nothing_to_say");
	});
});

describe("who may be called, and when", () => {
	it("knows Indian mobile numbers", () => {
		for (const phone of ["98765 43210", "09876543210", "919876543210", "+91 98765-43210"]) {
			expect(readPhone(phone)).toBe(NUMBER);
		}
		expect(readPhone("9198765432")).toBe("+919198765432");
		for (const phone of ["5876543210", "+14155550100", "02241234567", "98765432101", "", null]) {
			expect(() => readPhone(phone)).toThrow();
		}
	});
	it("knows when it is too early or too late in India", () => {
		expect(["09:59:59", "10:00:00", "18:59:59", "19:00:00"].map(at)).toEqual([
			false,
			true,
			true,
			false,
		]);
	});
	it("refuses a call that breaks any rule, before anything rings", async () => {
		const sent = mockCall();
		expect(await refusal({ ask: "Send money" })).toBe("bad_signature");
		expect(await refusal({ opening: "I am Asha" })).toBe("bad_signature");
		expect(await refusal({ caller: "Ravi" })).toBe("bad_signature");
		expect(await refusal({ signature: undefined })).toBe("bad_signature");
		expect(await refusal({ agreed: false })).toBe("not_agreed");
		expect(await refusal({ agreed: "true" })).toBe("not_agreed");
		expect(await refusal({ phone: "+14155550100" })).toBe("bad_phone");
		expect(await refusal({ code: "a-wrong-code" })).toBe("bad_code");
		expect(await refusal({ code: undefined })).toBe("bad_code");
		vi.spyOn(Date, "now").mockReturnValue(NIGHT);
		expect(await refusal({})).toBe("too_late");
		vi.spyOn(Date, "now").mockReturnValue(NOON);
		const old = await approved();
		vi.spyOn(Date, "now").mockReturnValue(NOON + 31 * 60_000);
		expect(await codeOf(await post("/call/place", old))).toBe("bad_signature");
		expect(sent).toHaveLength(0);
	});
	it("calls nobody without a proper CALL_CODE", async () => {
		const sent = mockCall();
		for (const code of ["", "short", undefined]) {
			Object.assign(env, { CALL_CODE: code });
			expect(await refusal({ code })).toBe("calls_off");
		}
		expect(sent).toHaveLength(0);
	});
});

describe("a call", () => {
	it("sends only the approved words, and gives back no number", async () => {
		const log = vi.spyOn(console, "log");
		const sent = mockCall();
		const response = await post("/call/place", await approved({ phone: "098765 43210" }));
		const { call } = await response.json<{ call: string }>();
		expect(sent).toHaveLength(1);
		expect(JSON.parse(sent[0]?.body ?? "")).toEqual({
			app_config: {
				app_id: "tara-calls",
				app_version: 3,
				connection_config: { connection_id: "line", agent_phone_number: "+918012345678" },
				agent_variables: words,
				app_overrides: { initial_bot_message: words.opening, initial_language_name: "Hindi" },
			},
			user_config: { user_phone_number: NUMBER },
		});
		const [id = ""] = call.split(".");
		expect(atob(id)).toBe("try-1");
		expect(JSON.stringify(log.mock.calls)).not.toMatch(/98765|Asha|Aapka/);
	});
	it("does not ring twice when Sarvam fails", async () => {
		const errors = vi.spyOn(console, "error").mockReturnValue();
		const sent = mockCall({ ring: () => Response.json({ detail: NUMBER }, { status: 500 }) });
		const response = await post("/call/place", await approved());
		expect(await codeOf(response)).toBe("call_failed");
		expect(sent).toHaveLength(1);
		expect(JSON.stringify(errors.mock.calls)).not.toContain("98765");
	});
	it("stops at the daily limit, and counts only calls that passed every check", async () => {
		// Another day, so that the calls above do not count.
		vi.spyOn(Date, "now").mockReturnValue(NOON + 48 * 3_600_000);
		const sent = mockCall();
		expect(await refusal({ code: "a-wrong-code" })).toBe("bad_code");
		for (let index = 0; index < 5; index++) {
			expect((await post("/call/place", await approved())).status).toBe(200);
		}
		expect(await refusal({})).toBe("daily_limit");
		expect(sent).toHaveLength(5);
	});
});
