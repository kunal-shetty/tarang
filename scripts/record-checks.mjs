/* Has Prism score the lines in "Try to fool Tara", so those buttons answer at once and for free:
     npm run checks:record
   This spends a few Sarvam credits: one Prism question for each line. */
import { readFile, writeFile } from "node:fs/promises";

const { checkLine } = await import("../backend/src/bulletin.ts");

const at = (path) => new URL(`../${path}`, import.meta.url);
const file = at("backend/web/fool.json");
const book = JSON.parse(await readFile(file, "utf8"));
const stories = JSON.parse(await readFile(at("shared/sample-stories.json"), "utf8"));
const story = stories.find(({ id }) => id === book.storyId);

for (const line of book.lines) {
	line.faithful = await checkLine(process.env.SARVAM_API_KEY, line.text, story);
	console.log(`${line.label}: ${line.faithful}`);
}
await writeFile(file, `${JSON.stringify(book, null, "\t")}\n`);
