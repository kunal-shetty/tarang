/* Small things every page shares: the date, Tara's manners, the turning paper and copying. */
const byId = (id) => document.getElementById(id);
const root = document.documentElement;

byId("today").textContent = new Date().toLocaleDateString("en-IN", {
	weekday: "long",
	day: "numeric",
	month: "long",
	year: "numeric",
});

/** Remembers a choice, if the browser allows it. */
function remember(key, value) {
	try {
		if (value === undefined) {
			return localStorage.getItem(key);
		}
		localStorage.setItem(key, value);
	} catch {
		// Storage can be blocked. The choice then lasts until the next page.
	}
	return null;
}

const still = byId("still");
function setStill(on) {
	root.toggleAttribute("data-still", on);
	still.setAttribute("aria-pressed", String(on));
}
setStill(remember("still") === "yes");
still.addEventListener("click", () => {
	const on = !root.hasAttribute("data-still");
	setStill(on);
	remember("still", on ? "yes" : "no");
});

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const moves = () => !calm.matches && !root.hasAttribute("data-still");

/** The address of another page of this site, if that is where a link goes. */
function otherPage(target) {
	const link = target.closest?.("a[href]");
	const elsewhere = !link || link.origin !== location.origin || link.pathname === location.pathname;
	return elsewhere ? null : link.href;
}

const fetched = new Set();
document.addEventListener("pointerover", ({ target }) => {
	const page = otherPage(target);
	if (page && !fetched.has(page)) {
		fetched.add(page);
		const hint = document.createElement("link");
		hint.rel = "prefetch";
		hint.href = page;
		document.head.append(hint);
	}
});

/** Moving to another page turns the paper, unless movement is off. */
const TURN_MS = 480;
document.addEventListener("click", (event) => {
	const page = otherPage(event.target);
	const plain = event.button === 0 && !(event.ctrlKey || event.metaKey || event.shiftKey);
	if (!page || !plain || event.altKey || event.defaultPrevented || !moves()) {
		return;
	}
	event.preventDefault();
	root.style.setProperty("--middle", `${scrollY + innerHeight / 2}px`);
	root.classList.add("turning");
	setTimeout(() => location.assign(page), TURN_MS);
});
// The Back button can bring a page back exactly as it was left.
addEventListener("pageshow", () => root.classList.remove("turning"));

/** Tara's eyes follow the pointer, a little. */
const taras = [...document.querySelectorAll(".tara")];
let looking = 0;
addEventListener(
	"pointermove",
	({ clientX, clientY }) => {
		if (looking || !moves()) {
			return;
		}
		looking = requestAnimationFrame(() => {
			looking = 0;
			for (const tara of taras) {
				const box = tara.getBoundingClientRect();
				const x = clientX - (box.left + box.width / 2);
				const y = clientY - (box.top + box.height * 0.6);
				const far = Math.max(Math.hypot(x, y), 160);
				tara.style.setProperty("--look-x", `${(x / far) * 3}px`);
				tara.style.setProperty("--look-y", `${(y / far) * 2.4}px`);
			}
		});
	},
	{ passive: true },
);

for (const hello of document.querySelectorAll(".hello")) {
	hello.addEventListener("click", () => {
		hello.classList.remove("hop");
		void hello.offsetWidth; // Starts the hop again if she is still in the air.
		hello.classList.add("hop");
	});
	hello.addEventListener("animationend", ({ animationName }) => {
		if (animationName === "hop") {
			hello.classList.remove("hop");
		}
	});
}

/** The paper of memories: the dial turns its leaves. */
const book = byId("book");
if (book) {
	const dial = byId("dial");
	const leaves = [...book.querySelectorAll(".leaf")];
	const pages = [...book.querySelectorAll(".pg")];
	const stations = [...byId("tuner").querySelectorAll("li")];
	let at = 0;
	const turnTo = (wanted) => {
		const page = Math.max(0, Math.min(leaves.length, wanted));
		const forward = page > at;
		for (const [index, leaf] of leaves.entries()) {
			const turned = index < page;
			if (leaf.classList.contains("turned") !== turned) {
				const place = forward ? index - at : at - 1 - index;
				leaf.style.transitionDelay = `${place * 90}ms`;
				leaf.classList.toggle("turned", turned);
			}
			// Leaves lie a hair apart, so the top one of each pile is in front.
			leaf.style.setProperty("--lift", `${turned ? index + 1 : leaves.length - index}px`);
		}
		// A picture and its story are neighbours: pages 0 and 1, 2 and 3, and so on.
		for (const [index, item] of pages.entries()) {
			const open = index >> 1 === page;
			item.classList.toggle("open", open);
			item.inert = !open;
		}
		for (const [index, station] of stations.entries()) {
			station.classList.toggle("on", index === page);
		}
		at = page;
		dial.value = String(page);
		dial.setAttribute("aria-valuetext", stations[page].textContent);
		byId("back").disabled = page === 0;
		byId("next").disabled = page === leaves.length;
	};
	book.classList.add("live");
	byId("tuner").hidden = false;
	turnTo(0);
	dial.addEventListener("input", () => turnTo(Number(dial.value)));
	byId("back").addEventListener("click", () => turnTo(at - 1));
	byId("next").addEventListener("click", () => turnTo(at + 1));
	let from = null;
	book.addEventListener("pointerdown", ({ clientX }) => {
		from = clientX;
	});
	book.addEventListener("pointerup", ({ clientX }) => {
		const drag = from === null ? 0 : clientX - from;
		from = null;
		if (Math.abs(drag) > 40) {
			turnTo(at + (drag < 0 ? 1 : -1));
		}
	});
}

for (const button of document.querySelectorAll("[data-copy]")) {
	button.addEventListener("click", () => {
		navigator.clipboard.writeText(byId(button.dataset.copy).textContent).then(
			() => {
				button.textContent = "Copied";
			},
			() => {
				button.textContent = "Select and copy it";
			},
		);
	});
}
