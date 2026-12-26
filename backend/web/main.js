import sample from "../../shared/sample-stories.json";

const stories = [...sample];
const MAX_RECORDING_MS = 10_000;
/** Sarvam copies a voice from 5 to 15 seconds of speech, at 16,000 samples a second. */
const MAX_VOICE_MS = 14_000;
const MIN_VOICE_MS = 5000;
const VOICE_RATE = 16_000;
/** A live talk costs credits by the minute. */
const MAX_TALK_MS = 3 * 60_000;
/** The backend accepts this many at once. */
const MAX_STORIES = 30;

const LANGUAGES = {
	hinglish: "Hinglish",
	hindi: "हिन्दी",
	marathi: "मराठी",
	english: "English",
	gujarati: "ગુજરાતી",
	bengali: "বাংলা",
	tamil: "தமிழ்",
	telugu: "తెలుగు",
	kannada: "ಕನ್ನಡ",
	malayalam: "മലയാളം",
	punjabi: "ਪੰਜਾਬੀ",
	odia: "ଓଡ଼ିଆ",
};
const byId = (id) => document.getElementById(id);
const radio = byId("radio");
const status = byId("status");
const play = byId("play");
const language = byId("language");
const script = byId("script");
const ask = byId("ask");
const tell = byId("tell");
const showTara = byId("show");
const photo = byId("photo");
const talk = byId("talk");
const todo = byId("todo");
const voice = byId("voice");
const voiceBox = byId("voice-box");
const voiceConsent = byId("voice-consent");
const voiceRecord = byId("voice-record");
/** The listener's voice as a WAV. It lives in this tab only and is gone on reload. */
let myVoice = null;
/** Where Tara's voice agent is, once the backend says there is one. */
let agentIds = null;
/** Large enough for small print, small enough to send quickly. */
const MAX_PHOTO_SIDE = 2000;
const player = new Audio();
/** The bulletin on air, so an old one can never talk over a new one. */
let run = null;

for (const [value, label] of Object.entries(LANGUAGES)) {
	language.add(new Option(label, value));
	const chip = document.createElement("button");
	chip.type = "button";
	chip.value = value;
	chip.textContent = label;
	chip.addEventListener("click", () => chooseLanguage(value));
	byId("languages").append(chip);
}
// Links from Cowork open the radio in a language.
const asked = new URLSearchParams(location.search).get("language") ?? "";
chooseLanguage(Object.hasOwn(LANGUAGES, asked) ? asked : language.value);
language.addEventListener("change", () => chooseLanguage(language.value));

/** Keeps the dial on the radio and the buttons further down in step. */
function chooseLanguage(value) {
	language.value = value;
	for (const chip of byId("languages").children) {
		chip.setAttribute("aria-pressed", String(chip.value === value));
	}
}

function addToInbox(story) {
	const item = document.createElement("li");
	const sender = document.createElement("strong");
	sender.textContent = story.sender;
	const text = document.createElement("span");
	text.textContent = `: ${story.text}`;
	item.append(sender, text);
	byId("inbox").append(item);
}

for (const story of stories) {
	addToInbox(story);
}

function show(state, message, button) {
	radio.dataset.state = state;
	status.textContent = message;
	play.textContent = button;
}

/** Posts JSON, or `body` as it is if it is a recording, photo or form. */
async function call(path, body, signal) {
	const isForm = Object.prototype.toString.call(body) === "[object FormData]";
	const mediaType = /^(audio|image)\//.test(body.type) && body.type;
	const response = await fetch(path, {
		method: "POST",
		// The browser writes a form's own content type, with its boundary.
		headers: isForm ? {} : { "content-type": mediaType || "application/json" },
		body: isForm || mediaType ? body : JSON.stringify(body),
		signal,
	});
	if (response.ok) {
		return response;
	}
	const data = await response.json().catch(() => null);
	throw new Error(data?.error?.message ?? "Signal lost. Try again.");
}

