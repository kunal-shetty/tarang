/* Tara walks around the page. A perch is a place where she may stand. She travels from perch to
   perch with the scroll wheel, hops onto the nearest when it stops, wanders along it, and can
   be picked up with a mouse. */
import { moves } from "./site.js";

const root = document.documentElement;
const roamer = document.getElementById("roamer");
const hello = roamer.querySelector(".hello");
const bubble = roamer.querySelector(".bubble");
const tara = roamer.querySelector(".tara");
/** The Play button, on pages that have a radio. */
const play = document.getElementById("play");
if (play) {
	hello.setAttribute("aria-label", "Play or pause Tara");
	hello.classList.add("plays");
}
// She can also stand on the line above a heading.
for (const head of document.querySelectorAll("main .head")) {
	if (!head.closest("section")?.previousElementSibling?.matches(".floor")) {
		const ledge = document.createElement("div");
		ledge.className = "perch ledge";
		ledge.dataset.size = "96";
		head.append(ledge);
	}
}
const perches = [...document.querySelectorAll(".perch")];
/** Her height for a width of 1, from the drawing. */
const TALL = 80 / 84;
const GREETINGS = ["Namaste!", "Wheee!", "Careful, I’m vintage.", "Tune in?", "That tickles."];

let home = null;
/** Where she stands along each perch, from 0 to 1. */
const shares = new Map();
let at = { x: 0, y: 0 };
let trip = null;
let held = false;
let quiet = 0;
let greeting = 0;

/** A perch's place on the page, ignoring any animation it is in. */
function place(perch) {
	let left = 0;
	let top = 0;
	for (let node = perch; node; node = node.offsetParent) {
		left += node.offsetLeft;
		top += node.offsetTop;
	}
	const { offsetWidth: width, offsetHeight: height } = perch;
	// Room to stroll, except where she has to stand still.
	const share = "stay" in perch.dataset ? 0.9 : 0.62;
	const size = Math.min(Number(perch.dataset.size), width * share, height / TALL);
	return { left, top, width, height, size };
}

function spot(perch, share) {
	const { left, top, width, height, size } = place(perch);
	return { x: left + (width - size) * share, y: top + height - size * TALL, size };
}

function stand({ x, y }, lean = 0) {
	at = { x, y };
	roamer.style.transform = `translate(${x}px, ${y}px) rotate(${lean}deg)`;
	const middle = x + roamer.offsetWidth / 2;
	bubble.dataset.side = middle < 190 ? "left" : middle > root.clientWidth - 190 ? "right" : "";
}

function shareOf(perch) {
	if (!shares.has(perch)) {
		const fixed = "stay" in perch.dataset || perch.offsetWidth < 340;
		shares.set(perch, fixed ? 0.5 : 0.15 + Math.random() * 0.7);
	}
	return shares.get(perch);
}

/** Stops her where she is, even in the middle of a jump. */
function halt() {
	if (trip) {
		const { m41, m42 } = new DOMMatrix(getComputedStyle(roamer).transform);
		trip.cancel();
		trip = null;
		stand({ x: m41, y: m42 });
	}
	roamer.classList.remove("walking");
}

function say(words, forMs = 3800) {
	clearTimeout(quiet);
	roamer.classList.toggle("speaking", words !== "");
	if (words) {
		bubble.textContent = words;
	}
	if (words && forMs) {
		quiet = setTimeout(() => say(""), forMs);
	}
}

async function travel(to, frames, options) {
	halt();
	const journey = roamer.animate(frames, options);
	trip = journey;
	try {
		await journey.finished;
	} catch {
		return false; // Another trip took over.
	}
	trip = null;
	stand(to);
	roamer.classList.remove("walking");
	return true;
}

async function leap(to) {
	halt();
	roamer.classList.add("aside"); // In the air she must not catch clicks.
	// If she is far off the screen, she comes in from its edge.
	const from = {
		x: at.x,
		y: Math.max(scrollY - 260, Math.min(at.y, scrollY + innerHeight + 40)),
	};
	const far = Math.hypot(to.x - from.x, to.y - from.y);
	const height = Math.min(130, 16 + far * 0.2);
	const spin = Math.sign(to.x - from.x || 1) * Math.min(14, far / 40);
	const frames = Array.from({ length: 25 }, (_, step) => {
		const t = step / 24;
		const x = from.x + (to.x - from.x) * t;
		const y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * height;
		return { transform: `translate(${x}px, ${y}px) rotate(${Math.sin(Math.PI * t) * spin}deg)` };
	});
	const there = await travel(to, frames, {
		duration: Math.min(620, 280 + far * 0.5),
		easing: "ease-out",
	});
	if (there) {
		roamer.classList.toggle("aside", !home);
	}
	return there;
}

