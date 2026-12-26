/* Draws the video frame by frame in Chrome on the graphics card, and encodes it on the card too.
     node render.mjs still 3,20.5     pictures of those seconds, in build/
     node render.mjs                  the whole video. WORKERS changes the speed */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright-core";

/** Drawn at twice the final rate, then blended in pairs, which gives motion blur. */
const FPS = 120;
const WORKERS = Number(process.env.WORKERS ?? 3);
const TYPES = { js: "text/javascript", html: "text/html", json: "application/json", png: "image/png" };
process.chdir(import.meta.dirname);
mkdirSync("build", { recursive: true });

const server = createServer(async (request, response) => {
	const path = decodeURIComponent(request.url.split("?")[0]).slice(1);
	try {
		const body = await readFile(path.startsWith("shared/") ? `../${path}` : path);
		response.setHeader("content-type", TYPES[path.split(".").pop()] ?? "application/octet-stream");
		response.end(body);
	} catch {
		console.error("Missing", path);
		response.writeHead(404).end();
	}
}).listen(0, "127.0.0.1");
await once(server, "listening");

async function open() {
	const browser = await chromium.launch({
		channel: "chrome",
		args: [
			"--use-angle=d3d11",
			"--ignore-gpu-blocklist",
			"--enable-gpu-rasterization",
			"--force_high_performance_gpu",
			"--force-color-profile=srgb",
		],
	});
	const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
	page.on("pageerror", (error) => console.error(error.message));
	await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
	await page.waitForFunction("window.ready", null, { timeout: 15_000 });
	const session = await page.context().newCDPSession(page);
	const shoot = async (time) => {
		await page.evaluate(
			(t) => seek(t).then(() => new Promise((done) => requestAnimationFrame(done))),
			time,
		);
		const options = { format: "jpeg", quality: 95, optimizeForSpeed: true };
		return Buffer.from((await session.send("Page.captureScreenshot", options)).data, "base64");
	};
	return { browser, page, shoot };
}
async function run(command, args) {
	const child = spawn(command, args, { stdio: ["pipe", "inherit", "inherit"] });
	child.done = once(child, "close").then(([code]) => {
		if (code) {
			throw new Error(`${command} failed: ${code}`);
		}
	});
	return child;
}

if (process.argv[2] === "still") {
	const { browser, shoot } = await open();
	for (const time of process.argv[3].split(",").map(Number)) {
		writeFileSync(`build/still-${time.toFixed(1).padStart(5, "0")}.jpg`, await shoot(time));
	}
	await browser.close();
} else {
	const first = await open();
	const frames = Math.round((await first.page.evaluate("window.length")) * FPS);
	const began = Date.now();
	let drawn = 0;
	const part = async (index) => {
		const { browser, shoot } = index === 0 ? first : await open();
		const encoder = await run("ffmpeg", [
			..."-v error -y -f image2pipe -c:v mjpeg -framerate".split(" "),
			String(FPS),
			..."-i - -vf tmix=frames=2,fps=60,scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p".split(" "),
			..."-c:v h264_nvenc -preset p6 -rc vbr -cq 21 -b:v 0 -g 120 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv".split(" "),
			`build/part${index}.mp4`,
		]);
		const end = Math.floor((frames * (index + 1)) / WORKERS);
		for (let frame = Math.floor((frames * index) / WORKERS); frame < end; frame++) {
			if (!encoder.stdin.write(await shoot(frame / FPS))) {
				await once(encoder.stdin, "drain");
			}
			if (++drawn % 1200 === 0) {
				console.log(`${drawn} of ${frames} frames, ${Math.round((Date.now() - began) / 1000)} s`);
			}
		}
		encoder.stdin.end();
		await encoder.done;
		await browser.close();
	};
	const parts = Array.from({ length: WORKERS }, (_, index) => index);
	await Promise.all(parts.map(part));
	writeFileSync("build/parts.txt", parts.map((index) => `file part${index}.mp4`).join("\n"));
	const join = await run("ffmpeg", [
		..."-v error -y -f concat -i build/parts.txt -i build/sound.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -movflags +faststart -shortest".split(" "),
		"build/tarang-demo.mp4",
	]);
	await join.done;
	console.log("Made demo/build/tarang-demo.mp4");
}
server.close();
