/* Records the bulletins that the website plays, so its demo costs nothing and never runs out:
     npm run demo:record -- --only hindi   one language
     npm run demo:record -- --yes          every language that is not recorded yet
   This spends Sarvam credits, and needs ffmpeg. To record a language again, name it with --only. */
import { spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const at = (path) => new URL(`../${path}`, import.meta.url);
// The to-do agent's address and id are in the Worker's settings.
const settings = await readFile(at("backend/cloudflare.config.ts"), "utf8");
// A key from another account needs its own copy of the agent: set TODO_AGENT to that one.
process.env.TODO_AGENT ??= /const TODO_AGENT = "([^"]+)"/.exec(settings)[1];
process.env.MANAGED_AGENTS_URL = /MANAGED_AGENTS_URL[^;]*?"(https:[^"]+)"/.exec(settings)[1];
const { addMeanings, parseStories, rankStories, writeScript } = await import(
	"../backend/src/bulletin.ts"
);
const { LANGUAGES } = await import("../backend/src/languages.ts");
const { speak, translate } = await import("../backend/src/sarvam.ts");
const { makeTodo } = await import("../backend/src/todo.ts");

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
const key = process.env.SARVAM_API_KEY;
if (!key) {
	throw new Error("Put SARVAM_API_KEY in backend/.env first.");
}
if (only ? !Object.hasOwn(LANGUAGES, only) : !args.includes("--yes")) {
	throw new Error("Name a language with --only, or add --yes to record them all. It uses credits.");
}

const book = at("backend/web/demo.json");
const saved = JSON.parse(await readFile(book, "utf8").catch(() => "{}"));
const stories = parseStories(
	JSON.parse(await readFile(at("shared/sample-stories.json"), "utf8")),
);

/** Runs ffmpeg or ffprobe and returns what it printed. */
function run(program, options, input) {
	const { status, stdout, stderr } = spawnSync(program, options, { input });
	if (status !== 0) {
		throw new Error(`${program}: ${stderr}`);
	}
	return stdout.toString();
}

async function recordLine(language, folder, index, { text, sourceIds }) {
	const { code } = LANGUAGES[language];
	const clip = fileURLToPath(new URL(`${index}.mp3`, folder));
	const voice = Buffer.from(await (await speak(key, text, code)).arrayBuffer());
	run("ffmpeg", ["-y", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", clip], voice);
	const seconds = Number(
		run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", clip]),
	);
	const line = { text, sourceIds, seconds: Math.round(seconds * 10) / 10 };
	if (language === "english") {
		return line;
	}
	return { ...line, english: await translate(key, text, code, "en-IN") };
}

/** One word in two alphabets is a slip of the model, and sounds like one. */
const GARBLED = /[a-z](?![a-z])[\p{L}\p{M}]|(?![a-z])[\p{L}\p{M}][a-z]/iu;

/** A take for the archive: no garbled words, and every message is in it. */
async function writeTake(ranked, meanings, language) {
	for (let take = 1; take <= 3; take++) {
		const script = await writeScript(key, ranked, meanings, language);
		const told = new Set(script.flatMap(({ sourceIds }) => sourceIds));
		if (told.size === stories.length && !script.some(({ text }) => GARBLED.test(text))) {
			return script;
		}
	}
	throw new Error("No clean take in three tries. Run it again.");
}

async function recordLines(language) {
	const [ranked, meanings] = await Promise.all([
		rankStories(key, stories, ""),
		addMeanings(key, stories),
	]);
	const script = await writeTake(ranked, meanings, language);
	const folder = at(`backend/public/demo/${language}/`);
	await rm(folder, { recursive: true, force: true });
	await mkdir(folder, { recursive: true });
	return Promise.all(script.map((line, index) => recordLine(language, folder, index, line)));
}

async function recordTasks(language) {
	const cleanup = [];
	const tasks = await makeTodo(key, stories, language, (work) => cleanup.push(work));
	await Promise.all(cleanup);
	return tasks;
}

/** Saved after each half, so nothing that was paid for is lost if the next half fails. */
async function record(language) {
	const entry = only ? {} : (saved[language] ?? {});
	for (const [part, make] of [
		["lines", recordLines],
		["tasks", recordTasks],
	]) {
		if (!entry[part]) {
			entry[part] = await make(language);
			saved[language] = entry;
			await writeFile(book, `${JSON.stringify(saved, null, "\t")}\n`);
		}
	}
	console.log(`recorded ${language}`);
}

const waiting = only ? [only] : Object.keys(LANGUAGES);
async function work() {
	for (let language = waiting.shift(); language; language = waiting.shift()) {
		try {
			await record(language);
		} catch (error) {
			process.exitCode = 1;
			console.error(`${language}: ${error.message}`);
		}
	}
}
// Three at a time is quick and stays under Sarvam's limits.
await Promise.all([work(), work(), work()]);
