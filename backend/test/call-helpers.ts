/* A mock phone call, shared by the tests of "Call for me". Nothing here is a real number or person. */
import { env } from "cloudflare:workers";
import { afterEach, beforeEach, vi } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { openingFor } from "../src/call.ts";
import { signParts } from "../src/signature.ts";

export const NUMBER = "+919876543210";
export const NOON = Date.parse("2026-12-28T12:00:00+05:30");
export const SETTINGS = {
	CALL_APP: "tara-calls",
	CALL_VERSION: "3",
	CALL_CONNECTION: "line",
	CALL_PHONE: "+918012345678",
	CALL_CODE: "a-long-code",
};
const before = { ...env };
export const story = { ...sample[0], sender: "Papa", text: "call kar" };
export const ask = "Aapka message mil gaya. Aap kya batana chahte hain?";
export const words = { caller: "Asha", opening: openingFor(ask, "hinglish", "Asha"), ask };
export const said = "Usko bolo khana kha le, aur phone khud kare.";
export const attempt = {
	attempt_id: "try-1",
	interaction_id: "20261228/abc",
	connectivity_status: "connected",
	end_datetime: "2026-12-28T06:32:00",
	user_contact: NUMBER,
};
export const turns = [
	{ role: "assistant" as const, content: "Main bata doongi." },
	{ role: "user" as const, content: `Arre! ${said}` },
];

interface Sent {
	url: string;
	body: string;
}

/** Answers every service a call needs. `written` is what the writer returns. */
export function mockCall({
	written = {},
	trust = 0.9,
	items = [attempt],
	messages = turns,
	ring = (): Response => Response.json({ attempt_id: "try-1" }),
}: {
	written?: object;
	trust?: number;
	items?: Array<object>;
	messages?: Array<object>;
	ring?: () => Response;
} = {}): Array<Sent> {
	const sent: Array<Sent> = [];
	vi.stubGlobal("fetch", (url: string, init: { body?: string }) => {
		sent.push({ url, body: init.body ?? "" });
		const { pathname } = new URL(url);
		if (pathname.endsWith("/outbounds")) {
			return Promise.resolve(ring());
		}
		if (pathname.endsWith("/attempts")) {
			return Promise.resolve(Response.json({ items }));
		}
		if (pathname.includes("/transcripts/")) {
			return Promise.resolve(Response.json({ messages }));
		}
		if (pathname === "/v2/systemone") {
			const score = { type: "noul", noul: trust };
			return Promise.resolve(Response.json({ answers: { words_0: score, words_1: score } }));
		}
		return Promise.resolve(
			Response.json({ choices: [{ message: { content: JSON.stringify(written) } }] }),
		);
	});
	return sent;
}

export const approved = async (changes: object = {}): Promise<object> => ({
	...words,
	signature: await signParts(env.SARVAM_API_KEY, "words", [words.opening, ask, words.caller]),
	phone: NUMBER,
	code: SETTINGS.CALL_CODE,
	agreed: true,
	...changes,
});

export const codeOf = async (response: Response): Promise<string> => {
	const { error } = await response.json<{ error: { code: string } }>();
	return error.code;
};

/** Sets up a call agent for each test, at noon in India. */
export function setUpCalls(): void {
	beforeEach(() => {
		Object.assign(env, SETTINGS);
		vi.spyOn(Date, "now").mockReturnValue(NOON);
	});
	afterEach(() => {
		Object.assign(env, before);
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});
}
