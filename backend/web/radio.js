/* The radio itself: on the front page and in the studio. */
import sample from "../../shared/sample-stories.json";
/** A finished bulletin in every language, made by `npm run demo:record`. Playing one is free. */
import saved from "./demo.json";
import { savedAction, showAction } from "./act.js";
import { beginGuide, endGuide, guideOn, guideTo } from "./guide.js";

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
/** Only the front page has this: its Play is a quick cut, and this plays the rest. */
const full = byId("full");
full?.addEventListener("click", () => void start({ again: written }));
byId("guide-stop")?.addEventListener("click", () => {
	endGuide();
	state.run?.abort();
});

export const state = {
	/** The bulletin on air, so an old one can never talk over a new one. */
	run: null,
	recording: false,
	/** True during a live talk, when the big button hangs up instead of pausing. */
	talking: false,
	/** The listener's voice as a WAV. It lives in this tab only and is gone on reload. */
	myVoice: null,
	/** The lines heard last, with their audio, so a clip can be made of them. */
	aired: [],
};
/** The live bulletin that holds the visitor's own message, for hearing the rest of it. */
let written = null;
/** That message. It is kept apart, so the saved demo still fits the other seven. */
let mine = null;
const everyStory = () => (mine ? [...stories, mine] : stories);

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
		void start({ quick: true });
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
	item.dataset.story = story.id;
	const sender = document.createElement("strong");
	sender.textContent = story.sender;
	const text = document.createElement("span");
	text.textContent = `: ${story.text}`;
	item.append(sender, text);
	byId("inbox").append(item);
}

/** Lights up the messages that the line on air came from. */
function markSources(ids) {
	for (const item of byId("inbox").children) {
		item.classList.toggle("now", ids.includes(item.dataset.story));
	}
}

/** The same things in a random order. */
function shuffle(items) {
	const mixed = [...items];
	for (let last = mixed.length - 1; last > 0; last--) {
		const other = Math.floor(Math.random() * (last + 1));
		[mixed[last], mixed[other]] = [mixed[other], mixed[last]];
	}
	return mixed;
}

/** The first few words, cut between two of them. */
function shorten(text, most = 36) {
	return text.length <= most ? text : `${text.slice(0, text.lastIndexOf(" ", most))}…`;
}

/** Drops the messages around Tara, somewhere else on every visit. */
function scatter(messages) {
	const rows = Math.ceil(messages.length / 2);
	for (const [index, { sender, text }] of messages.entries()) {
		const slip = document.createElement("p");
		slip.className = "slip";
		const name = document.createElement("b");
		name.textContent = sender;
		const words = document.createElement("span");
		words.textContent = shorten(text);
		slip.append(name, words);
		// Left and right in turn, so her face stays clear.
		const left = index % 2 === 0;
		const top = ((index >> 1) + Math.random() * 0.35) * (88 / rows);
		slip.style.top = `${top}%`;
		slip.style[left ? "left" : "right"] = `${Math.random() * 9 - 4}%`;
		slip.style.animationDelay = `${-5 * Math.random()}s`;
		slip.style.setProperty("--tilt", `${Math.random() * 14 - 7}deg`);
		slip.style.setProperty("--in", `${left ? 110 : -110}%, ${90 - top * 1.6}%`);
		byId("slips").append(slip);
	}
}

const mixed = shuffle(stories);
scatter(mixed);
for (const story of mixed) {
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
	const used = data?.error?.code === "daily_limit";
	throw Object.assign(
		new Error(
			used
				? "Live turns are used up for today. Play still works"
				: (data?.error?.message ?? "Signal lost. Try again."),
		),
		{ used },
	);
}

const signed = ({ text, language: spoken, expires, signature }) => ({
	text,
	language: spoken,
	expires,
	signature,
});

const sendersOf = ({ sourceIds }) =>
	everyStory().flatMap(({ id, sender }) => (sourceIds.includes(id) ? [sender] : []));

function addLine(line) {
	const item = document.createElement("li");
	const text = document.createElement("div");
	text.textContent = line.text;
	const from = sendersOf(line);
	const source = document.createElement("small");
	source.textContent = from.length ? `From: ${from.join(", ")}` : "";
	item.append(text);
	if (line.english) {
		const english = document.createElement("small");
		english.lang = "en";
		english.textContent = line.english;
		item.append(english);
	}
	item.append(source);
	script.append(item);
	if (line.language === "english" || !line.signature) {
		return item;
	}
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
	item.append(more);
	return item;
}

