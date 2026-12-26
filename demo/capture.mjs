/* Photographs the real website in every state the video shows. Saved answers are replayed, so
   nothing reaches Sarvam. SITE=http://localhost:5173 photographs a local copy instead. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const SITE = process.env.SITE ?? "https://tarang.kunalshetty567.workers.dev";
const here = (path) => new URL(path, import.meta.url);
const saved = (name) => readFileSync(here(`voice/${name}.json`), "utf8");
mkdirSync(here("shots/"), { recursive: true });

const browser = await chromium.launch({
	channel: "chrome",
	args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
const page = await browser.newPage({
	viewport: { width: 1280, height: 800 },
	deviceScaleFactor: 2,
	reducedMotion: "reduce",
});
page.setDefaultTimeout(8000);
let bulletin = "hinglish";
const replay = {
	"/bulletin": () => saved(bulletin),
	"/ask": () => saved("heard"),
	"/todo": () => saved("todo"),
	"/speech": () => readFileSync(here("voice/hinglish-0.mp3")),
};
await page.route("**/*", async (route) => {
	const request = route.request();
	if (request.method() !== "POST") {
		return route.continue();
	}
	const answer = replay[new URL(request.url()).pathname];
	return answer ? route.fulfill({ body: answer() }) : route.abort(); // Nothing paid gets out.
});
await page.addInitScript(() => {
	// Each line stays on air until the camera has seen it.
	HTMLMediaElement.prototype.play = function () {
		globalThis.nextLine = () => this.onended();
		return Promise.resolve();
	};
});
await page.goto(SITE);
await page.locator("#talk").waitFor();
await page.evaluate(() => document.fonts.ready);

const boxes = {};
const shot = async (name, selector) => {
	const target = selector ? page.locator(selector) : page;
	await target.screenshot({ path: `shots/${name}.png` });
};
/** Where things are inside `inside`, in CSS pixels. */
const measure = (inside, selector) =>
	page.evaluate(
		([a, b]) => {
			const base = a ? document.querySelector(a).getBoundingClientRect() : { x: 0, y: 0 };
			return [...document.querySelectorAll(b)].map((item) => {
				const { x, y, width, height } = item.getBoundingClientRect();
				return [x - base.x, y - base.y, width, height].map(Math.round);
			});
		},
		[inside, selector],
	);
const SCRIPT = "#demo > section:first-child";
const INBOX = "#demo > section:last-child";
const onAir = (count) =>
	page.waitForFunction((n) => document.querySelectorAll("#script li").length === n, count);

await page.evaluate(() => {
	const top = document.querySelector(".hero").getBoundingClientRect().top;
	scrollTo({ top: top - 20, behavior: "instant" });
});
await shot("home");
for (const id of ["play", "ask", "tell", "todo", "talk", "voice", "show"]) {
	[boxes[id]] = await measure(null, `#${id}`);
}
await shot("inbox", INBOX);
boxes.inbox = await measure(INBOX, "#inbox li");
[boxes.inboxPanel] = await measure(INBOX, INBOX);

async function playAll(name) {
	const { lines } = JSON.parse(saved(name));
	for (const index of lines.keys()) {
		await onAir(index + 1);
		await shot(`${name}-${index}`, SCRIPT);
		boxes[`${name}-${index}`] = [
			(await measure(SCRIPT, "#script li.now"))[0],
			(await measure(SCRIPT, SCRIPT))[0],
		];
		await page.evaluate(() => nextLine());
	}
	await page.getByRole("button", { name: "Play again" }).waitFor();
}
await page.evaluate(() => document.querySelector("#play").click());
await playAll("hinglish");

await page.evaluate(() => document.querySelector("#ask").click());
await page.getByText("Listening", { exact: true }).waitFor();
await shot("listening", "#radio");
bulletin = "asked";
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector("#ask").click());
await playAll("asked");

await page.evaluate(() => document.querySelector("#todo").click());
await page.locator("#todo-box").waitFor();
await shot("todo", "#todo-box");
boxes.tasks = await measure("#todo-box", "#tasks li");
[boxes.todoPanel] = await measure("#todo-box", "#todo-box");

await page.evaluate(() => document.querySelector("#voice").click());
await shot("voice", "#voice-box");
writeFileSync(here("shots/boxes.json"), `${JSON.stringify(boxes)}\n`);
await browser.close();
console.log("Photographed", SITE);
