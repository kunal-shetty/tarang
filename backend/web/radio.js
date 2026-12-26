/* The radio itself: on the front page and in the studio. */
import sample from "../../shared/sample-stories.json";

export const stories = [...sample];
/** The backend accepts this many at once. */
export const MAX_STORIES = 30;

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
export const byId = (id) => document.getElementById(id);
/** The state sits on the whole page, because Tara walks around it. */
const radio = document.documentElement;
const status = byId("status");
const script = byId("script");
export const play = byId("play");
export const language = byId("language");
const player = new Audio();

export const state = {
	/** The bulletin on air, so an old one can never talk over a new one. */
	run: null,
	recording: false,
	/** True during a live talk, when the big button hangs up instead of pausing. */
	talking: false,
	/** The listener's voice as a WAV. It lives in this tab only and is gone on reload. */
	myVoice: null,
};

/** Buttons that must wait while Tara is busy. The studio adds its own. */
export const inputs = [];

export function setInputs(enabled) {
	for (const button of inputs) {
		button.disabled = !enabled;
	}
}

/** The language is kept in the browser, so it is the same on every page. */
const memory = {
	read: () => {
		try {
			return localStorage.getItem("language") ?? "";
		} catch {
			return ""; // Storage can be blocked.
		}
	},
	write: (value) => {
		try {
			localStorage.setItem("language", value);
		} catch {
			// The choice still holds on this page.
		}
	},
};

for (const [value, label] of Object.entries(LANGUAGES)) {
	language.add(new Option(label, value));
	const chip = document.createElement("button");
	chip.type = "button";
	chip.value = value;
	chip.textContent = label;
	chip.addEventListener("click", () => {
		chooseLanguage(value);
		memory.write(value);
	});
	byId("languages")?.append(chip);
}
// Links from Cowork open the radio in a language.
const wanted = [new URLSearchParams(location.search).get("language") ?? "", memory.read()];
chooseLanguage(wanted.find((value) => Object.hasOwn(LANGUAGES, value)) ?? language.value);
language.addEventListener("change", () => {
	chooseLanguage(language.value);
	memory.write(language.value);
});

/** Keeps the dial on the radio and the buttons further down in step. */
export function chooseLanguage(value) {
	language.value = value;
	for (const chip of byId("languages")?.children ?? []) {
		chip.setAttribute("aria-pressed", String(chip.value === value));
	}
}

/** Forgets what the listener last asked for. */
export function clearRequest() {
	byId("asked").textContent = "";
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

/** Puts words in the bubble above Tara. */
function say(words) {
	document.dispatchEvent(new CustomEvent("tara:say", { detail: words }));
}

export function show(state, message, button) {
	radio.dataset.state = state;
	if (state !== "air") {
		say("");
	}
	status.textContent = message;
	play.textContent = button;
}

/** Posts JSON, or `body` as it is if it is a recording, photo or form. */
export async function call(path, body, signal) {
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
	if (!state.myVoice) {
		return (await call("/speech", signed(line), signal)).blob();
	}
	const form = new FormData();
	form.set("line", JSON.stringify(signed(line)));
	form.set("voice", state.myVoice, "voice.wav");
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

export function addStory(category, sender, text) {
	const story = { id: `${category}-${stories.length}`, category, sender, text, minutesAgo: 0 };
	stories.push(story);
	addToInbox(story);
	return story;
}

/** Plays all the news, or a summary of `only` that one story. */
export async function start(request = "", only = null) {
	const current = new AbortController();
	state.run = current;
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
			say(line.text);
			await playClip(blob, signal);
			item.classList.remove("now");
		}
		show("waiting", "That was your day", "Play again");
	} catch (error) {
		if (signal.aborted) {
			show("waiting", `${stories.length} stories waiting`, "Play");
		} else {
			// Some browsers block sound that starts a while after the press.
			const blocked = error.name === "NotAllowedError";
			show(
				"problem",
				blocked ? "Your browser held the sound. Press again" : error.message,
				"Retry",
			);
		}
	} finally {
		current.abort();
		script.querySelector(".now")?.classList.remove("now");
		setInputs(true);
		if (state.run === current) {
			state.run = null;
		}
	}
}

play.addEventListener("click", () => {
	if (!state.run) {
		clearRequest();
		return start();
	}
	if (state.talking || radio.dataset.state === "tuning") {
		return state.run.abort();
	}
	if (player.paused) {
		show("air", "On air", "Pause");
		return player.play();
	}
	player.pause();
	return show("paused", "Paused", "Resume");
});
