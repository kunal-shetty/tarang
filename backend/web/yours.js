/* "Put your own message on air": one message from the visitor, read live by Tara. */
import { micTrouble, record } from "./mic.js";
import { byId, call, inputs, setInputs, start, state } from "./radio.js";

const form = byId("yours-form");
const from = byId("yours-from");
const text = byId("yours-text");
const mic = byId("yours-mic");
const note = byId("yours-note");
const outcome = byId("yours-result");

inputs.push(byId("yours-send"), mic);

const percent = (share) => `${Math.round(share * 100)}%`;

/** Shows the line as soon as it is written, while its voice is still being made. */
function showOutcome({ order, timing }, line, mine) {
	outcome.hidden = false;
	byId("yours-line").textContent = line.text;
	const rank = order.indexOf(mine.id) + 1;
	byId("yours-rank").textContent = `${rank} of ${order.length}`;
	byId("yours-faithful").textContent = percent(line.faithful);
	byId("yours-seconds").textContent = `${((timing.rankMs + timing.writeMs) / 1000).toFixed(1)} s`;
}

async function putOnAir() {
	const mine = {
		id: "yours",
		category: "chat",
		sender: from.value.trim() || "A friend",
		text: text.value.trim(),
		minutesAgo: 0,
	};
	outcome.hidden = true;
	note.textContent = "Prism is ranking it, and two models are writing three drafts.";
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
		if (!state.run && !state.recording) {
			void putOnAir();
		}
	});
}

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
		note.textContent = "Change anything you like, then put it on air.";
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
