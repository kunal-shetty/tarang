/* "Get it done": a reply and a calendar entry for one message, ready to send. Tara never sends
   anything herself. The buttons open WhatsApp, mail or the calendar, already filled in. If calls
   are set up, she can also offer to ring the sender. */
import saved from "./actions.json";
import { offerCall } from "./phone.js";
import { call } from "./post.js";

const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const HOUR_MS = 3_600_000;
/** An event without a time gets its alert at 8 the evening before. */
const EVENING = 20;
/** Where the made-up messages came from. */
const MAILS = new Set(["s3"]);

/** "masculine" for "aaunga", "feminine" for "aaungi", or empty. It is kept in the browser. */
let forms = "";
try {
	forms = localStorage.getItem("forms") ?? "";
} catch {
	// Storage can be blocked.
}
const formsChoice = document.getElementById("yours-forms");
if (formsChoice) {
	formsChoice.value = forms;
	formsChoice.addEventListener("change", () => {
		forms = formsChoice.value;
		try {
			localStorage.setItem("forms", forms);
		} catch {
			// The choice still holds on this page.
		}
	});
}

/** Asks Tara for a reply and a calendar entry, in the visitor's own forms. */
export const askForAction = async (story) => (await call("/act", { story, forms })).json();

const isMail = ({ id, category, sender }) =>
	category === "mail" || MAILS.has(id) || sender.includes("@");

/** The next date that a word such as "tomorrow", "friday", "31" or "05-01" means. */
export function dateOf(day, now = new Date()) {
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const later = (days) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
	if (day === "today" || day === "tomorrow") {
		return later(day === "today" ? 0 : 1);
	}
	if (WEEK.includes(day)) {
		return later((WEEK.indexOf(day) - now.getDay() + 7) % 7 || 7);
	}
	const [date, month] = day.split("-").map(Number);
	// The first match from today on. Some months have no 31st, and those are passed over.
	for (let ahead = 0; ahead < 24; ahead++) {
		const found = new Date(now.getFullYear(), now.getMonth() + ahead, date);
		const rightMonth = month === undefined || found.getMonth() === month - 1;
		if (found.getDate() === date && rightMonth && found >= today) {
			return found;
		}
	}
	return today;
}

const two = (number) => String(number).padStart(2, "0");
const stamp = (date) => `${date.getFullYear()}${two(date.getMonth() + 1)}${two(date.getDate())}`;
const clock = (date) => `T${two(date.getHours())}${two(date.getMinutes())}00`;

/** When it starts, as a date with the time in it. */
function startOf({ day, time }) {
	const start = dateOf(day);
	if (time) {
		start.setHours(...time.split(":").map(Number));
	}
	return start;
}

/** An hour before, or the evening before if there is no time. Null if that has already passed. */
export function alertAt(event, now = new Date()) {
	const alert = startOf(event);
	if (event.time) {
		alert.setTime(alert.getTime() - HOUR_MS);
	} else {
		alert.setDate(alert.getDate() - 1);
		alert.setHours(EVENING);
	}
	return alert > now ? alert : null;
}

const clean = (text) => text.replaceAll(/[\\;,]/g, String.raw`\$&`).replaceAll(/\s+/g, " ");
const utc = (date) => date.toISOString().replaceAll(/[-:]|\.\d+/g, "");

/** A calendar file that rings. Phones and computers open it in their own calendar. */
function alertFile(event, alert) {
	const start = startOf(event);
	const next = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
	const times = event.time
		? [`DTSTART:${utc(start)}`, `DTEND:${utc(new Date(start.getTime() + HOUR_MS))}`]
		: [`DTSTART;VALUE=DATE:${stamp(start)}`, `DTEND;VALUE=DATE:${stamp(next)}`];
	const lines = [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Tarang//EN",
		"BEGIN:VEVENT",
		`UID:${crypto.randomUUID()}@tarang`,
		`DTSTAMP:${utc(new Date())}`,
		...times,
		`SUMMARY:${clean(event.title)}`,
		...(event.place ? [`LOCATION:${clean(event.place)}`] : []),
		"BEGIN:VALARM",
		"ACTION:DISPLAY",
		`DESCRIPTION:${clean(event.title)}`,
		`TRIGGER;VALUE=DATE-TIME:${utc(alert)}`,
		"END:VALARM",
		"END:VEVENT",
		"END:VCALENDAR",
		"",
	];
	return new Blob([lines.join("\r\n")], { type: "text/calendar" });
}

const directionsLink = (place) =>
	`https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: place })}`;

/** Google Calendar's own "new event" page, filled in. */
function calendarLink(event, story) {
	const { title, time, place } = event;
	const start = startOf(event);
	let dates;
	if (time) {
		const end = new Date(start.getTime() + HOUR_MS);
		dates = `${stamp(start)}${clock(start)}/${stamp(end)}${clock(end)}`;
	} else {
		const next = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
		dates = `${stamp(start)}/${stamp(next)}`;
	}
	const details = `${story.sender}: ${story.text}`.slice(0, 500);
	const query = new URLSearchParams({ action: "TEMPLATE", text: title, dates, details });
	if (place) {
		query.set("location", place);
	}
	return `https://calendar.google.com/calendar/render?${query}`;
}

function replyLink(reply, story) {
	if (!isMail(story)) {
		return `https://wa.me/?text=${encodeURIComponent(reply)}`;
	}
	const to = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(story.sender)?.[0] ?? "";
	const subject = /^subject:\s*(.+)$/im.exec(story.text)?.[1] ?? "Your message";
	return `mailto:${to}?subject=${encodeURIComponent(`Re: ${subject}`)}&body=${encodeURIComponent(reply)}`;
}

const timeOf = (date) => date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

function whenOf(date, withTime) {
	const words = date.toLocaleDateString("en-IN", {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
	return withTime ? `${words}, ${timeOf(date)}` : words;
}

function button(words, href) {
	const link = document.createElement("a");
	link.className = "button";
	link.href = href;
	link.target = "_blank";
	link.rel = "noopener";
	link.textContent = words;
	return link;
}

function row(kind, words, links) {
	const item = document.createElement("div");
	const label = document.createElement("b");
	label.textContent = kind;
	const text = document.createElement("p");
	text.textContent = words;
	const buttons = document.createElement("div");
	buttons.className = "do";
	buttons.append(...links);
	item.append(label, text, buttons);
	return item;
}

function eventRow(event, story) {
	const alert = alertAt(event);
	const links = [button("Add to calendar", calendarLink(event, story))];
	let words = `${event.title}, ${whenOf(startOf(event), Boolean(event.time))}`;
	if (alert) {
		const link = button("Set an alert", URL.createObjectURL(alertFile(event, alert)));
		link.removeAttribute("target");
		link.download = "tara-alert.ics";
		links.push(link);
		words += `. Alert ${event.time ? `at ${timeOf(alert)}` : `on ${whenOf(alert, true)}`}`;
	}
	if (event.place) {
		links.push(button("Directions", directionsLink(event.place)));
	}
	return row("Your calendar", words, links);
}

/** What she got ready, each with the buttons that open it. */
export function showAction({ reply, event }, story) {
	const box = document.createElement("div");
	box.className = "ready";
	if (reply) {
		const words = isMail(story) ? "Reply by email" : "Reply on WhatsApp";
		box.append(row("Your reply", reply, [button(words, replyLink(reply, story))]));
	}
	if (event) {
		box.append(eventRow(event, story));
	}
	void offerCall(box, story);
	return box;
}

/** What was got ready earlier for one of the made-up messages. */
export const savedAction = (story) => saved[story.id];