const signed = ({ text, language: spoken, expires, signature }) => ({
	text,
	language: spoken,
	expires,
	signature,
});

function addLine(line) {
	const item = document.createElement("li");
	const text = document.createElement("div");
	text.textContent = line.text;
	const from = stories.flatMap((story) =>
		line.sourceIds.includes(story.id) ? [story.sender] : [],
	);
	const source = document.createElement("small");
	source.textContent = from.length ? `From: ${from.join(", ")}` : "";
	const more = document.createElement("button");
	more.type = "button";
	more.textContent = "Show in English";
	const reveal = async () => {
		more.disabled = true;
		try {
			const { english, roman } = await (await call("/caption", signed(line))).json();
			const caption = document.createElement("small");
			caption.textContent = `${roman} (${english})`;
			more.replaceWith(caption);
		} catch (error) {
			more.disabled = false;
			more.textContent = error.message;
		}
	};
	more.addEventListener("click", () => {
		void reveal();
	});
	item.append(text, source);
	if (line.language !== "english") {
		item.append(more);
	}
	script.append(item);
	return item;
}

/** The audio of one line, in Tara's voice or the listener's own. */
async function voiceLine(line, signal) {
	if (!myVoice) {
		return (await call("/speech", signed(line), signal)).blob();
	}
	const form = new FormData();
	form.set("line", JSON.stringify(signed(line)));
	form.set("voice", myVoice, "voice.wav");
	return (await call("/voice", form, signal)).blob();
}

function playClip(blob, signal) {
	return new Promise((resolve, reject) => {
		const url = URL.createObjectURL(blob);
		const done = (settle, value) => {
			URL.revokeObjectURL(url);
			settle(value);
		};
		player.onended = () => done(resolve);
		player.onerror = () => done(reject, new Error("This audio would not play. Try again."));
		signal.addEventListener("abort", () => done(reject, signal.reason), { once: true });
		player.src = url;
		player.play().catch((/** @type {unknown} */ error) => done(reject, error));
	});
}

function setInputs(enabled) {
	for (const button of [ask, tell, showTara, todo, talk, voice]) {
		button.disabled = !enabled;
	}
}

function addStory(category, sender, text) {
	const story = { id: `${category}-${stories.length}`, category, sender, text, minutesAgo: 0 };
	stories.push(story);
	addToInbox(story);
	return story;
}

/** Plays all the news, or a summary of `only` that one story. */
async function start(request = "", only = null) {
	const current = new AbortController();
	run = current;
	const { signal } = current;
	show("tuning", "Tuning in", "Cancel");
	script.replaceChildren();
	setInputs(false);
	byId("empty").hidden = true;
	try {
		const response = await call(
			"/bulletin",
			{
				language: language.value,
				stories: only ? [only] : stories.slice(-MAX_STORIES),
				request,
				brief: only !== null,
			},
			signal,
		);
		const { lines } = await response.json();
		// Fetch one line ahead: no gaps between lines, and no credits spent on lines never heard.
		let next = voiceLine(lines[0], signal);
		for (const [index, line] of lines.entries()) {
			const blob = await next;
			if (index + 1 < lines.length) {
				next = voiceLine(lines[index + 1], signal);
				next.catch(() => {}); // Reported when it is awaited.
			}
			show("air", "On air", "Pause");
			const item = addLine(line);
			item.classList.add("now");
			await playClip(blob, signal);
			item.classList.remove("now");
		}
		show("waiting", "That was your day", "Play again");
	} catch (error) {
		if (signal.aborted) {
			show("waiting", `${stories.length} stories waiting`, "Play");
		} else {
			show("problem", error.message, "Retry");
		}
	} finally {
		current.abort();
		setInputs(true);
		if (run === current) {
			run = null;
		}
	}
}

