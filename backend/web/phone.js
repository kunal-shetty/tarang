/* "Call for me": Tara rings the sender, says the words the visitor has seen, and brings back the
   answer. Nothing rings until "Ring them" is pressed. The number is sent once, in the body of
   that request, and is then wiped from the page. */
import { call } from "./post.js";

const POLL_MS = 4000;
const MAX_WAIT_MS = 5 * 60_000;
/** One lost request should not end the wait. */
const MAX_MISSES = 3;
const NOTHING_RINGS = "Nothing rings until you press “Ring them”.";

/** Asked once a page. If it fails, the next message asks again. */
let asked = null;
async function askIfReady() {
	try {
		const response = await fetch("/call");
		const { ready } = await response.json();
		return ready === true;
	} catch {
		asked = null;
		return false;
	}
}

const wait = (ms) =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

/** Asks how the call went until it is over. Null if there is still no answer after 5 minutes. */
async function waitForAnswer(id, isWanted) {
	const end = Date.now() + MAX_WAIT_MS;
	let misses = 0;
	while (Date.now() + POLL_MS <= end && isWanted()) {
		await wait(POLL_MS);
		try {
			const signal = AbortSignal.timeout(Math.max(1, Math.min(15_000, end - Date.now())));
			const result = await (await call("/call/result", { call: id }, signal)).json();
			if (result.status !== "calling") {
				return result;
			}
			misses = 0;
		} catch (error) {
			misses += 1;
			if (misses === MAX_MISSES) {
				throw error;
			}
		}
	}
	return null;
}

/** What to tell the visitor when it is over: a heading and a sentence. */
function outcomeOf(result, name) {
	if (!result) {
		return ["No news yet", `Five minutes have passed. Check with ${name} yourself.`];
	}
	if (result.status === "done") {
		return ["They answered", result.answer || "They picked up, but gave no clear answer."];
	}
	if (result.status === "missed") {
		return ["Nobody picked up", "They may be busy. Try again later, or send a message."];
	}
	return ["The call did not go through", "Check the number and try again, or ring them yourself."];
}

/** Stops a form from being used while its answer is on the way. */
function lock(form, locked) {
	for (const field of form.elements) {
		field.disabled = locked;
	}
}

/** The panel for one message. It remembers where it was if it is closed and opened again. */
function makePanel(story, note, button) {
	const panel = document
		.getElementById("call-template")
		.content.cloneNode(true)
		.querySelector("dialog");
	const part = (name) => panel.querySelector(`[data-part="${name}"]`);
	const nameForm = part("name");
	const words = part("words");
	const status = part("status");
	const result = part("result");
	const { caller } = nameForm.elements;
	const { phone, code, agreed } = words.elements;
	let draft = null;

	part("title").textContent = `Call ${story.sender} for me`;
	const tell = (text) => {
		status.textContent = text;
	};
	const begin = () => {
		draft = null;
		nameForm.hidden = false;
		words.hidden = true;
		result.hidden = true;
		tell("");
	};

	async function writeWords() {
		const name = caller.value.trim();
		if (!name) {
			caller.value = "";
			caller.reportValidity();
			return;
		}
		lock(nameForm, true);
		tell("Writing what Tara will say.");
		try {
			const { opening, ask, signature } = await (
				await call("/call/draft", { story, caller: name })
			).json();
			draft = { caller: name, opening, ask, signature };
			part("opening").textContent = opening;
			part("ask").textContent = ask;
			nameForm.hidden = true;
			words.hidden = false;
			tell("");
			part("words-title").focus();
		} catch (error) {
			tell(error.message);
		} finally {
			lock(nameForm, false);
		}
	}

	/** Shown in the panel, and beside the message in case the panel was closed. */
	function showEnd(heading, text, quote) {
		tell("");
		part("heading").textContent = heading;
		part("answer").textContent = text;
		part("said").hidden = !quote;
		part("quote").textContent = quote ?? "";
		result.hidden = false;
		note.textContent = `${heading}. ${text}`;
		button.textContent = "See the call";
	}

	async function ring() {
		lock(words, true);
		tell("Placing the call.");
		let id;
		try {
			({ call: id } = await (
				await call("/call/place", {
					...draft,
					phone: phone.value.trim(),
					code: code.value.trim(),
					agreed: true,
				})
			).json());
		} catch (error) {
			// Without an answer from the server, nobody knows whether the phone is ringing.
			const lost = error.name === "TypeError";
			tell(
				lost ? "The signal dropped. Check with them first, as it may still ring." : error.message,
			);
			lock(words, false);
			return;
		}
		words.reset();
		lock(words, false);
		words.hidden = true;
		tell("Ringing…");
		status.focus();
		note.textContent = "Ringing…";
		button.textContent = "See the call";
		try {
			const end = await waitForAnswer(id, () => panel.open || note.isConnected);
			showEnd(...outcomeOf(end, story.sender), end?.status === "done" ? end.quote : null);
		} catch (error) {
			showEnd("Tara lost track of the call", error.message, null);
		}
	}

	nameForm.addEventListener("submit", (event) => {
		event.preventDefault();
		void writeWords();
	});
	words.addEventListener("submit", (event) => {
		event.preventDefault();
		if (agreed.checked) {
			void ring();
		}
	});
	part("back").addEventListener("click", () => {
		begin();
		caller.focus();
	});
	part("again").addEventListener("click", () => {
		begin();
		note.textContent = NOTHING_RINGS;
		button.textContent = "Call for me";
		caller.focus();
	});
	part("close").addEventListener("click", () => panel.close());
	document.body.append(panel);
	return panel;
}

/** Adds the button to what Tara got ready, but only if this site can place calls. */
export async function offerCall(box, story) {
	asked ??= askIfReady();
	if (!(await asked)) {
		return;
	}
	const item = document.createElement("div");
	const label = document.createElement("b");
	label.textContent = "A phone call";
	const note = document.createElement("p");
	note.setAttribute("aria-live", "polite");
	note.textContent = NOTHING_RINGS;
	const buttons = document.createElement("div");
	buttons.className = "do";
	const button = document.createElement("button");
	button.type = "button";
	button.textContent = "Call for me";
	let panel = null;
	button.addEventListener("click", () => {
		panel ??= makePanel(story, note, button);
		panel.showModal();
	});
	buttons.append(button);
	item.append(label, note, buttons);
	box.append(item);
}
