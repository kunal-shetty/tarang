/** Languages Tara can speak. `code` is what Sarvam's APIs expect. */
export const LANGUAGES = {
	hinglish: {
		code: "hi-IN",
		style: "Hinglish: natural spoken Hindi mixed with everyday English words",
		script: "Devanagari for Hindi words, Latin letters for English words",
	},
	hindi: { code: "hi-IN", style: "Hindi", script: "Devanagari" },
	marathi: { code: "mr-IN", style: "Marathi", script: "Devanagari" },
	english: { code: "en-IN", style: "Indian English", script: "Latin letters" },
	gujarati: { code: "gu-IN", style: "Gujarati", script: "Gujarati script" },
	bengali: { code: "bn-IN", style: "Bengali", script: "Bengali script" },
	tamil: { code: "ta-IN", style: "Tamil", script: "Tamil script" },
	telugu: { code: "te-IN", style: "Telugu", script: "Telugu script" },
	kannada: { code: "kn-IN", style: "Kannada", script: "Kannada script" },
	malayalam: { code: "ml-IN", style: "Malayalam", script: "Malayalam script" },
	punjabi: { code: "pa-IN", style: "Punjabi", script: "Gurmukhi" },
	odia: { code: "od-IN", style: "Odia", script: "Odia script" },
} as const;

export type Language = keyof typeof LANGUAGES;

export function isLanguage(value: unknown): value is Language {
	return typeof value === "string" && Object.hasOwn(LANGUAGES, value);
}