/** The address of one line's audio, in Tara's voice or the listener's own. */
async function voiceLine(line, signal) {
	if (line.clip) {
		return line.clip;
	}
	if (!state.myVoice) {
		return URL.createObjectURL(await (await call("/speech", signed(line), signal)).blob());
	}
	const form = new FormData();
	form.set("line", JSON.stringify(signed(line)));
	form.set("voice", state.myVoice, "voice.wav");
	return URL.createObjectURL(await (await call("/voice", form, signal)).blob());
}

/** Plays one line to its end. */
function playClip(url, signal, onSound) {
	return new Promise((resolve, reject) => {
		player.onended = () => resolve();
		player.onerror = () => reject(new Error("This audio would not play. Try again."));
		signal.addEventListener(
			"abort",
			() => {
				player.pause();
				reject(signal.reason);
			},
			{ once: true },
		);
		player.src = url;
		player.play().then(onSound, reject);
	});
}

/** The saved bulletin in the chosen language, in the shape the backend answers with. */
function savedBulletin() {
	const { lines, tasks } = saved[language.value];
	return {
		tasks,
		lines: lines.map((line, index) => ({ ...line, clip: `/demo/${language.value}/${index}.mp3` })),
	};
}

/** The visitor's message goes up against these, so it is ranked and always gets a line of its own. */
const RIVALS = ["s2", "s3", "s7"];

/** Saved for the messages everyone sees. Live only when the listener has changed something. */
async function findBulletin({ request, only, again }, signal) {
	if (again) {
		return again;
	}
	if (mine) {
		const rivals = sample.filter(({ id }) => RIVALS.includes(id));
		const body = { language: language.value, stories: [mine, ...rivals] };
		return (await call("/bulletin", body, signal)).json();
	}
	if (!request && !only && !state.myVoice && stories.length === sample.length) {
		return savedBulletin();
	}
	try {
		const body = {
			language: language.value,
			stories: only ? [only] : stories.slice(-MAX_STORIES),
			request,
			brief: only !== null,
		};
		return await (await call("/bulletin", body, signal)).json();
	} catch (error) {
		if (error.used && !request && !only) {
			return savedBulletin();
		}
		throw error;
	}
}

/** Shows what Tara got ready for a task, or a button that asks her to. */
function addHelp(item, story) {
	const ready = savedAction(story);
	if (ready) {
		item.append(showAction(ready, story));
		return;
	}
	const ask = document.createElement("button");
	ask.type = "button";
	ask.textContent = "Do it for me";
	const help = async () => {
		ask.disabled = true;
		ask.textContent = "One moment";
		try {
			const action = await (await call("/act", { story })).json();
			if (!action.reply && !action.event) {
				ask.textContent = "Nothing to send for this one";
				return;
			}
			ask.replaceWith(showAction(action, story));
		} catch (error) {
			ask.disabled = false;
			ask.textContent = error.message;
		}
	};
	ask.addEventListener("click", () => {
		void help();
	});
	item.append(ask);
}

/** One thing to do, with a box to tick and the sender it came from. */
export function addTask(list, { storyId, text, when }) {
	const item = document.createElement("li");
	const label = document.createElement("label");
	const box = document.createElement("input");
	box.type = "checkbox";
	const words = document.createElement("span");
	words.textContent = when ? `${text} (${when})` : text;
	const source = document.createElement("small");
	const story = stories.find(({ id }) => id === storyId);
	source.textContent = `From: ${story?.sender ?? ""}`;
	words.append(source);
	label.append(box, words);
	item.append(label);
	if (story) {
		addHelp(item, story);
	}
	list.append(item);
}

/** The front page shows the point at once: seven messages go in, a few things to do come out. */
function showGist(tasks) {
	const gist = byId("gist");
	if (!gist) {
		return;
	}
	gist.replaceChildren();
	gist.hidden = tasks.length === 0;
	if (gist.hidden) {
		return;
	}
	for (const { storyId, text, when } of tasks.slice(0, 4)) {
		const item = document.createElement("li");
		const sender = document.createElement("b");
		sender.textContent = stories.find((story) => story.id === storyId)?.sender ?? "";
		const time = document.createElement("small");
		time.textContent = when ?? "";
		item.append(sender, text, time);
		gist.append(item);
	}
}

/** Without the guide, the page moves only if what came out is off the screen. */
function revealGist() {
	const box = byId("show-box");
	if (!box) {
		return;
	}
	const { top, bottom } = box.getBoundingClientRect();
	if (top < 0 || bottom > innerHeight + 80) {
		box.scrollIntoView({ block: "center" });
	}
}

