/* The practice call: a made-up conversation that shows what "Call for me" does. It is written by
   hand, needs no server and costs nothing. */
import { moves } from "./site.js";

/** Who speaks, the words, and what they mean. */
const LINES = [
	[
		"Tara",
		"Namaste, main Tara, ek AI. Aapke bete Kunal ki taraf se call kar rahi hoon. Woh theek hai, bas busy hai.",
		"Hello, I am Tara, an AI. I am calling for your son Kunal. He is fine, just busy.",
	],
	["Mummy", "AI ko time hai, mere bete ko nahi?", "The AI has time, but my son does not?"],
	[
		"Tara",
		"Point toh sahi hai. Woh Sunday ko lunch pe ghar aa jaye?",
		"Fair point. Can he come home for lunch on Sunday?",
	],
	[
		"Mummy",
		"Haan, aa jaye. Rajma bana dungi. Par agli baar khud phone kare!",
		"Yes, he can come. I will make rajma. But next time he should ring me himself!",
	],
	[
		"Tara",
		"Yeh main bilkul aise hi bata dungi. Namaste!",
		"I will tell him exactly that. Goodbye!",
	],
];
const [, , , [, QUOTE]] = LINES;

const button = document.getElementById("practice-play");
const talk = document.getElementById("practice-talk");
const list = document.getElementById("practice-lines");
let timer = 0;

function make(tag, text, lang) {
	const element = document.createElement(tag);
	element.textContent = text;
	if (lang) {
		element.lang = lang;
	}
	return element;
}

function bubble([who, words, meaning]) {
	const item = document.createElement("li");
	item.className = who === "Tara" ? "hers" : "theirs";
	item.append(make("b", who), make("p", words, "hi-Latn"), make("small", meaning, "en"));
	return item;
}

function resultCard() {
	const item = document.createElement("li");
	item.className = "outcome";
	item.append(
		make("b", "What Tara brings back"),
		make("p", "Lunch on Sunday is on, and there will be rajma."),
		make("small", "Mummy’s exact words"),
		make("blockquote", QUOTE, "hi-Latn"),
	);
	return item;
}

/** Long enough to read the line before the next one. */
const pauseFor = ([, words, meaning]) => 900 + (words.length + meaning.length) * 22;

function showFrom(index) {
	const line = LINES[index];
	list.append(line ? bubble(line) : resultCard());
	talk.scrollTop = talk.scrollHeight;
	if (line) {
		timer = setTimeout(() => showFrom(index + 1), pauseFor(line));
	} else {
		finish();
	}
}

function finish() {
	clearTimeout(timer);
	timer = 0;
	button.textContent = "Play it again";
}

/** Everything at once, for those who press again or ask for less movement. */
function showAll() {
	list.append(...LINES.slice(list.children.length).map(bubble), resultCard());
	finish();
}

button.addEventListener("click", () => {
	if (timer) {
		showAll();
		return;
	}
	document.getElementById("practice-empty").hidden = true;
	list.replaceChildren();
	talk.scrollTop = 0;
	if (moves()) {
		button.textContent = "Show it all";
		talk.scrollIntoView({ block: "nearest" });
		showFrom(0);
	} else {
		showAll();
	}
});