function land() {
	hello.classList.remove("land");
	void hello.offsetWidth; // Restarts the squash.
	hello.classList.add("land");
}

/** Out of the way, for when no perch is on the screen. */
function corner() {
	const size = 64;
	return {
		x: root.clientWidth - size - 4,
		y: scrollY + innerHeight - size * TALL - 14,
		size,
	};
}

const inView = ({ y, size }) =>
	y + size * TALL * 0.6 > scrollY && y + size * TALL * 0.4 < scrollY + innerHeight;

async function moveTo(perch) {
	const there = spot(perch, shareOf(perch));
	const seen = inView(there);
	const to = seen ? there : corner();
	const arrived = seen && perch !== home;
	home = seen ? perch : null;
	roamer.style.setProperty("--size", `${to.size}px`);
	if (!roamer.classList.contains("here")) {
		stand({ x: to.x, y: scrollY - 300 });
		roamer.classList.add("here");
	}
	if (!moves()) {
		halt();
		stand(to);
		roamer.classList.toggle("aside", !seen);
		return;
	}
	const chatty = arrived && root.dataset.state !== "air";
	if (chatty) {
		say("");
	}
	if (await leap(to)) {
		land();
		if (chatty) {
			say(perch.dataset.say ?? "");
		}
	}
}

/** The perch the guide is showing, or else the one nearest the middle of the screen. */
function nearest() {
	const shown = document.querySelector("[data-guided] .perch");
	if (shown) {
		return shown;
	}
	const middle = scrollY + innerHeight * 0.52;
	const away = (perch) => {
		const { top, height } = place(perch);
		return Math.abs(top + height / 2 - middle);
	};
	return perches.reduce((best, perch) => (away(perch) < away(best) ? perch : best));
}

function follow() {
	if (!held) {
		void moveTo(nearest());
	}
}

/** The way down the page: every perch in order, measured when a ride begins. */
let route = null;
function plan() {
	const stops = perches.map((perch) => {
		const { top, height } = place(perch);
		return { ...spot(perch, shareOf(perch)), middle: top + height / 2 };
	});
	return stops.toSorted((a, b) => a.middle - b.middle);
}

/** Where she belongs while the page is moving: on the way between two perches, in view. */
function onTheWay() {
	const middle = scrollY + innerHeight * 0.52;
	const next = route.findIndex((stop) => stop.middle > middle);
	if (next < 1) {
		const end = next === 0 ? route[0] : route.at(-1);
		return inView(end) ? end : corner();
	}
	const [from, to] = [route[next - 1], route[next]];
	const part = (middle - from.middle) / (to.middle - from.middle);
	const eased = part * part * (3 - 2 * part);
	const between = (key) => from[key] + (to[key] - from[key]) * eased;
	const size = between("size");
	const y = Math.max(
		scrollY + 24,
		Math.min(between("y"), scrollY + innerHeight - size * TALL - 16),
	);
	return { x: between("x"), y, size };
}

let riding = 0;
let lastFrame = 0;
let width = 0;
function ride(now) {
	const goal = onTheWay();
	const pull = 1 - Math.exp(-Math.min(now - lastFrame, 50) / 55);
	lastFrame = now;
	width += (goal.size - width) * pull;
	const x = at.x + (goal.x - at.x) * pull;
	const y = at.y + (goal.y - at.y) * pull;
	const lean = Math.max(-12, Math.min(12, (x - at.x) * 0.8));
	roamer.style.setProperty("--size", `${width}px`);
	// However fast the page goes, she keeps up with it.
	const lowest = scrollY + innerHeight - width * TALL * 0.7;
	stand({ x, y: Math.max(scrollY - width * 0.2, Math.min(y, lowest)) }, lean);
	riding = requestAnimationFrame(ride);
}

function arrive() {
	cancelAnimationFrame(riding);
	riding = 0;
	route = null;
	roamer.classList.remove("riding");
	follow();
}

