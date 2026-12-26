import { ApiError } from "./errors.ts";
import { isLanguage, LANGUAGES } from "./languages.ts";
import type { Language } from "./languages.ts";
import { decide } from "./sarvam.ts";
import type { Question } from "./sarvam.ts";

/** About ten seconds from a phone or browser is well under this. */
const MAX_AUDIO_BYTES = 500 * 1024;
const EXTENSIONS: Record<string, string> = {
	"audio/webm": "webm",
	"audio/mp4": "m4a",
	"audio/ogg": "ogg",
};

/** Reads a short recording sent as the request body. */
export async function readRecording(request: Request): Promise<File> {
	const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
	const extension = Object.hasOwn(EXTENSIONS, type) ? EXTENSIONS[type] : undefined;
	if (!extension) {
		throw new ApiError(415, "bad_audio", "Tara cannot hear this kind of recording.");
	}
	const bytes = Number(request.headers.get("content-length") ?? Number.NaN);
	if (!Number.isFinite(bytes)) {
		throw new ApiError(411, "length_required", "Missing length.");
	}
	if (bytes === 0 || bytes > MAX_AUDIO_BYTES) {
		throw new ApiError(413, "bad_length", "Keep it under ten seconds.");
	}
	return new File([await request.arrayBuffer()], `recording.${extension}`, { type });
}

/** Fifteen seconds of 16 kHz mono WAV, the most Sarvam accepts, plus the line to read. */
const MAX_VOICE_BYTES = 520 * 1024;

/** Reads a line and the listener's own voice, sent together so the voice is never stored. */
export async function readVoiceLine(request: Request): Promise<{ line: unknown; voice: File }> {
	const bytes = Number(request.headers.get("content-length") ?? Number.NaN);
	if (!Number.isFinite(bytes)) {
		throw new ApiError(411, "length_required", "Missing length.");
	}
	if (bytes > MAX_VOICE_BYTES) {
		throw new ApiError(413, "bad_length", "Keep it under fifteen seconds.");
	}
	try {
		const form = await request.formData();
		const line = form.get("line");
		const voice = form.get("voice");
		if (typeof line === "string" && typeof voice === "object" && voice !== null) {
			const header = new TextDecoder().decode(await voice.slice(0, 4).arrayBuffer());
			if (header === "RIFF") {
				const file = new File([voice], "voice.wav", { type: "audio/wav" });
				return { line: JSON.parse(line), voice: file };
			}
		}
	} catch {
		// Falls through to the error below.
	}
	throw new ApiError(400, "bad_audio", "Tara cannot use this recording.");
}

const KIND: Question = {
	type: "choice",
	instructions:
		"What does the listener want from a radio that reads out their phone notifications?",
	criteria: {
		news: "To hear a bulletin, certain kinds of news or people, or another language",
		reminder:
			"To note down something they have to do or remember, whether or not they say remind me",
		neither: "Something else, or it is unclear",
	},
};

/** Prism decides whether this is a request Tara can act on, and which language it asks for. */
export async function understandRequest(
	key: string,
	heard: string,
	reminders = false,
): Promise<{ language: Language | null; isReminder: boolean }> {
	const languages: Record<string, string> = { none: "Does not name a language" };
	for (const [name, { style }] of Object.entries(LANGUAGES)) {
		languages[name] = `Asks to hear the news in ${style}`;
	}
	const answers = await decide(
		key,
		{ request: heard },
		{
			understood: {
				type: "noul",
				instructions:
					"A listener said this to a radio that reads out their phone notifications. Does it ask for a bulletin, for certain kinds of news or people, or for a language?",
			},
			language: {
				type: "choice",
				instructions:
					"Which language does the listener ask to hear? The language they are speaking does not count.",
				criteria: languages,
			},
			...(reminders && { kind: KIND }),
		},
	);
	const { understood, language, kind } = answers;
	if (kind?.type === "choice" && kind.choice === "reminder") {
		return { language: null, isReminder: true };
	}
	if (understood?.type !== "noul" || understood.noul < 0.5) {
		throw new ApiError(422, "not_understood", "Tara did not catch that. Try asking again.");
	}
	const choice = language?.type === "choice" ? language.choice : "none";
	return { language: isLanguage(choice) ? choice : null, isReminder: false };
}
