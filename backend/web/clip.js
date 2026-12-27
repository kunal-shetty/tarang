/* "Make a clip to share": films Tara reading the last lines, as a tall video for a phone.
   The film is made in the browser, so nothing is uploaded and no credits are spent. */
import drawing from "./parts/tara.html?raw";
import { byId, state } from "./radio.js";

const WIDTH = 720;
const HEIGHT = 1280;
const MAX_LINES = 4;
const GAP_S = 0.35;
const END_S = 2;
const INK = "#2b1d14";
const FPS = 30;
const RATE = 48_000;

const box = byId("clip-box");
const canvas = byId("clip-screen");
const video = byId("clip-video");
const pen = canvas.getContext("2d");
const note = byId("clip-note");
const save = byId("clip-save");
const share = byId("clip-share");
let stop = null;
let film = null;

/** Her drawing without its mouth, which moves with the sound. */
function loadTara() {
	const svg = new DOMParser().parseFromString(drawing, "text/html").querySelector("svg");
	svg.querySelector(".mouth").remove();
	svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
	svg.setAttribute("width", "840");
	svg.setAttribute("height", "800");
	const image = new Image();
	image.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`;
	return image.decode().then(() => image);
}

/** The words of a line, broken to fit the card. */
function wrap(text, width) {
	const rows = [""];
	for (const word of text.split(/\s+/)) {
		const longer = `${rows.at(-1)} ${word}`.trim();
		if (pen.measureText(longer).width > width && rows.at(-1)) {
			rows.push(word);
		} else {
			rows[rows.length - 1] = longer;
		}
	}
	return rows;
}

function drawText(text, y, font, colour) {
	pen.font = font;
	pen.fillStyle = colour;
	pen.textAlign = "center";
	pen.fillText(text, WIDTH / 2, y);
}

function drawTara(tara, loudness, time) {
	const size = 400;
	const scale = size / 84;
	pen.save();
	pen.translate(WIDTH / 2, 500 + Math.sin(time * 2.4) * 6);
	pen.rotate(Math.sin(time * 2.4) * 0.03);
	pen.translate(-size / 2, -size * 0.476);
	pen.drawImage(tara, 0, 0, size, (size * 80) / 84);
	pen.scale(scale, scale);
	pen.translate(42, 59); // Her mouth, in the drawing's own units.
	pen.scale(1, 0.25 + Math.min(1, loudness * 5));
	pen.fillStyle = "#8f2c1b";
	pen.beginPath();
	pen.ellipse(0, 0, 9, 8, 0, 0, Math.PI);
	pen.fill();
	pen.restore();
}

/** Long lines are shown a few rows at a time, in step with her voice. */
function drawCaption({ text, from }, progress) {
	pen.fillStyle = "#fff7e6";
	pen.fillRect(48, 770, WIDTH - 96, 350);
	pen.lineWidth = 5;
	pen.strokeStyle = INK;
	pen.strokeRect(48, 770, WIDTH - 96, 350);
	pen.font = '38px "Tiro Devanagari Hindi", "Noto Sans", sans-serif';
	const rows = wrap(text, WIDTH - 160);
	const pages = Math.ceil(rows.length / 4);
	const page = Math.min(pages - 1, Math.floor(progress * pages));
	for (const [index, row] of rows.slice(page * 4, page * 4 + 4).entries()) {
		drawText(row, 838 + index * 56, pen.font, INK);
	}
	if (from) {
		drawText(`From: ${from}`, 1090, '600 30px "Khand", sans-serif', "#a83621");
	}
}

function draw(tara, line, progress, loudness, time) {
	pen.fillStyle = "#f6ead2";
	pen.fillRect(0, 0, WIDTH, HEIGHT);
	pen.save();
	pen.translate(WIDTH / 2, 500);
	pen.rotate(time * 0.05);
	for (let ray = 0; ray < 24; ray++) {
		pen.fillStyle = ray % 2 ? "#ffd98f" : "#f3b84e";
		pen.beginPath();
		pen.moveTo(0, 0);
		pen.arc(0, 0, 330, (ray * Math.PI) / 12, ((ray + 1) * Math.PI) / 12);
		pen.fill();
	}
	pen.restore();
	drawText("तरंग Tarang", 120, '72px "Rozha One", serif', "#c8452d");
	drawTara(tara, loudness, time);
	if (line) {
		drawCaption(line, progress);
	} else {
		drawText("Your day, on air.", 930, '76px "Rozha One", serif', INK);
		drawText("Hear yours", 1010, '600 40px "Khand", sans-serif', "#a83621");
	}
	drawText(location.host, 1210, '600 32px "Khand", sans-serif', INK);
}

/** The lines one after another, and the finished sound of them all. */
async function mixSound() {
	const decoder = new OfflineAudioContext(1, 1, RATE);
	const lines = await Promise.all(
		state.aired.slice(0, MAX_LINES).map(async ({ text, from, url }) => {
			const bytes = await (await fetch(url)).arrayBuffer();
			return { text, from, voice: await decoder.decodeAudioData(bytes) };
		}),
	);
	let end = GAP_S;
	for (const line of lines) {
		line.startsAt = end;
		end += line.voice.duration + GAP_S;
	}
	const seconds = end + END_S;
	const mixer = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
	for (const { voice, startsAt } of lines) {
		const source = mixer.createBufferSource();
		source.buffer = voice;
		source.connect(mixer.destination);
		source.start(startsAt);
	}
	return { lines, end, seconds, sound: await mixer.startRendering() };
}

/** How loud the sound is during one frame, from 0 to 1. */
function loudnessAt(samples, time) {
	const from = Math.floor(time * RATE);
	const part = samples.subarray(from, from + RATE / FPS);
	return Math.sqrt(part.reduce((sum, value) => sum + value * value, 0) / (part.length || 1));
}

/** Draws every frame and packs them with the sound into an MP4, faster than it plays. */
async function makeFilm(signal) {
	const [film, tara, { lines, end, seconds, sound }] = await Promise.all([
		import("mediabunny"),
		loadTara(),
		mixSound(),
		document.fonts.ready,
	]);
	const target = new film.BufferTarget();
	const output = new film.Output({ format: new film.Mp4OutputFormat(), target });
	const picture = new film.CanvasSource(canvas, { codec: "avc", bitrate: 2_500_000 });
	const voice = await film.getFirstEncodableAudioCodec(["aac", "opus"], {
		numberOfChannels: 1,
		sampleRate: RATE,
	});
	const speech = new film.AudioBufferSource({ codec: voice, bitrate: 96_000 });
	output.addVideoTrack(picture, { frameRate: FPS });
	output.addAudioTrack(speech);
	await output.start();
	const samples = sound.getChannelData(0);
	const frames = Math.floor(seconds * FPS);
	const sending = speech.add(sound);
	for (let frame = 0; frame < frames; frame++) {
		if (signal.aborted) {
			await output.cancel();
			signal.throwIfAborted();
		}
		const now = frame / FPS;
		const line = now < end ? (lines.findLast((item) => now >= item.startsAt) ?? lines[0]) : null;
		const progress = line ? Math.max(0, now - line.startsAt) / line.voice.duration : 0;
		draw(tara, line, progress, loudnessAt(samples, now), now);
		note.textContent = `Filming. ${Math.round((frame / frames) * 100)}%`;
		// Waits when the encoder falls behind, which also lets the page breathe.
		await picture.add(now, 1 / FPS);
	}
	await sending;
	await output.finalize();
	return new File([target.buffer], "tarang.mp4", { type: "video/mp4" });
}

/** Swaps the drawing for the finished video, or back again. */
function showFilm(file) {
	URL.revokeObjectURL(video.src);
	video.hidden = file === null;
	canvas.hidden = file !== null;
	if (file) {
		video.src = URL.createObjectURL(file);
	} else {
		video.removeAttribute("src");
	}
}

async function open() {
	state.run?.abort();
	const current = new AbortController();
	stop = current;
	film = null;
	save.hidden = true;
	share.hidden = true;
	note.textContent = "Getting ready.";
	box.showModal();
	showFilm(null);
	try {
		film = await makeFilm(current.signal);
		showFilm(film);
		note.textContent = "Your clip is ready.";
		save.hidden = false;
		share.hidden = !navigator.canShare?.({ files: [film] });
	} catch {
		if (!current.signal.aborted) {
			note.textContent = "This browser could not make the clip. Try Chrome or Edge.";
		}
	}
}

for (const button of document.querySelectorAll("[data-clip]")) {
	button.addEventListener("click", () => void open());
}
box.addEventListener("close", () => {
	stop?.abort();
	video.pause();
});
byId("clip-close").addEventListener("click", () => box.close());
save.addEventListener("click", () => {
	const link = document.createElement("a");
	link.href = video.src;
	link.download = film.name;
	link.click();
});
share.addEventListener("click", () => {
	// Closing the share sheet is not an error.
	navigator.share({ files: [film], title: "Tarang" }).catch(() => {});
});
