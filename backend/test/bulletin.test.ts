import { describe, expect, it } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { checkScript, mostlyIndian, parseStories, pickDraft, planScript } from "../src/bulletin.ts";
import type { ScriptLine } from "../src/bulletin.ts";
import { usesOwnScript } from "../src/languages.ts";

describe("stories", () => {
	it("accepts the bundled sample", () => {
		expect(parseStories(sample)).toHaveLength(sample.length);
	});
	it("rejects empty, oversized and duplicate lists", () => {
		const [first] = sample;
		expect(() => parseStories([])).toThrow();
		expect(() => parseStories([first, first])).toThrow();
		expect(() =>
			parseStories(Array.from({ length: 31 }, (_, i) => ({ ...first, id: `x${i}` }))),
		).toThrow();
	});
});

describe("script check", () => {
	const stories = parseStories(sample);
	const slots = planScript(stories.slice(0, 3), stories.slice(3));
	const full = Object.fromEntries(slots.map((slot) => [slot.key, "x"]));
	it("ties every headline to one story and the roundup to the rest", () => {
		const lines = checkScript(full, slots);
		expect(lines.map((item) => item.kind)).toEqual([
			"opening",
			"headline",
			"headline",
			"headline",
			"roundup",
			"signoff",
		]);
		expect(lines.flatMap((item) => item.sourceIds)).toEqual(stories.map((story) => story.id));
	});
	it("leaves out the roundup when there is nothing to round up", () => {
		expect(planScript(stories.slice(0, 1), []).map((slot) => slot.key)).toEqual([
			"opening",
			"headline_1",
			"signoff",
		]);
	});
	it("rejects missing, empty and overlong lines", () => {
		expect(() => checkScript({ ...full, headline_2: undefined }, slots)).toThrow();
		expect(() => checkScript({ ...full, opening: "  " }, slots)).toThrow();
		expect(() => checkScript({ ...full, signoff: "x".repeat(601) }, slots)).toThrow();
		expect(() => checkScript({ lines: [] }, slots)).toThrow();
	});
});

const draft = (name: string): Array<ScriptLine> => [
	{ kind: "opening", text: name, sourceIds: [] },
	{ kind: "headline", text: name, sourceIds: ["s1"] },
	{ kind: "roundup", text: name, sourceIds: ["s2"] },
];

describe("choosing a draft", () => {
	it("prefers the draft with the strongest weakest line", () => {
		const chosen = pickDraft(
			[draft("a"), draft("b")],
			[
				[1, 0.99, 0.4],
				[1, 0.8, 0.8],
			],
		);
		expect(chosen.map((item) => item.text)).toEqual(["b", "b", "b"]);
	});
	it("drops a line that Prism says is wrong", () => {
		const chosen = pickDraft([draft("a")], [[1, 0.05, 0.9]]);
		expect(chosen.map((item) => item.kind)).toEqual(["opening", "roundup"]);
		expect(chosen.map((item) => item.faithful)).toEqual([undefined, 0.9]);
	});
	it("refuses a script with no true news in it", () => {
		expect(() => pickDraft([draft("a")], [[1, 0.1, 0.1]])).toThrow();
	});
});

describe("alphabet check", () => {
	it("accepts the right script with a few Latin names", () => {
		expect(usesOwnScript("Rahul ಅವರು ಸಂಜೆ ಆರು ಗಂಟೆಗೆ ಮ್ಯಾಚ್ ಇದೆ ಎಂದು ಹೇಳಿದ್ದಾರೆ", "kannada")).toBe(true);
		expect(usesOwnScript("Rahul पूछ रहे हैं कि match कब है", "hinglish")).toBe(true);
	});
	it("rejects a message quoted in its original language", () => {
		expect(usesOwnScript("Aai ಅವರು: घरी येताना दूध आणि कोथिंबीर घेऊन ये", "kannada")).toBe(false);
		expect(usesOwnScript("Namaskara, naanu ತಾರಾ. neevu ಕೇಳುತ್ತಿದ್ದೀರಿ", "kannada")).toBe(false);
		// One Bengali word in a Telugu line, as Sarvam once wrote it.
		const stray = "డిజైన్ టీమ్ నుండి ప్రియ জানিয়েছেন. రివ్యూ మీటింగ్ సమయం 3 గంటల నుండి 4:30 గంటలకు మారింది.";
		expect(usesOwnScript(stray, "telugu")).toBe(false);
	});
});

describe("translation", () => {
	it("is only for messages mostly in an Indian script", () => {
		expect(mostlyIndian("घरी येताना दूध घेऊन ये. OK?")).toBe(true);
		expect(mostlyIndian("Meeting on Sunday at the clubhouse. लिफ्ट बंद रहेगी।")).toBe(false);
		expect(mostlyIndian("👍")).toBe(false);
	});
});

describe("Hinglish", () => {
	it("needs some Hindi", () => {
		expect(usesOwnScript("this is what you shared", "hinglish")).toBe(false);
		const names =
			"Sunrise Heights Society की annual general meeting Sunday को Clubhouse, Ground Floor में है।";
		expect(usesOwnScript(names, "hinglish")).toBe(true);
		expect(usesOwnScript("Review अब 4:30 बजे है, meeting link वही है।", "hinglish")).toBe(true);
	});
});
