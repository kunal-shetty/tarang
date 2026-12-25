import stories from "../../shared/sample-stories.json";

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
const player = new Audio();
/** The bulletin on air, so an old one can never talk over a new one. */
let run = null;

for (const [value, label] of Object.entries(LANGUAGES)) {
	language.add(new Option(label, value));
}
for (const story of stories) {
	const item = document.createElement("li");
	const sender = document.createElement("strong");
	sender.textContent = story.sender;
	const text = document.createElement("span");
	text.textContent = `: ${story.text}`;
	item.append(sender, text);
	byId("inbox").append(item);
}

function show(state, message, button) {
	radio.dataset.state = state;
	status.textContent = message;
	play.textContent = button;
}

async function call(path, body, signal) {
	const response = await fetch(path, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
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
	const from = stories
		.filter((story) => line.sourceIds.includes(story.id))
		.map((story) => story.sender);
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

async function start() {
	const current = new AbortController();
	run = current;
	const { signal } = current;
	show("tuning", "Tuning in", "Cancel");
	script.replaceChildren();
	byId("empty").hidden = true;
	try {
		const response = await call("/bulletin", { language: language.value, stories }, signal);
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
		if (run === current) {
			run = null;
		}
	}
}

play.addEventListener("click", () => {
	if (!run) {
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
