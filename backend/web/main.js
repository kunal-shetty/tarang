import sample from "../../shared/sample-stories.json";

const stories = [...sample];
const MAX_RECORDING_MS = 10_000;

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
const player = new Audio();
/** The bulletin on air, so an old one can never talk over a new one. */
let run = null;

for (const [value, label] of Object.entries(LANGUAGES)) {
	language.add(new Option(label, value));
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

/** Posts JSON, or a recording if `body` has an audio type. */
async function call(path, body, signal) {
	const audioType = body.type?.startsWith?.("audio/") && body.type;
	const response = await fetch(path, {
		method: "POST",
		headers: { "content-type": audioType || "application/json" },
		body: audioType ? body : JSON.stringify(body),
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

async function start(request = "") {
	const current = new AbortController();
	run = current;
	const { signal } = current;
	show("tuning", "Tuning in", "Cancel");
	script.replaceChildren();
	ask.disabled = true;
	tell.disabled = true;
	byId("empty").hidden = true;
	try {
		const response = await call(
			"/bulletin",
			{ language: language.value, stories, request },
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
		ask.disabled = false;
		tell.disabled = false;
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
	const other = button === ask ? tell : ask;
	other.disabled = true;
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
		for (const control of [ask, tell, play]) {
			control.disabled = false;
		}
	}
}

ask.addEventListener("click", () => {
	void listen(ask, "/ask", async ({ heard, language: wanted }) => {
		if (wanted) {
			language.value = wanted;
		}
		play.disabled = false;
		byId("asked").textContent = `You asked: ${heard}`;
		await start(heard);
	});
});

tell.addEventListener("click", () => {
	void listen(tell, "/tell", async ({ text }) => {
		const story = {
			id: `note-${stories.length}`,
			category: "note",
			sender: "You",
			text,
			minutesAgo: 0,
		};
		stories.push(story);
		addToInbox(story);
		show("waiting", `Got it. ${stories.length} stories waiting`, "Play");
	});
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
