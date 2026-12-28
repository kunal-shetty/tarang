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

/** What a signature is for. Each has its own key, so one can never pass as another. */
type Purpose = "line" | "words" | "call";

async function keyFor(secret: string, purpose: Purpose): Promise<CryptoKey> {
	const base = await crypto.subtle.digest(
		"SHA-256",
		encoder.encode(`tarang-${purpose}-v1:${secret}`),
	);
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
		await keyFor(secret, "line"),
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
		await keyFor(secret, "line"),
		mac,
		payload(text, language, expires),
	);
	return valid ? { text, language, expires, signature } : badSignature();
}

/**
 * Signs the words of a phone call, or the call itself. The time it stops working is written in
 * front of the signature, so that one string is enough.
 */
export async function signParts(
	secret: string,
	purpose: Exclude<Purpose, "line">,
	parts: Array<string>,
	lifetimeMs = LIFETIME_MS,
): Promise<string> {
	const expires = Date.now() + lifetimeMs;
	const mac = await crypto.subtle.sign(
		"HMAC",
		await keyFor(secret, purpose),
		encoder.encode(JSON.stringify([...parts, expires])),
	);
	return `${expires}.${btoa(String.fromCharCode(...new Uint8Array(mac)))}`;
}

/** When the signature stops working, or null if it is not ours, has expired or is for other parts. */
export async function verifyParts(
	secret: string,
	purpose: Exclude<Purpose, "line">,
	parts: Array<string>,
	signature: string,
): Promise<number | null> {
	const [, time, encoded] = /^(\d{1,15})\.([A-Za-z0-9+/]{43}=)$/.exec(signature) ?? [];
	const expires = Number(time);
	if (!encoded || expires < Date.now()) {
		return null;
	}
	const valid = await crypto.subtle.verify(
		"HMAC",
		await keyFor(secret, purpose),
		Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)),
		encoder.encode(JSON.stringify([...parts, expires])),
	);
	return valid ? expires : null;
}
