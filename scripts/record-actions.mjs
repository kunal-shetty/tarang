/* Gets the replies and calendar entries of the demo ready, so they show at once and for free:
     npm run actions:record                  every message
     npm run actions:record -- --only s2     one of them again
   This spends a few Sarvam credits: one draft and one check for each message. */
import { readFile, writeFile } from "node:fs/promises";

const { getReady } = await import("../backend/src/act.ts");

const at = (path) => new URL(`../${path}`, import.meta.url);
const stories = JSON.parse(await readFile(at("shared/sample-stories.json"), "utf8"));
const file = at("backend/web/actions.json");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;
const saved = only ? JSON.parse(await readFile(file, "utf8")) : {};
const made = await Promise.all(
	stories.filter(({ id }) => !only || id === only).map(async (story) => [story.id, await getReady(process.env.SARVAM_API_KEY, story)]),
);
const useful = made.filter(([, { reply, event }]) => reply || event);
const actions = { ...saved, ...Object.fromEntries(useful) };
await writeFile(file, `${JSON.stringify(actions, null, "\t")}\n`);
console.log(JSON.stringify(actions, null, "\t"));