function addTask({ storyId, text, when }) {
	const item = document.createElement("li");
	const label = document.createElement("label");
	const box = document.createElement("input");
	box.type = "checkbox";
	const words = document.createElement("span");
	words.textContent = when ? `${text} (${when})` : text;
	const source = document.createElement("small");
	source.textContent = `From: ${stories.find((story) => story.id === storyId)?.sender ?? ""}`;
	words.append(source);
	label.append(box, words);
	item.append(label);
	byId("tasks").append(item);
}

/** Asks the to-do agent what the news needs the listener to do. */
async function makeList() {
	const current = new AbortController();
	run = current;
	const { signal } = current;
	show("tuning", "Making your list", "Cancel");
	setInputs(false);
	try {
		const body = { language: language.value, stories: stories.slice(-MAX_STORIES) };
		const { tasks } = await (await call("/todo", body, signal)).json();
		byId("tasks").replaceChildren();
		for (const task of tasks) {
			addTask(task);
		}
		byId("todo-box").hidden = tasks.length === 0;
		if (tasks.length === 0) {
			show("waiting", "Nothing to do. Enjoy your day", "Play");
			return;
		}
		show("waiting", tasks.length === 1 ? "1 thing to do" : `${tasks.length} things to do`, "Play");
		byId("todo-box").scrollIntoView({ block: "nearest" });
	} catch (error) {
		if (signal.aborted) {
			show("waiting", `${stories.length} stories waiting`, "Play");
		} else {
			show("problem", error.message, "Play");
		}
	} finally {
		setInputs(true);
		if (run === current) {
			run = null;
		}
	}
}

todo.addEventListener("click", () => {
	if (!run && !recording) {
		void makeList();
	}
});

/** Records until `button` is pressed again, or for `limit` milliseconds. */
async function record(button, limit = MAX_RECORDING_MS) {
	const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 48_000 });
	const chunks = [];
	recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
	const stopped = new Promise((resolve) => {
		recorder.addEventListener("stop", resolve, { once: true });
	});
	const stop = () => {
		if (recorder.state !== "inactive") {
			recorder.stop();
		}
	};
	const label = button.textContent;
	button.textContent = "Done";
	button.addEventListener("click", stop, { once: true });
	const timer = setTimeout(stop, limit);
	recorder.start();
	await stopped;
	clearTimeout(timer);
	button.removeEventListener("click", stop);
	button.textContent = label;
	for (const track of stream.getTracks()) {
		track.stop();
	}
	return new Blob(chunks, { type: recorder.mimeType });
}

let recording = false;

/** Sends what the listener says to `path` and hands the answer to `onAnswer`. */
async function listen(button, path, onAnswer) {
	if (recording || run) {
		return;
	}
	recording = true;
	setInputs(false);
	button.disabled = false;
	play.disabled = true;
	show("listening", "Listening", "Play");
	try {
		const audio = await record(button);
		button.disabled = true;
		show("tuning", "One moment", "Play");
		const answer = await (await call(path, audio)).json();
		recording = false;
		await onAnswer(answer);
	} catch (error) {
		const blocked = error.name === "NotAllowedError" || error.name === "NotFoundError";
		show("problem", blocked ? "Tara needs the microphone for this" : error.message, "Play");
	} finally {
		recording = false;
		setInputs(true);
		play.disabled = false;
	}
}

ask.addEventListener("click", () => {
	void listen(ask, "/ask", async ({ heard, language: wanted }) => {
		if (wanted) {
			chooseLanguage(wanted);
		}
		play.disabled = false;
		byId("asked").textContent = `You asked: ${heard}`;
		await start(heard);
	});
});

tell.addEventListener("click", () => {
	void listen(tell, "/tell", async ({ text }) => {
		addStory("note", "You", text);
		show("waiting", `Got it. ${stories.length} stories waiting`, "Play");
	});
});

async function shrink(file) {
	const image = await createImageBitmap(file);
	const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(image.width * scale);
	canvas.height = Math.round(image.height * scale);
	canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve) => {
		canvas.toBlob(resolve, "image/jpeg", 0.85);
	});
}

