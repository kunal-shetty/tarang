/* "Get it done": a reply and a calendar entry for one message, ready to send. Tara never sends
   anything herself. The buttons open WhatsApp, mail or the calendar, already filled in. */
import saved from "./actions.json";

const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const HOUR_MS = 3_600_000;
/** Where the made-up messages came from. */
const MAILS = new Set(["s3"]);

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

/** Google Calendar's own "new event" page, filled in. */
function calendarLink({ title, day, time, place }, story) {
	const start = dateOf(day);
	let dates;
	if (time) {
		const [hour, minute] = time.split(":").map(Number);
		start.setHours(hour, minute);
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

function whenOf({ day, time }) {
	const date = dateOf(day);
	const words = date.toLocaleDateString("en-IN", {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
	if (!time) {
		return words;
	}
	const [hour, minute] = time.split(":").map(Number);
	date.setHours(hour, minute);
	const at = date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
	return `${words}, ${at}`;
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

function row(kind, words, link) {
	const item = document.createElement("div");
	const label = document.createElement("b");
	label.textContent = kind;
	const text = document.createElement("p");
	text.textContent = words;
	item.append(label, text, link);
	return item;
}

/** The two things she got ready, each with the button that opens it. */
export function showAction({ reply, event }, story) {
	const box = document.createElement("div");
	box.className = "ready";
	if (reply) {
		const words = isMail(story) ? "Reply by email" : "Reply on WhatsApp";
		box.append(row("Your reply", reply, button(words, replyLink(reply, story))));
	}
	if (event) {
		const words = `${event.title}, ${whenOf(event)}`;
		box.append(row("Your calendar", words, button("Add to calendar", calendarLink(event, story))));
	}
	return box;
}

/** What was got ready earlier for one of the made-up messages. */
export const savedAction = (story) => saved[story.id];