/** What listening was worth. */
function showResult(tasks) {
	const count = written ? RIVALS.length + 1 : Math.min(stories.length, MAX_STORIES);
	byId("result-stories").textContent = String(count);
	byId("result-tasks").textContent = String(tasks.length);
	byId("result-tasks").closest("li").hidden = tasks.length === 0;
	byId("needs-list").replaceChildren();
	for (const task of tasks) {
		addTask(byId("needs-list"), task);
	}
	byId("needs").hidden = tasks.length === 0;
	byId("result").hidden = false;
}

export function addStory(category, sender, text) {
	const story = { id: `${category}-${stories.length}`, category, sender, text, minutesAgo: 0 };
	stories.push(story);
	addToInbox(story);
	return story;
}

/** Puts the visitor's message in the list of what she was given, in place of the last one. */
function keepMine(story) {
	mine = story;
	byId("inbox").querySelector('[data-story="yours"]')?.remove();
	if (story) {
		addToInbox(story);
	}
}

/** The lines to play: all of them, the two top stories, or only the visitor's own. */
function cut(lines, quick, own) {
	if (own) {
		return lines.filter(({ sourceIds }) => sourceIds.includes(own.id));
	}
	// Each top story is a line of its own.
	return quick ? lines.filter(({ sourceIds }) => sourceIds.length === 1).slice(0, 2) : lines;
}

/** Forgets the last lines and frees their audio. */
function clearAired() {
	for (const { url } of state.aired) {
		URL.revokeObjectURL(url);
	}
	state.aired = [];
}

/**
 * Plays all the news, a summary of `only` that one story, a `quick` cut of the saved news, or just
 * the line about a visitor's own message, `mine`. `again` is a bulletin that is already written.
 * Returns what went wrong, if anything did.
 */
export async function start({
	request = "",
	only = null,
	quick = false,
	mine: own = null,
	again = null,
	onWritten,
} = {}) {
	state.run?.abort();
	const current = new AbortController();
	state.run = current;
	const { signal } = current;
	endGuide();
	if (quick) {
		beginGuide();
	}
	show("tuning", "Tuning in", "Cancel");
	script.replaceChildren();
	clearAired();
	if (!again) {
		keepMine(own);
		written = null;
	}
	setInputs(false);
	byId("empty").hidden = true;
	byId("result").hidden = true;
	if (full) {
		full.hidden = true;
	}
	try {
		const bulletin = await findBulletin({ request, only, again }, signal);
		const { lines: all, tasks = [] } = bulletin;
		const lines = cut(all, quick, own);
		if (lines.length === 0) {
			throw new Error("No draft matched your message, so Tara left it out. Try again");
		}
		if (own) {
			written = bulletin;
			onWritten?.(bulletin, lines[0]);
		}
		showGist(tasks);
		if (quick) {
			guideTo("gist");
		} else if (!own) {
			revealGist();
		}
		byId("source").textContent = lines[0].clip
			? "Made with Sarvam earlier and saved, so it always plays."
			: "Made live with Sarvam, just now.";
		// Fetch one line ahead: no gaps between lines, and no credits spent on lines never heard.
		let next = voiceLine(lines[0], signal);
		for (const [index, line] of lines.entries()) {
			const url = await next;
			if (index + 1 < lines.length) {
				next = voiceLine(lines[index + 1], signal);
				next.catch(() => {}); // Reported when it is awaited.
			}
			const item = addLine(line);
			item.classList.add("now");
			markSources(line.sourceIds);
			say(line.text);
			if (index > 0 && guideTo("script")) {
				say(""); // Her bubble would cover the script.
			}
			if (line.sourceIds.length > 0) {
				state.aired.push({ text: line.text, from: sendersOf(line).join(", "), url });
			}
			await playClip(url, signal, () => show("air", "On air", "Pause"));
			item.classList.remove("now");
		}
		show(
			"waiting",
			quick ? `7 messages in, ${tasks.length} things to do` : "That was your day",
			"Play again",
		);
		if (!only && !own) {
			showResult(tasks);
		}
		if (full) {
			full.hidden = !quick && !own;
		}
		guideOn();
		return null;
	} catch (error) {
		if (state.run !== current) {
			return null; // Another bulletin has taken over.
		}
		endGuide();
		if (signal.aborted) {
			show("waiting", `${stories.length} messages waiting`, "Play");
			return null;
		}
		// Some browsers block sound that starts a while after the press.
		const blocked = error.name === "NotAllowedError";
		const problem = blocked ? "Your browser held the sound. Press again" : error.message;
		show("problem", problem, "Retry");
		return problem;
	} finally {
		current.abort();
		if (state.run === current) {
			script.querySelector(".now")?.classList.remove("now");
			markSources([]);
			setInputs(true);
			state.run = null;
		}
	}
}

play.addEventListener("click", () => {
	if (!state.run) {
		clearRequest();
		return start({ quick: full !== null });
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
