import sample from "../../shared/sample-stories.json";

const stories = [...sample];
const MAX_RECORDING_MS = 10_000;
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
chooseLanguage(language.value);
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

/** Posts JSON, or `body` as it is if it is a recording or photo. */
async function call(path, body, signal) {
	const mediaType = /^(audio|image)\//.test(body.type) && body.type;
	const response = await fetch(path, {
		method: "POST",
		headers: { "content-type": mediaType || "application/json" },
		body: mediaType ? body : JSON.stringify(body),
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
	for (const button of [ask, tell, showTara]) {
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
		const clip = async (line) => (await call("/speech", signed(line), signal)).blob();
		// Fetch one line ahead: no gaps between lines, and no credits spent on lines never heard.
		let next = clip(lines[0]);
		for (const [index, line] of lines.entries()) {
			const blob = await next;
			if (index + 1 < lines.length) {
				next = clip(lines[index + 1]);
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

/** Records until `button` is pressed again, or for ten seconds. */
async function record(button) {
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
	const timer = setTimeout(stop, MAX_RECORDING_MS);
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

play.addEventListener("click", () => {
	if (!run) {
		byId("asked").textContent = "";
		return start();
	}
	if (radio.dataset.state === "tuning") {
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
