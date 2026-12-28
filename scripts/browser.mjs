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
async function open(path, viewport = LAPTOP, reducedMotion = "reduce") {
	const context = await browser.newContext({ viewport, reducedMotion });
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

/** Answers the call routes in the browser, so nothing here can ring a phone. */
async function mockCalls(page, results, sent) {
	const answers = {
		"/call": () => ({ ready: true }),
		"/call/draft": () => ({
			opening: "Namaste, main Tara, ek AI. <b>Asha</b> ki taraf se.",
			ask: "Kya aap Sunday ko free hain?",
			signature: "signed",
		}),
		"/call/place": () => ({ call: "call-1" }),
		"/call/result": () => ({ answer: null, quote: null, ...results.shift() }),
	};
	await page.route(/\/call(\/\w+)?$/, async (route) => {
		const { pathname } = new URL(route.request().url());
		sent.push({ pathname, body: route.request().postDataJSON() });
		await route.fulfill({ json: answers[pathname]() });
	});
}

/** Goes from a message to the panel with Tara's words in it. */
async function askForCall(page) {
	await page.fill("#yours-from", "Papa");
	await page.fill("#yours-text", "Call kar");
	await page.click("#yours-send");
	await page.locator("#yours-ready").getByRole("button", { name: "Call for me" }).click();
	const panel = page.getByRole("dialog");
	await panel.getByLabel("Your first name").fill("Asha");
	await panel.getByRole("button", { name: "Show me her words" }).click();
	await panel.getByText("Kya aap Sunday ko free hain?").waitFor();
	return panel;
}

const PHONE_NUMBER = "+910000000000";
async function ring(panel) {
	await panel.getByLabel("Their phone number").fill(PHONE_NUMBER);
	await panel.getByLabel("Call code").fill("mock-code");
	await panel.getByLabel("This person has agreed").check();
	await panel.getByRole("button", { name: "Ring them" }).click();
	await panel.getByText("Ringing…").waitFor();
}

const checks = {
	"The bulletin plays and shows what needs you": async () => {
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
	"A reply uses the visitor's own forms, on the next visit too": async () => {
		const { page, errors, close } = await open("/", PHONE);
		const replyTo = async (forms) => {
			assert.equal(await page.locator("#yours-forms").inputValue(), forms);
			await page.fill("#yours-text", "कल घर आ जाना");
			await page.click("#yours-send");
			const link = page.locator("#yours-ready a", { hasText: "Reply on WhatsApp" });
			return decodeURIComponent(await link.getAttribute("href"));
		};
		assert.match(await replyTo(""), /जाऊँगा/);
		await page.selectOption("#yours-forms", "feminine");
		await page.reload({ waitUntil: "load" });
		assert.match(await replyTo("feminine"), /जाऊँगी/);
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
	"The practice call plays one line at a time": async () => {
		const { page, errors, close } = await open("/", PHONE, "no-preference");
		const lines = page.locator("#practice-lines li");
		const button = page.locator("#practice-play");
		await page.keyboard.press("Escape"); // Opens the curtain.
		await button.focus();
		await page.keyboard.press("Enter");
		assert.equal(await lines.count(), 1);
		await lines.nth(1).waitFor();
		assert.ok((await lines.count()) < 6, "the lines came all at once");
		await page.keyboard.press("Enter"); // "Show it all"
		assert.equal(await lines.count(), 6);
		await lines.last().getByText("agli baar khud phone kare!").waitFor();
		assert.equal(await button.textContent(), "Play it again");
		assert.deepEqual(errors, []);
		await close();
	},
	"The practice call needs no movement": async () => {
		const { page, errors, close } = await open("/");
		await page.click("#practice-play");
		assert.equal(await page.locator("#practice-lines li").count(), 6);
		assert.deepEqual(errors, []);
		await close();
	},
	"Tara rings someone and brings back the answer": async () => {
		const { page, errors, close } = await open("/", PHONE);
		const sent = [];
		const logged = [];
		page.on("console", (message) => logged.push(message.text()));
		const done = { status: "done", answer: "Yes, Sunday works.", quote: "<i>Haan</i>, aa jao!" };
		await mockCalls(page, [{ status: "calling" }, done], sent);
		const panel = await askForCall(page);
		assert.ok(await panel.getByText("<b>Asha</b>").isVisible(), "her words are shown as text");
		await panel.getByLabel("Their phone number").fill(PHONE_NUMBER);
		await panel.getByLabel("Call code").fill("mock-code");
		await panel.getByRole("button", { name: "Ring them" }).click();
		assert.ok(!sent.some(({ pathname }) => pathname === "/call/place"), "rang without consent");
		await ring(panel);
		assert.equal(await panel.locator("input[name=phone]").inputValue(), "");
		await panel.getByText("Yes, Sunday works.").waitFor();
		assert.equal(await panel.locator('[data-part="quote"]').textContent(), done.quote);
		const bodyOf = (path) => sent.find(({ pathname }) => pathname === path).body;
		const { story, caller } = bodyOf("/call/draft");
		assert.deepEqual([story.sender, story.text, caller], ["Papa", "Call kar", "Asha"]);
		assert.deepEqual(bodyOf("/call/place"), {
			phone: PHONE_NUMBER,
			caller: "Asha",
			opening: "Namaste, main Tara, ek AI. <b>Asha</b> ki taraf se.",
			ask: "Kya aap Sunday ko free hain?",
			signature: "signed",
			code: "mock-code",
			agreed: true,
		});
		assert.deepEqual(bodyOf("/call/result"), { call: "call-1" });
		const kept = await page.evaluate(() =>
			JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]),
		);
		assert.ok(!(kept + logged.join("")).includes(PHONE_NUMBER), "the number was kept");
		assert.deepEqual(errors, []);
		await close();
	},
	"A missed call and a failed call are told kindly": async () => {
		const { page, errors, close } = await open("/");
		await mockCalls(page, [{ status: "missed" }, { status: "failed" }], []);
		const panel = await askForCall(page);
		await ring(panel);
		await panel.getByRole("heading", { name: "Nobody picked up" }).waitFor();
		await panel.getByRole("button", { name: "Make another call" }).click();
		await panel.getByRole("button", { name: "Show me her words" }).click();
		await ring(panel);
		await panel.getByRole("heading", { name: "The call did not go through" }).waitFor();
		assert.deepEqual(errors, []);
		await close();
	},
	"A call that is refused says why and can be tried again": async () => {
		const { page, close } = await open("/");
		await mockCalls(page, [], []);
		await page.route("**/call/place", (route) =>
			route.fulfill({ status: 403, json: { error: { code: "bad_code", message: "Wrong code." } } }),
		);
		const panel = await askForCall(page);
		await panel.getByLabel("Their phone number").fill(PHONE_NUMBER);
		await panel.getByLabel("Call code").fill("mock-code");
		await panel.getByLabel("This person has agreed").check();
		await panel.getByRole("button", { name: "Ring them" }).click();
		await panel.getByText("Wrong code.").waitFor();
		assert.ok(await panel.getByRole("button", { name: "Ring them" }).isEnabled());
		await close();
	},
	"No call button when calls are off": async () => {
		const { page, errors, close } = await open("/");
		await page.route("**/call", (route) => route.fulfill({ json: { ready: false } }));
		await page.fill("#yours-text", "Call kar");
		const off = page.waitForResponse("**/call");
		await page.click("#yours-send");
		await off;
		await page.locator("#yours-ready a").first().waitFor();
		assert.equal(await page.getByRole("button", { name: "Call for me" }).count(), 0);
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
