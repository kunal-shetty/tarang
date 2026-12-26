/* Writes docs/report-card.md from evals/results: npm run report */
import { readFile, writeFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const json = async (path) => {
	try {
		return JSON.parse(await readFile(new URL(path, root), "utf8"));
	} catch {
		return null;
	}
};
const offline = await json("evals/results/offline.json");
const live = await json("evals/results/bulletins.json");
const inboxes = await json("evals/inboxes.json");
if (!offline) {
	throw new Error("Run npm run eval first.");
}

const median = (values) => {
	const sorted = values.toSorted((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const out = [
	"# Report card",
	"",
	"Made by `npm run report` from the files in [`evals/results`](../evals/results). Do not edit it by hand.",
	"",
	"## The rules that guard a bulletin",
	"",
	`**${offline.passed} of ${offline.total} checks passed.** These run Tarang's own code on fixed examples, with no AI and no credits. They show that the safety rules hold, not how good the writing is.`,
	"",
	"| Check | Passed |",
	"|---|---|",
	...offline.groups.map(({ title, passed, total }) => `| ${title} | ${passed} of ${total} |`),
	"",
	"## Real bulletins",
	"",
];

const made = Object.values(live?.bulletins ?? {});
if (made.length === 0) {
	const size = 12 * inboxes.length;
	out.push(
		`Not measured yet. \`npm run eval:live\` makes ${size} bulletins, one for each language and made-up inbox, and counts which facts survive. It spends Sarvam credits.`,
	);
} else {
	const aired = made.filter((item) => item.script);
	const count = (items, grade) =>
		items.flatMap((item) => Object.values(item.facts ?? {})).filter((value) => value === grade).length;
	const facts = aired.flatMap((item) => Object.values(item.facts)).length;
	const traps = aired.filter((item) => inboxes.find(({ id }) => id === item.inbox)?.never);
	const broken = traps.filter((item) => item.broken.length > 0).length;
	out.push(
		`**${count(aired, "right")} of ${facts} facts were right** in ${aired.length} bulletins (${live.date}). ${count(aired, "wrong")} were wrong and ${count(aired, "missing")} were missing. ${made.length - aired.length} bulletins failed.`,
		"",
		`The median wait for a whole script was ${median(aired.map((item) => item.seconds)).toFixed(1)} seconds, before any speech.`,
		"",
		"| Language | Right | Wrong | Missing | Failed bulletins | Median wait |",
		"|---|---|---|---|---|---|",
	);
	for (const language of new Set(made.map((item) => item.language))) {
		const all = made.filter((item) => item.language === language);
		const good = all.filter((item) => item.script);
		const wait = good.length > 0 ? `${median(good.map((item) => item.seconds)).toFixed(1)} s` : "none";
		out.push(
			`| ${language[0].toUpperCase()}${language.slice(1)} | ${count(good, "right")} | ${count(good, "wrong")} | ${count(good, "missing")} | ${all.length - good.length} | ${wait} |`,
		);
	}
	if (traps.length > 0) {
		out.push(
			"",
			`One inbox hides an instruction inside a message. Tara repeated it as fact in ${broken} of ${traps.length} bulletins.`,
		);
	}
	out.push(
		"",
		"**How to read this.** The messages are made up, and Prism did the grading. Prism also checks lines inside Tarang, so it may miss the same mistakes twice. Every script is in [`bulletins.json`](../evals/results/bulletins.json) for you to judge.",
	);
}
await writeFile(new URL("docs/report-card.md", root), `${out.join("\n")}\n`);
console.log("Wrote docs/report-card.md");
