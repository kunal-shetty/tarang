/* "Try to fool Tara": change what she says, and see whether Prism lets it on air. */
import sample from "../../shared/sample-stories.json";
/** Lines to try. Those with a `faithful` were scored by Prism earlier: `npm run checks:record`. */
import { storyId, lines } from "./fool.json";
import { byId, call } from "./radio.js";

const story = sample.find(({ id }) => id === storyId);
const said = byId("fool-line");
const send = byId("fool-check");
const verdict = byId("fool-verdict");
const stamp = byId("fool-stamp");
const reason = byId("fool-reason");
const scored = new Map(lines.map(({ text, faithful }) => [text, faithful]));

byId("fool-from").textContent = story.sender;
byId("fool-message").textContent = story.text;
said.value = lines[0].text;

function show(faithful, limit = 0.3) {
	const passed = faithful >= limit;
	verdict.dataset.passed = String(passed);
	stamp.textContent = passed ? "Goes on air" : "Dropped";
	const share = `${Math.round(faithful * 100)}%`;
	reason.textContent = passed
		? `Prism puts this line at ${share} likely to be a faithful report.`
		: `Prism puts this line at ${share} likely to be a faithful report. Under 30%, Tara never says it.`;
	verdict.hidden = false;
}

async function check() {
	const text = said.value.trim();
	if (!text) {
		return;
	}
	verdict.hidden = true;
	const known = scored.get(text);
	if (known !== undefined) {
		show(known);
		return;
	}
	send.disabled = true;
	send.textContent = "Checking";
	try {
		const { faithful } = await (await call("/check", { text, story })).json();
		scored.set(text, faithful);
		show(faithful);
	} catch (error) {
		verdict.dataset.passed = "";
		stamp.textContent = "No answer";
		reason.textContent = error.message;
		verdict.hidden = false;
	} finally {
		send.disabled = false;
		send.textContent = "Check it";
	}
}

for (const { label, text } of lines) {
	const button = document.createElement("button");
	button.type = "button";
	button.textContent = label;
	button.addEventListener("click", () => {
		said.value = text;
		void check();
	});
	byId("fool-lines").append(button);
}
byId("fool-form").addEventListener("submit", (event) => {
	event.preventDefault();
	void check();
});