let settle = 0;
function onScroll() {
	clearTimeout(settle);
	settle = setTimeout(arrive, 90);
	if (!riding && !held && moves()) {
		width = roamer.offsetWidth;
		halt();
		route = plan();
		roamer.classList.add("riding");
		lastFrame = performance.now();
		riding = requestAnimationFrame(ride);
	}
}

/** Every few seconds she strolls to another spot, unless she is busy. */
function wander() {
	const busy = ["air", "tuning", "listening"].includes(root.dataset.state);
	const seen = at.y > scrollY - 200 && at.y < scrollY + innerHeight;
	if (home && !trip && !riding && !held && !busy && seen && !document.hidden && moves()) {
		const share = "stay" in home.dataset ? 0.5 : Math.random();
		const to = spot(home, share);
		const steps = Math.abs(to.x - at.x);
		if (steps > 24) {
			shares.set(home, share);
			if (Math.random() < 0.3) {
				void leap(to).then((there) => there && land());
			} else {
				const frames = [at, to].map(({ x, y }) => ({ transform: `translate(${x}px, ${y}px)` }));
				void travel(to, frames, { duration: Math.max(700, steps * 9), easing: "linear" });
				roamer.classList.add("walking");
			}
		}
	}
	setTimeout(wander, 2400 + Math.random() * 2600);
}

/** The page changed shape, so her perch may have moved. */
function replace() {
	if (riding) {
		route = plan();
	} else if (!home && roamer.classList.contains("here")) {
		follow();
	} else if (home && !held && home.offsetWidth) {
		halt();
		const to = spot(home, shareOf(home));
		roamer.style.setProperty("--size", `${to.size}px`);
		stand(to);
		roamer.classList.remove("aside"); // The jump this cut short would have done it.
	}
}

/** Her eyes follow the pointer, a little. */
let looking = 0;
function look({ clientX, clientY }) {
	if (looking || !moves()) {
		return;
	}
	looking = requestAnimationFrame(() => {
		looking = 0;
		const box = tara.getBoundingClientRect();
		const x = clientX - (box.left + box.width / 2);
		const y = clientY - (box.top + box.height * 0.6);
		const far = Math.max(Math.hypot(x, y), 160);
		tara.style.setProperty("--look-x", `${(x / far) * 3}px`);
		tara.style.setProperty("--look-y", `${(y / far) * 2.4}px`);
	});
}

let grab = null;
hello.addEventListener("pointerdown", (event) => {
	if (event.pointerType === "mouse" && event.button === 0) {
		halt();
		grab = {
			x: event.pageX - at.x,
			y: event.pageY - at.y,
			startX: event.pageX,
			startY: event.pageY,
		};
		hello.setPointerCapture(event.pointerId);
	}
});
hello.addEventListener("pointermove", ({ pageX, pageY }) => {
	if (grab && (held || Math.hypot(pageX - grab.startX, pageY - grab.startY) > 6)) {
		if (!held) {
			held = true;
			roamer.classList.add("held");
			say("Put me down gently!");
		}
		stand({ x: pageX - grab.x, y: pageY - grab.y });
	}
});
let dropped = false;
function drop() {
	grab = null;
	if (held) {
		held = false;
		dropped = true;
		roamer.classList.remove("held");
		home = null;
		follow();
	}
}
hello.addEventListener("pointerup", drop);
hello.addEventListener("pointercancel", drop);
hello.addEventListener("click", () => {
	if (dropped) {
		dropped = false; // That was the end of a drag, not a hello.
		return;
	}
	hello.classList.remove("hop", "land");
	void hello.offsetWidth; // Starts the hop again if she is still in the air.
	hello.classList.add("hop");
	if (play) {
		play.click(); // Where there is a radio, she is its biggest button.
	} else {
		say(GREETINGS[greeting++ % GREETINGS.length]);
	}
});
hello.addEventListener("animationend", ({ animationName }) => {
	if (animationName === "hop" || animationName === "land") {
		hello.classList.remove(animationName);
	}
});
document.addEventListener("tara:say", ({ detail }) => say(detail, 0));

if (perches.length > 0) {
	const wait = root.classList.contains("show") ? 2300 : 150;
	setTimeout(() => {
		follow();
		addEventListener("scroll", onScroll, { passive: true });
		addEventListener("resize", replace);
		new ResizeObserver(replace).observe(document.body);
		setTimeout(wander, 5200);
	}, wait);
	addEventListener("pointermove", look, { passive: true });
}
