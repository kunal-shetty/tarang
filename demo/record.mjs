/* Records the voices for the demo video. Everything is saved in demo/voice and never recorded twice,
   so running it again costs nothing. New lines cost about ₹2 for every 1,000 characters.
     node --env-file=backend/.env demo/record.mjs          the guide
     node --env-file=backend/.env demo/record.mjs --live   also one real request and to-do list */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const SITE = "https://tarang.kunalshetty567.workers.dev";
const at = (name) => new URL(`voice/${name}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const stories = read("../shared/sample-stories.json");

async function post(url, body, headers = { "content-type": "application/json" }) {
	const response = await fetch(url, {
		method: "POST",
		headers,
		body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
	});
	if (!response.ok) {
		throw new Error(`${url} answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
	}
	return response;
}
const save = async (name, response) =>
	writeFileSync(at(name), Buffer.from(await response.arrayBuffer()));

async function speak(name, text, speaker, language) {
	if (existsSync(at(name))) {
		return 0;
	}
	const response = await post(
		"https://api.sarvam.ai/text-to-speech/stream",
		{
			text,
			language_code: language,
			model: "bulbul:v4-flash",
			speaker,
			speech_sample_rate: 24_000,
			output_audio_codec: "mp3",
			enable_preprocessing: true,
		},
		{ "content-type": "application/json", "api-subscription-key": process.env.SARVAM_API_KEY },
	);
	await save(name, response);
	return text.length;
}

let characters = 0;
for (const [name, text] of Object.entries(read("narration.json"))) {
	characters += await speak(`guide-${name}.mp3`, text, "shubh_en_narration", "en-IN");
}
characters += await speak("request.mp3", "सिर्फ family की खबर सुनाओ", "sunny_hi_reels", "hi-IN");
console.log(`Spoke ${characters} new characters, about ₹${(characters / 500).toFixed(2)}.`);

async function makeList() {
	if (!existsSync(at("todo.json"))) {
		await save("todo.json", await post(`${SITE}/todo`, { language: "english", stories }));
	}
}

async function askTara() {
	if (!existsSync(at("heard.json"))) {
		const request = readFileSync(at("request.webm")) ; // request.mp3, converted with ffmpeg
		await save("heard.json", await post(`${SITE}/ask`, request, { "content-type": "audio/webm" }));
	}
	if (!existsSync(at("asked.json"))) {
		const { heard, language } = read("voice/heard.json");
		const body = { language: language ?? "hinglish", stories, request: heard };
		await save("asked.json", await post(`${SITE}/bulletin`, body));
	}
	await Promise.all(
		read("voice/asked.json").lines.map(async (line, index) => {
			if (!existsSync(at(`asked-${index}.mp3`))) {
				await save(`asked-${index}.mp3`, await post(`${SITE}/speech`, line));
			}
		}),
	);
}

if (process.argv.includes("--live")) {
	// Both are paid for, so one failing must not lose the other's answer.
	const jobs = process.argv.includes("--only-ask") ? [askTara()] : [askTara(), makeList()];
	for (const { reason } of await Promise.allSettled(jobs)) {
		if (reason) {
			console.error(reason.message);
			process.exitCode = 1;
		}
	}
}
