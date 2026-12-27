/** Languages Tara can speak. `code` is what Sarvam's APIs expect. */
export const LANGUAGES = {
	hinglish: {
		code: "hi-IN",
		style: "Hinglish: natural spoken Hindi mixed with everyday English words",
		script: "Devanagari for Hindi words, Latin letters for English words",
		tara: "तारा",
		show: "तरंग",
		letters: /[\p{Script=Devanagari}\p{Script=Latin}]/gu,
	},
	hindi: {
		code: "hi-IN",
		style: "Hindi",
		script: "Devanagari",
		tara: "तारा",
		show: "तरंग",
		letters: /[\p{Script=Devanagari}]/gu,
	},
	marathi: {
		code: "mr-IN",
		style: "Marathi",
		script: "Devanagari",
		tara: "तारा",
		show: "तरंग",
		letters: /[\p{Script=Devanagari}]/gu,
	},
	english: {
		code: "en-IN",
		style: "Indian English",
		script: "Latin letters",
		tara: "Tara",
		show: "Tarang",
		letters: /[\p{Script=Latin}]/gu,
	},
	gujarati: {
		code: "gu-IN",
		style: "Gujarati",
		script: "Gujarati script",
		tara: "તારા",
		show: "તરંગ",
		letters: /[\p{Script=Gujarati}]/gu,
	},
	bengali: {
		code: "bn-IN",
		style: "Bengali",
		script: "Bengali script",
		tara: "তারা",
		show: "তরঙ্গ",
		letters: /[\p{Script=Bengali}]/gu,
	},
	tamil: {
		code: "ta-IN",
		style: "Tamil",
		script: "Tamil script",
		tara: "தாரா",
		show: "தரங்",
		letters: /[\p{Script=Tamil}]/gu,
	},
	telugu: {
		code: "te-IN",
		style: "Telugu",
		script: "Telugu script",
		tara: "తారా",
		show: "తరంగ్",
		letters: /[\p{Script=Telugu}]/gu,
	},
	kannada: {
		code: "kn-IN",
		style: "Kannada",
		script: "Kannada script",
		tara: "ತಾರಾ",
		show: "ತರಂಗ್",
		letters: /[\p{Script=Kannada}]/gu,
	},
	malayalam: {
		code: "ml-IN",
		style: "Malayalam",
		script: "Malayalam script",
		tara: "താര",
		show: "തരംഗ്",
		letters: /[\p{Script=Malayalam}]/gu,
	},
	punjabi: {
		code: "pa-IN",
		style: "Punjabi",
		script: "Gurmukhi",
		tara: "ਤਾਰਾ",
		show: "ਤਰੰਗ",
		letters: /[\p{Script=Gurmukhi}]/gu,
	},
	odia: {
		code: "od-IN",
		style: "Odia",
		script: "Odia script",
		tara: "ତାରା",
		show: "ତରଙ୍ଗ",
		letters: /[\p{Script=Oriya}]/gu,
	},
} as const;

export type Language = keyof typeof LANGUAGES;

export function isLanguage(value: unknown): value is Language {
	return typeof value === "string" && Object.hasOwn(LANGUAGES, value);
}

/** Whether text is written in the language's own alphabet. Names and brands may stay in Latin. */
export function usesOwnScript(text: string, language: Language): boolean {
	// The writers sometimes slip one Bengali word into a Telugu line, and Tara cannot say it.
	const strays = text
		.replaceAll(LANGUAGES[language].letters, "")
		.replaceAll(/[\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu, "");
	if (/\p{L}|\p{M}/u.test(strays)) {
		return false;
	}
	const total = text.match(/\p{L}|\p{M}/gu)?.length ?? 0;
	const own = text.match(LANGUAGES[language].letters)?.length ?? 0;
	// Hinglish may use both alphabets, but a line with next to no Hindi is just English.
	const hindi = text.match(/\p{Script=Devanagari}/gu)?.length ?? 0;
	if (language === "hinglish" && hindi / total < 0.05) {
		return false;
	}
	return total > 0 && own / total >= 0.7;
}
