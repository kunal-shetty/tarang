/* The guide: while the bulletin plays, the page scrolls itself to what matters next, with a caption.
   It lets go the moment the listener touches the page. */
const byId = (id) => document.getElementById(id);
/** Only the front page has one. */
const bar = byId("guide");

/** Each stop has a caption and places to show. The first place that fits the screen is used. */
const STOPS = {
	gist: ["7 messages went in. This is what needs you.", "#show-box", "#gist"],
	script: ["Every line comes from one of the messages. Compare them.", "#demo", "#script .now"],
	tasks: ["The replies are written and the calendar is filled in. You only press send.", "#needs"],
	how: ["Three drafts are written, and the most faithful one wins.", ".press", ".chain"],
	proof: ["96 of 96 facts came through right, and nothing is stored.", ".proof"],
	yours: ["Your turn. Give her a message, an email or a photo, and she gets it done.", "#yours"],
};
const NAMES = Object.keys(STOPS);
/** The stops after Tara has finished speaking, each long enough to read. */
const SILENT = ["tasks", "how", "proof", "yours"];
const STAY_MS = 6000;

let guiding = false;
let timer = 0;

/** Marks the place on show, so Tara goes and stands there if it has a perch. */
function mark(place) {
	document.querySelector("[data-guided]")?.removeAttribute("data-guided");
	place?.setAttribute("data-guided", "");
}

export function endGuide() {
	clearTimeout(timer);
	mark(null);
	guiding = false;
	if (bar) {
		bar.hidden = true;
	}
}

export function beginGuide() {
	endGuide();
	guiding = bar !== null;
}

/** Goes to a stop, and says whether the guide is still leading. */
export function guideTo(name) {
	if (!guiding) {
		return false;
	}
	const [caption, ...places] = STOPS[name];
	bar.hidden = false;
	byId("guide-text").textContent = caption;
	byId("guide-step").textContent = `${NAMES.indexOf(name) + 1} of ${NAMES.length}`;
	const room = innerHeight - bar.offsetHeight - 40;
	const found = places.map((place) => document.querySelector(place)).filter(Boolean);
	const fits = found.find((place) => place.offsetHeight <= room);
	const place = fits ?? found.at(-1);
	mark(place);
	place.scrollIntoView({ block: fits ? "center" : "start" });
	return true;
}

/** Shows the rest of the page, one stop at a time. */
export function guideOn([name, ...rest] = SILENT) {
	if (!guiding) {
		return;
	}
	if (!name) {
		endGuide();
		return;
	}
	guideTo(name);
	timer = setTimeout(() => guideOn(rest), STAY_MS);
}

/** These play the bulletin, so using them is not taking over. */
const CONTROLS = "#guide, #play, #roamer, #languages, #full";
function takeOver({ type, target }) {
	const moved = type === "wheel" || type === "touchmove";
	if (guiding && (moved || !target.closest?.(CONTROLS))) {
		endGuide();
	}
}
for (const type of ["wheel", "touchmove", "pointerdown", "keydown"]) {
	addEventListener(type, takeOver, { passive: true });
}