/** Reads a photo, sums it up at once and keeps it for the next bulletin. */
async function readPhoto(file) {
	setInputs(false);
	play.disabled = true;
	byId("asked").textContent = "";
	show("tuning", "Reading your photo", "Play");
	try {
		const image = await shrink(file).catch(() => {
			throw new Error("Tara could not open that photo.");
		});
		const { text } = await (await call("/read", image)).json();
		play.disabled = false;
		await start("", addStory("photo", "Photo", text));
	} catch (error) {
		show("problem", error.message, "Play");
	} finally {
		setInputs(true);
		play.disabled = false;
	}
}

showTara.addEventListener("click", () => photo.click());
photo.addEventListener("change", () => {
	const [file] = photo.files;
	photo.value = ""; // So the same photo can be chosen again.
	if (file && !run && !recording) {
		void readPhoto(file);
	}
});

/** Mono 16-bit WAV, because voice cloning does not take what browsers record. */
async function toWav(recorded) {
	const context = new OfflineAudioContext(1, 1, VOICE_RATE);
	const samples = (await context.decodeAudioData(await recorded.arrayBuffer())).getChannelData(0);
	const wav = new DataView(new ArrayBuffer(44 + samples.length * 2));
	const word = (at, text) => {
		for (const [index, char] of [...text].entries()) {
			wav.setUint8(at + index, char.charCodeAt(0));
		}
	};
	word(0, "RIFF");
	wav.setUint32(4, 36 + samples.length * 2, true);
	word(8, "WAVEfmt ");
	wav.setUint32(16, 16, true);
	wav.setUint16(20, 1, true);
	wav.setUint16(22, 1, true);
	wav.setUint32(24, VOICE_RATE, true);
	wav.setUint32(28, VOICE_RATE * 2, true);
	wav.setUint16(32, 2, true);
	wav.setUint16(34, 16, true);
	word(36, "data");
	wav.setUint32(40, samples.length * 2, true);
	for (const [index, sample] of samples.entries()) {
		wav.setInt16(44 + index * 2, Math.max(-1, Math.min(1, sample)) * 32_767, true);
	}
	return {
		blob: new Blob([wav], { type: "audio/wav" }),
		ms: (samples.length / VOICE_RATE) * 1000,
	};
}

function chooseVoice(wav) {
	myVoice = wav;
	voice.textContent = wav ? "Back to Tara’s voice" : "Hear it in my voice";
}

voice.addEventListener("click", () => {
	if (myVoice) {
		chooseVoice(null);
		return;
	}
	byId("voice-status").textContent = "";
	voiceConsent.checked = false;
	voiceRecord.disabled = true;
	voiceBox.showModal();
});
voiceConsent.addEventListener("change", () => {
	voiceRecord.disabled = !voiceConsent.checked;
});
// Closing the box while it records would leave the microphone on.
voiceBox.addEventListener("cancel", (event) => {
	if (recording) {
		event.preventDefault();
	}
});
byId("voice-close").addEventListener("click", () => voiceBox.close());

async function recordVoice() {
	const note = byId("voice-status");
	recording = true;
	byId("voice-close").disabled = true;
	voiceConsent.disabled = true;
	note.textContent = "Recording. Read the lines aloud, then press Done.";
	try {
		const { blob, ms } = await toWav(await record(voiceRecord, MAX_VOICE_MS));
		if (ms < MIN_VOICE_MS) {
			note.textContent = "That was too short. Read all the lines.";
			return;
		}
		chooseVoice(blob);
		voiceBox.close();
		show("waiting", "Press Play to hear your own voice", "Play");
	} catch (error) {
		note.textContent =
			error.name === "NotAllowedError" || error.name === "NotFoundError"
				? "Tara needs the microphone for this."
				: "That recording did not work. Try again.";
	} finally {
		recording = false;
		byId("voice-close").disabled = false;
		voiceConsent.disabled = false;
	}
}
voiceRecord.addEventListener("click", () => {
	if (!recording) {
		void recordVoice();
	}
});

