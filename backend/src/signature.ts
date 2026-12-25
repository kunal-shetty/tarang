import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";
import { isLanguage } from "./languages.ts";
import type { Language } from "./languages.ts";

/** One line this server wrote. The signature stops /speech being a free voice service. */
export interface SignedLine {
	text: string;
	language: Language;
	expires: number;
	signature: string;
}

const LIFETIME_MS = 30 * 60 * 1000;
const encoder = new TextEncoder();

async function lineKey(secret: string): Promise<CryptoKey> {
	const base = await crypto.subtle.digest("SHA-256", encoder.encode(`tarang-line-v1:${secret}`));
	return crypto.subtle.importKey("raw", base, { name: "HMAC", hash: "SHA-256" }, false, [
		"sign",
		"verify",
	]);
}

const payload = (text: string, language: string, expires: number): Uint8Array =>
	encoder.encode(JSON.stringify([text, language, expires]));

export async function signLine(
	secret: string,
	text: string,
	language: Language,
): Promise<SignedLine> {
	const expires = Date.now() + LIFETIME_MS;
	const mac = await crypto.subtle.sign(
		"HMAC",
		await lineKey(secret),
		payload(text, language, expires),
	);
	const signature = btoa(String.fromCharCode(...new Uint8Array(mac)));
	return { text, language, expires, signature };
}

function badSignature(): never {
	throw new ApiError(403, "bad_signature", "This line has expired. Play the bulletin again.");
}

export async function verifyLine(secret: string, value: unknown): Promise<SignedLine> {
	if (!isRecord(value)) {
		return badSignature();
	}
	const { text, language, expires, signature } = value;
	if (typeof text !== "string" || !isLanguage(language)) {
		return badSignature();
	}
	if (typeof expires !== "number" || expires < Date.now()) {
		return badSignature();
	}
	if (typeof signature !== "string") {
		return badSignature();
	}
	let mac: Uint8Array;
	try {
		mac = Uint8Array.from(atob(signature), (char) => char.charCodeAt(0));
	} catch {
		return badSignature();
	}
	const valid = await crypto.subtle.verify(
		"HMAC",
		await lineKey(secret),
		mac,
		payload(text, language, expires),
	);
	return valid ? { text, language, expires, signature } : badSignature();
}
