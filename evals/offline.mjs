/* Checks the rules that guard every bulletin, in all 12 languages. Free and offline: npm run eval */
import { readFile, writeFile } from "node:fs/promises";

const { checkScript, mostlyIndian, parseStories, pickDraft, planScript } = await import(
	"../backend/src/bulletin.ts"
);
const { LANGUAGES, usesOwnScript } = await import("../backend/src/languages.ts");
const { signLine, verifyLine } = await import("../backend/src/signature.ts");
const { checkTasks } = await import("../backend/src/todo.ts");

const json = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), "utf8"));
const lines = await json("lines.json");
const sample = await json("../shared/sample-stories.json");
const names = Object.keys(LANGUAGES);
const groups = [];

/** Runs one kind of check over many cases, and keeps the cases that fail. */
async function group(title, cases, passes) {
	const failed = [];
	for (const item of cases) {
		let ok = false;
		try {
			ok = await passes(item);
		} catch {
			// An unexpected error is a failure too.
		}
		if (!ok) {
			failed.push(JSON.stringify(item).slice(0, 120));
		}
	}
	groups.push({ title, passed: cases.length - failed.length, total: cases.length, failed });
}

const refuses = (work) => {
	try {
		work();
		return false;
	} catch {
		return true;
	}
};

const DEVANAGARI = new Set(["hinglish", "hindi", "marathi"]);

await group("A line in the right language is accepted", names, (name) =>
	usesOwnScript(lines[name], name),
);
await group(
	"A line in another alphabet is refused",
	names.flatMap((asked) =>
		names
			.filter((given) => given !== asked && !(DEVANAGARI.has(asked) && DEVANAGARI.has(given)))
			.map((given) => ({ asked, given })),
	),
	({ asked, given }) => !usesOwnScript(lines[given], asked),
);
await group(
	"Indian-script messages are sent for translation, English ones are not",
	names.filter((name) => name !== "hinglish"),
	(name) => mostlyIndian(lines[name]) === (name !== "english"),
);
await group(
	"Every story keeps exactly one place in the script",
	Array.from({ length: 30 }, (_, i) => i + 1),
	(count) => {
		const stories = parseStories(
			Array.from({ length: count }, (_, i) => ({ ...sample[0], id: `x${i}` })),
		);
		const slots = planScript(stories.slice(0, 3), stories.slice(3));
		const script = checkScript(Object.fromEntries(slots.map(({ key }) => [key, "ok"])), slots);
		const used = script.flatMap((line) => line.sourceIds);
		return used.length === count && new Set(used).size === count;
	},
);
await group(
	"A line Prism doubts never goes on air",
	Array.from({ length: 30 }, (_, i) => i / 100),
	(score) => {
		const draft = [
			{ kind: "headline", text: "doubtful", sourceIds: ["s1"] },
			{ kind: "headline", text: "true", sourceIds: ["s2"] },
		];
		return pickDraft([draft], [[score, 0.9]]).every((line) => line.text === "true");
	},
);
await group(
	"Malformed stories are refused",
	[
		null,
		[],
		"text",
		[{}],
		[{ ...sample[0], id: "bad id!" }],
		[{ ...sample[0], text: 5 }],
		[{ ...sample[0], minutesAgo: "now" }],
		[sample[0], sample[0]],
		Array.from({ length: 31 }, (_, i) => ({ ...sample[0], id: `x${i}` })),
	],
	(value) => refuses(() => parseStories(value)),
);
await group(
	"A task from a message that does not exist is dropped",
	["s0", "s99", "", "S1", "s1 ", "toString", null, 1],
	(id) =>
		checkTasks({ tasks: [{ story_id: id, task: "Send money", when: null }] }, sample).length === 0,
);
await group("A signed line can be spoken, in every language", names, async (name) => {
	const signed = await signLine("eval", lines[name], name);
	return (await verifyLine("eval", signed)).text === lines[name];
});
await group("A changed line cannot be spoken, in any language", names, async (name) => {
	const signed = await signLine("eval", lines[name], name);
	try {
		await verifyLine("eval", { ...signed, text: `${signed.text}!` });
		return false;
	} catch {
		return true;
	}
});

const passed = groups.reduce((sum, item) => sum + item.passed, 0);
const total = groups.reduce((sum, item) => sum + item.total, 0);
for (const item of groups) {
	console.log(`${item.passed === item.total ? "ok  " : "FAIL"} ${item.passed}/${item.total} ${item.title}`);
	for (const failure of item.failed) {
		console.log(`       ${failure}`);
	}
}
console.log(`\n${passed} of ${total} checks passed`);
await writeFile(
	new URL("results/offline.json", import.meta.url),
	`${JSON.stringify({ passed, total, groups }, null, "\t")}\n`,
);
process.exitCode = passed === total ? 0 : 1;
