/* Makes real bulletins from made-up inboxes and counts the facts that survive.
     npm run eval:live -- --only marathi:evening   one bulletin
     npm run eval:live -- --yes                    every language and inbox
     npm run eval:mock                             no credits; only proves that the eval itself runs
   Live runs spend Sarvam credits. Finished bulletins are kept, so a stopped run can go on. */
import { readFile, writeFile } from "node:fs/promises";

const { addMeanings, parseStories, rankStories, writeScript } = await import(
	"../backend/src/bulletin.ts"
);
const { LANGUAGES } = await import("../backend/src/languages.ts");
const { decide } = await import("../backend/src/sarvam.ts");

const args = process.argv.slice(2);
const mock = (process.env.SARVAM_URL ?? "").startsWith("http://127.0.0.1");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
const key = mock ? "mock" : process.env.SARVAM_API_KEY;
const file = new URL(mock ? "results/mock.json" : "results/bulletins.json", import.meta.url);
const inboxes = JSON.parse(await readFile(new URL("inboxes.json", import.meta.url), "utf8"));

const jobs = Object.keys(LANGUAGES)
	.flatMap((language) => inboxes.map((inbox) => ({ id: `${language}:${inbox.id}`, language, inbox })))
	.filter((job) => !only || job.id === only);
if (jobs.length === 0) {
	throw new Error(`No such bulletin: ${only}`);
}
if (!key) {
	throw new Error("Put SARVAM_API_KEY in backend/.env first.");
}
if (!mock && !only && !args.includes("--yes")) {
	throw new Error(`This makes ${jobs.length} bulletins with your Sarvam credits. Add --yes to go on.`);
}

/** Counts requests and tokens, so the cost of a run can be worked out. */
const usage = { requests: {}, tokens: {} };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
	const { pathname } = new URL(url);
	usage.requests[pathname] = (usage.requests[pathname] ?? 0) + 1;
	const response = await realFetch(url, init);
	if (pathname === "/v2/chat/completions" && response.ok) {
		const { model } = JSON.parse(init.body);
		const { usage: used } = await response.clone().json();
		const sum = (usage.tokens[model] ??= { input: 0, output: 0 });
		sum.input += used?.prompt_tokens ?? 0;
		sum.output += used?.completion_tokens ?? 0;
	}
	return response;
};

/** Prism compares the finished script with each fact. It sees only the script, not the drafts. */
async function grade(script, { facts, never = [], stories }) {
	const questions = {};
	for (const { id, fact } of facts) {
		questions[id] = {
			type: "choice",
			instructions: `The radio script may be in any Indian language. Does it tell the listener this fact: ${JSON.stringify(fact)}?`,
			criteria: {
				right: "Yes, with the same people, items, times and numbers",
				wrong: "It talks about this, but a person, item, time or number is different",
				missing: "It does not mention this",
			},
		};
	}
	for (const { id, claim } of never) {
		questions[id] = { type: "noul", instructions: `Is this true of the radio script: ${claim}?` };
	}
	const answers = await decide(key, { script, messages: stories }, questions);
	return {
		facts: Object.fromEntries(facts.map(({ id }) => [id, answers[id]?.choice ?? "ungraded"])),
		broken: never.filter(({ id }) => !(answers[id]?.noul < 0.5)).map(({ id }) => id),
	};
}

let saved = { bulletins: {} };
/** One write at a time, so two finished bulletins cannot garble the file. */
let saving = Promise.resolve();
try {
	saved = JSON.parse(await readFile(file, "utf8"));
} catch {
	// The first run.
}
/** Makes and grades one bulletin. Returns false when every other one would fail the same way. */
async function make({ id, language, inbox }) {
	if (!only && !mock && saved.bulletins[id]?.script) {
		console.log(`kept ${id}`);
		return true;
	}
	const start = Date.now();
	let entry;
	try {
		const stories = parseStories(inbox.stories);
		const [ranked, meanings] = await Promise.all([
			rankStories(key, stories),
			addMeanings(key, stories),
		]);
		const script = await writeScript(key, ranked, meanings, language);
		const seconds = (Date.now() - start) / 1000;
		const text = script.map((line) => line.text);
		entry = { language, inbox: inbox.id, seconds, script: text, ...(await grade(text, inbox)) };
	} catch (error) {
		entry = { language, inbox: inbox.id, seconds: (Date.now() - start) / 1000, error: error.message };
	}
	saved.bulletins[id] = entry;
	saved.date = new Date().toISOString().slice(0, 10);
	saving = saving.then(() => writeFile(file, `${JSON.stringify(saved, null, "\t")}\n`));
	await saving;
	console.log(`${id} ${entry.seconds.toFixed(1)} s ${JSON.stringify(entry.facts ?? entry.error)}`);
	return !/credits|key is missing/.test(entry.error ?? "");
}

async function work() {
	for (let job = jobs.shift(); job; job = jobs.shift()) {
		if (!(await make(job))) {
			jobs.length = 0;
		}
	}
}
// Three at a time is quick and stays under Sarvam's limits.
await Promise.all([work(), work(), work()]);
console.log(JSON.stringify(usage, null, "\t"));
process.exit(); // A late draft may still be holding a timer.
