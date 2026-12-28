/* Opens the website in Chrome and uses it as a visitor would: npm run test:browser
   It runs against the pretend Sarvam, so it needs no key and spends nothing.
   With `-- --screenshots` it also takes the pictures in docs/screenshots. */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(new URL("../backend/package.json", import.meta.url))(
	"playwright-core",
);
const base = "http://127.0.0.1:5173";
const PAGES = [
	"/",
	"/judges",
	"/studio",
	"/how-it-works",
	"/radio-days",
	"/get-the-app",
	"/about",
	"/faq",
	"/privacy",
	"/terms",
];
const PHONE = { width: 360, height: 760 };
const LAPTOP = { width: 1280, height: 800 };
const isUp = () =>
	fetch(`${base}/health`).then(
		({ ok }) => ok,
		() => false,
	);

if (await isUp()) {
	// It may be using a real key, and these tests must never spend credits.
	throw new Error("Something is already running on port 5173. Stop it, then try again.");
}
const isWindows = process.platform === "win32";
const server = spawn(process.execPath, ["test/mock-sarvam.mjs"], {
	cwd: fileURLToPath(new URL("../backend", import.meta.url)),
	stdio: "ignore",
	detached: !isWindows,
});
function stop() {
	if (isWindows) {
		spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
	} else {
		process.kill(-server.pid);
	}
}

let browser;
/** A page with no way out to the internet, and a list of what went wrong on it. */
async function open(path, viewport = LAPTOP) {
	const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
	await context.route(
		(url) => url.hostname !== "127.0.0.1" && url.protocol.startsWith("http"),
		(route) => route.fulfill({ body: "" }),
	);
	const page = await context.newPage();
	page.setDefaultTimeout(15_000);
	const errors = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto(base + path, { waitUntil: "load" });
	return { page, errors, close: () => context.close() };
}

const checks = {
	"The demo plays and shows what needs you": async () => {
		const { page, errors, close } = await open("/");
		await page.click("#play");
		await page.locator("#gist li").first().waitFor();
		assert.deepEqual(errors, []);
		await close();
	},
	"A message gets a reply and a calendar entry": async () => {
		const { page, errors, close } = await open("/", PHONE);
		await page.fill("#yours-from", "Asha");
		await page.fill("#yours-text", "Lunch tomorrow at my place?");
		await page.click("#yours-send");
		const reply = page.locator("#yours-ready a", { hasText: "Reply on WhatsApp" });
		assert.match(await reply.getAttribute("href"), /^https:\/\/wa\.me\/\?text=Sample%20reply/);
		const entry = page.locator("#yours-ready a", { hasText: "Add to calendar" });
		assert.match(await entry.getAttribute("href"), /^https:\/\/calendar\.google\.com\//);
		assert.deepEqual(errors, []);
		await close();
	},
	"A true line goes on air and a wrong time is dropped": async () => {
		const { page, errors, close } = await open("/");
		const stamp = page.locator("#fool-stamp");
		await page.click("#fool-check");
		await stamp.filter({ hasText: "Goes on air" }).waitFor();
		// A line nobody has scored yet, so it has to go to the server.
		await page.fill("#fool-line", "Arjun says the client call is now at 9 PM.");
		await page.click("#fool-check");
		await stamp.filter({ hasText: "Dropped" }).waitFor();
		assert.deepEqual(errors, []);
		await close();
	},
};
for (const path of PAGES) {
	checks[`${path} opens cleanly on a phone and a laptop`] = async () => {
		for (const viewport of [PHONE, LAPTOP]) {
			const { page, errors, close } = await open(path, viewport);
			assert.equal(await page.locator("h1").count(), 1, "one main heading");
			const extra = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			assert.ok(extra <= 0, `${extra}px too wide at ${viewport.width}px`);
			assert.deepEqual(errors, []);
			await close();
		}
	};
}

async function takePictures() {
	const folder = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
	await mkdir(folder, { recursive: true });
	const shoot = async (name, path, viewport, prepare) => {
		const { page, close } = await open(path, viewport);
		await page.evaluate(() => document.fonts.ready);
		const target = await prepare?.(page);
		await wait(800);
		await (target ?? page).screenshot({ path: `${folder}${name}.jpg`, quality: 85 });
		await close();
	};
	await Promise.all([
		shoot("home", "/", LAPTOP),
		shoot("phone", "/", PHONE),
		shoot("judges", "/judges", LAPTOP),
		shoot("fool-tara", "/", LAPTOP, async (page) => {
			await page.getByRole("button", { name: "Change the time" }).click();
			await page.locator("#fool-stamp").filter({ hasText: "Dropped" }).waitFor();
			return page.locator("#fool");
		}),
	]);
}

let failed = 0;
try {
	for (let i = 0; i < 120 && !(await isUp()); i++) {
		await wait(500);
	}
	assert.ok(await isUp(), "The website did not start.");
	browser = await chromium.launch({
		channel: "chrome",
		args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"],
	});
	const jobs = Object.entries(checks);
	const work = async () => {
		for (let job = jobs.shift(); job; job = jobs.shift()) {
			const [title, check] = job;
			try {
				await check();
				console.log(`ok   ${title}`);
			} catch (error) {
				failed++;
				console.log(`FAIL ${title}\n     ${error.message}`);
			}
		}
	};
	await Promise.all([work(), work(), work()]);
	if (process.argv.includes("--screenshots")) {
		await takePictures();
	}
} finally {
	await browser?.close();
	stop();
}
process.exitCode = failed ? 1 : 0;