/** What the agent is told: the same stories, as plain lines. */
const newsForAgent = () =>
	stories
		.slice(-MAX_STORIES)
		.map(({ sender, text, minutesAgo }) => `${sender} (${minutesAgo} minutes ago): ${text}`)
		.join("\n");

function addSpoken(role, content) {
	const item = document.createElement("li");
	item.textContent = `${role === "user" ? "You" : "Tara"}: ${content}`;
	script.append(item);
}

/** A live conversation with Tara's voice agent, until either side hangs up. */
async function talkLive() {
	const current = new AbortController();
	run = current;
	const { signal } = current;
	const hungUp = new Promise((resolve) => {
		signal.addEventListener("abort", resolve, { once: true });
	});
	show("tuning", "Calling Tara", "Cancel");
	script.replaceChildren();
	byId("empty").hidden = true;
	byId("asked").textContent = "";
	setInputs(false);
	let agent = null;
	let answered = false;
	let timer = 0;
	try {
		const { AgentState, BrowserAudioInterface, ConversationAgent, InteractionType } =
			await import("@sarvam/voice-agents-sdk/browser");
		const spoken = language.value === "hinglish" ? "hindi" : language.value;
		agent = new ConversationAgent({
			apiKey: "", // The backend adds the real one.
			baseUrl: `${location.origin}/talk/`,
			platform: "browser",
			audioInterface: new BrowserAudioInterface(),
			config: {
				org_id: agentIds.org,
				workspace_id: agentIds.workspace,
				app_id: agentIds.app,
				user_identifier_type: "custom",
				user_identifier: crypto.randomUUID(),
				interaction_type: InteractionType.CALL,
				input_sample_rate: 16_000,
				output_sample_rate: 22_050,
				initial_language_name: spoken[0].toUpperCase() + spoken.slice(1),
				agent_variables: { news: newsForAgent() },
			},
			transcriptCallback: async ({ role, content }) => addSpoken(role, content),
			stateCallback: (state) => {
				if (!signal.aborted && state === AgentState.CONNECTED) {
					answered = true;
					show("air", "Live with Tara", "Hang up");
				}
			},
		});
		await agent.start();
		timer = setTimeout(() => current.abort(), MAX_TALK_MS);
		await Promise.race([agent.waitForDisconnect(), hungUp]);
		if (!answered && !signal.aborted) {
			throw new Error("No answer");
		}
		show("waiting", "Tara hung up. Talk soon", "Play");
	} catch (error) {
		const blocked = error.name === "NotAllowedError" || error.name === "NotFoundError";
		show(
			"problem",
			blocked ? "Tara needs the microphone for this" : "Tara cannot take calls right now",
			"Play",
		);
	} finally {
		clearTimeout(timer);
		current.abort();
		await agent?.stop().catch(() => {}); // Also turns the microphone off.
		talking = false;
		setInputs(true);
		if (run === current) {
			run = null;
		}
	}
}

/** True during a live talk, when the big button hangs up instead of pausing. */
let talking = false;

talk.addEventListener("click", () => {
	if (!run && !recording) {
		talking = true;
		void talkLive();
	}
});

async function findAgent() {
	const response = await fetch("/talk");
	const { ready, ...ids } = await response.json();
	if (ready) {
		agentIds = ids;
		talk.hidden = false;
	}
}
findAgent().catch(() => {}); // Without an answer the button just stays hidden.

play.addEventListener("click", () => {
	if (!run) {
		byId("asked").textContent = "";
		return start();
	}
	if (talking || radio.dataset.state === "tuning") {
		return run.abort();
	}
	if (player.paused) {
		show("air", "On air", "Pause");
		return player.play();
	}
	player.pause();
	return show("paused", "Paused", "Resume");
});

byId("hear").addEventListener("click", () => {
	radio.scrollIntoView({ block: "center" });
	if (!run && !recording && !play.disabled) {
		play.click();
	}
});
