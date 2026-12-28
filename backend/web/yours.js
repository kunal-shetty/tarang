/* "Give her anything": a message, an email or a photo from the visitor. Tara reads it live, and
   gets the reply and the calendar entry ready. */
import { showAction } from "./act.js";
import { micTrouble, record } from "./mic.js";
import { shrink } from "./photo.js";
import { byId, call, inputs, setInputs, start, state } from "./radio.js";

const form = byId("yours-form");
const from = byId("yours-from");
const text = byId("yours-text");
const mic = byId("yours-mic");
const note = byId("yours-note");
const outcome = byId("yours-result");
const told = byId("yours-told");
const photo = byId("yours-photo");
const photoButton = byId("yours-photo-button");
const ready = byId("yours-ready");

inputs.push(byId("yours-send"), mic, photoButton);

/** Browsers without field-sizing need help to show the whole message. */
function fit() {
	if (!CSS.supports("field-sizing", "content")) {
		text.style.height = "auto";
		text.style.height = `${text.scrollHeight + 4}px`;
	}
}
text.addEventListener("input", fit);

const percent = (share) => `${Math.round(share * 100)}%`;

/** Shows the line as soon as it is written, while its voice is still being made. */
function showOutcome({ order, timing }, line, mine) {
	told.hidden = false;
	byId("yours-line").textContent = line.text;
	const rank = order.indexOf(mine.id) + 1;
	byId("yours-rank").textContent = `${rank} of ${order.length}`;
	byId("yours-faithful").textContent = percent(line.faithful);
	byId("yours-seconds").textContent = `${((timing.rankMs + timing.writeMs) / 1000).toFixed(1)} s`;
}

/** Drafted beside the bulletin, and shown even if the bulletin fails. */
async function getItDone(story, turn) {
	ready.replaceChildren();
	let words = "Writing your reply and your calendar entry.";
	const wait = document.createElement("p");
	wait.textContent = words;
	ready.append(wait);
	try {
		const action = await (await call("/act", { story })).json();
		if (turn !== latest) {
			return; // Another message has taken over.
		}
		if (action.reply || action.event) {
			ready.replaceChildren(showAction(action, story));
			return;
		}
		words = "Nothing to answer or to put in your calendar here, so she leaves it alone.";
		ready.append(showAction(action, story)); // A phone call may still be the answer.
	} catch (error) {
		words = error.message;
	}
	if (turn === latest) {
		wait.textContent = words;
	}
}

let latest = 0;
async function putOnAir() {
	const mine = {
		id: "yours",
		category: /^subject:/im.test(text.value) || from.value.includes("@") ? "mail" : "chat",
		sender: from.value.trim() || "A friend",
		text: text.value.trim(),
		minutesAgo: 0,
	};
	told.hidden = true;
	outcome.hidden = false;
	note.textContent = "Prism is ranking it, and two models are writing three drafts.";
	latest += 1;
	void getItDone(mine, latest);
	outcome.scrollIntoView({ block: "nearest", behavior: "smooth" });
	const problem = await start({ mine, onWritten: (...found) => showOutcome(...found, mine) });
	note.textContent = problem ?? "";
}

form.addEventListener("submit", (event) => {
	event.preventDefault();
	if (!state.recording) {
		void putOnAir();
	}
});

for (const sample of byId("yours-samples").children) {
	sample.addEventListener("click", () => {
		from.value = sample.dataset.from;
		text.value = sample.dataset.text;
		fit();
		if (!state.run && !state.recording) {
			void putOnAir();
		}
	});
}

/** Document AI reads the words in a photo or a screenshot. */
async function readPhoto(file) {
	setInputs(false);
	note.textContent = "Reading your photo.";
	try {
		({ text: text.value } = await (await call("/read", await shrink(file))).json());
		fit();
		from.value ||= "Photo";
		note.textContent = "Change anything you like, then give it to her.";
	} catch (error) {
		note.textContent = error.message;
	} finally {
		setInputs(true);
	}
}

photoButton.addEventListener("click", () => photo.click());
photo.addEventListener("change", () => {
	const [file] = photo.files;
	photo.value = ""; // So the same photo can be chosen again.
	if (file && !state.run && !state.recording) {
		void readPhoto(file);
	}
});

/** Dictate writes down what the visitor says. */
async function sayIt() {
	state.recording = true;
	setInputs(false);
	mic.disabled = false;
	note.textContent = "Listening. Say the message, then press Done.";
	try {
		const audio = await record(mic);
		mic.disabled = true;
		note.textContent = "One moment.";
		({ text: text.value } = await (await call("/tell", audio)).json());
		fit();
		note.textContent = "Change anything you like, then give it to her.";
	} catch (error) {
		note.textContent = micTrouble(error);
	} finally {
		state.recording = false;
		setInputs(true);
	}
}

mic.addEventListener("click", () => {
	if (!state.recording && !state.run) {
		void sayIt();
	}
});
