/* Runs the backend against a pretend Sarvam, so the app and website can be tried without
   spending credits: npm run dev:mock. Replies are canned; they say nothing about quality. */
import { spawn } from "node:child_process";
import { createServer } from "node:http";

const PORT = 8799;

/** A short, quiet tone in place of Tara's voice. */
function tone() {
	const rate = 8000;
	const samples = rate * 0.8;
	const wav = Buffer.alloc(44 + samples * 2);
	wav.write("RIFF", 0);
	wav.writeUInt32LE(36 + samples * 2, 4);
	wav.write("WAVEfmt ", 8);
	wav.writeUInt32LE(16, 16);
	wav.writeUInt16LE(1, 20);
	wav.writeUInt16LE(1, 22);
	wav.writeUInt32LE(rate, 24);
	wav.writeUInt32LE(rate * 2, 28);
	wav.writeUInt16LE(2, 32);
	wav.writeUInt16LE(16, 34);
	wav.write("data", 36);
	wav.writeUInt32LE(samples * 2, 40);
	for (let i = 0; i < samples; i++) {
		wav.writeInt16LE(Math.round(2500 * Math.sin((i * 2 * Math.PI * 440) / rate)), 44 + i * 2);
	}
	return wav;
}

const numbers = (text) => (text.match(/\d+/g) ?? []).join();

function answer(id, question, state) {
	if (question.type === "score") {
		return { type: "score", score: 2 };
	}
	if (question.type === "choice") {
		if (question.criteria.reminder) {
			return { type: "choice", choice: "news" };
		}
		return { type: "choice", choice: question.criteria.right ? "right" : "none" };
	}
	if (id === "line") {
		// Catches a changed number, which is enough to try the page.
		const said = /said: (".*?[^\\]")\. Is that/.exec(question.instructions)?.[1] ?? "";
		return { type: "noul", noul: numbers(said) === numbers(state.messages[0].text) ? 0.95 : 0.04 };
	}
	const story = state.stories?.find((item) => `keep_${item.id}` === id);
	return { type: "noul", noul: story && story.category !== "chat" ? 0.1 : 0.9 };
}

/** What the pretend person says when Tara rings. */
const MUMMY = "Usko bolo khana kha le, aur phone khud kare.";
/** How long the pretend phone rings and the talk goes on. */
const CALL_MS = 5000;

const replies = {
	"/v2/systemone": ({ state, questions }) => ({
		answers: Object.fromEntries(
			Object.entries(questions).map(([id, question]) => [id, answer(id, question, state)]),
		),
	}),
	"/v2/chat/completions": ({ messages, response_format: format }) => {
		const input = JSON.parse(messages[1].content);
		if (format.json_schema.name === "action") {
			const feminine = messages[0].content.includes("uses feminine forms");
			const action = {
				reply: /[\u0900-\u097F]/.test(input.message)
					? `नमूना जवाब: हाँ, मैं आ ${feminine ? "जाऊँगी" : "जाऊँगा"}।`
					: "Sample reply: yes, sure.",
				event_title: `Sample: ${input.from}`,
				event_day: "tomorrow",
				event_time: "",
				event_place: "",
			};
			return { choices: [{ message: { content: JSON.stringify(action) } }] };
		}
		if (format.json_schema.name === "call") {
			const indian = /[\u0900-\u097F]/.test(input.message);
			const words = {
				kind: "person",
				wants: "Sample",
				language: indian ? "hindi" : "hinglish",
				ask: indian
					? "आपका मैसेज मिल गया। आप क्या बताना चाहेंगे?"
					: "Aapka message mil gaya. Aap kya batana chahenge?",
			};
			return { choices: [{ message: { content: JSON.stringify(words) } }] };
		}
		if (format.json_schema.name === "call_answer") {
			const answer = "Pehle khana kha lijiye, aur agli baar phone khud kijiye.";
			return { choices: [{ message: { content: JSON.stringify({ answer, quote: MUMMY }) } }] };
		}
		const line = (key) => {
			const news = key === "roundup" ? input.others : [input[key]];
			return news[0]
				? news
						.map(
							(story) =>
								`नमूना खबर ${story.sender} से आई है, और सुनने वाले के लिए ज़रूरी है: ${story.text.slice(0, 40)}`,
						)
						.join(" ")
				: "नमस्ते, यह नमूना बुलेटिन है।";
		};
		const keys = format.json_schema.schema.required;
		const script = Object.fromEntries(keys.map((key) => [key, line(key)]));
		return { choices: [{ message: { content: JSON.stringify(script) } }] };
	},
	"/translate": ({ input }) => ({ translated_text: input }),
	"/transliterate": ({ input }) => ({ transliterated_text: input }),
	"/text-lid": () => ({ language_code: null }),
	"/speech-to-text": () => ({ transcript: "सिर्फ family की खबर सुनाओ" }),
	"/doc-ai/v1/job/parse": () => ({ job_id: "mock", status: "pending" }),
	"/doc-ai/v1/job/mock/status": () => ({ status: "completed" }),
	"/doc-ai/v1/job/mock/results": () => ({
		documents: [
			{
				pages: [
					{ blocks: [{ text: "Society meeting, Sunday 11 AM, clubhouse.", reading_order: 1 }] },
				],
			},
		],
	}),
	// Nothing answers this link, so a pretend call ends with "Tara cannot take calls".
	"/orgs/mock/workspaces/mock/apps/mock/url?interaction_type=call": () => ({
		url: "ws://127.0.0.1:8799/talk",
		reference_id: "mock",
	}),
	// "Call for me". The id holds the time of the call, so nothing has to be remembered.
	"/outbounds/v1/orgs/mock/workspaces/mock/outbounds": () => ({ attempt_id: `mock-${Date.now()}` }),
	"/analytics/v1/mock/mock/mock-calls/attempts": (_body, query) => {
		const [{ value: id }] = JSON.parse(query.get("filter_conditions"));
		const call = {
			attempt_id: id,
			interaction_id: "20260101/mock",
			connectivity_status: "connected",
			ended_by: "USER_ENDS",
			end_datetime: "2026-01-01T06:30:00",
		};
		return { items: Date.now() - Number(id.replace("mock-", "")) > CALL_MS ? [call] : [] };
	},
	"/analytics/v1/mock/mock/mock-calls/transcripts/20260101%2Fmock": () => ({
		interaction_id: "20260101/mock",
		messages: [
			{ turn_id: 0, role: "assistant", content: "Namaste! Main Tara hoon, ek AI." },
			{ turn_id: 1, role: "user", content: `Arre, AI? Achha. ${MUMMY}` },
			{ turn_id: 2, role: "assistant", content: "Main bata doongi. Namaste!" },
		].map((turn) => ({ ...turn, language_name: "Hindi" })),
	}),
	"/v1/conversations": () => ({ id: "mock" }),
	"/v1/responses": () => ({ responseId: "mock" }),
	"/v1/conversations/mock/responses/mock/status": () => ({ status: "completed" }),
	"/v1/conversations/mock/responses/mock": () => ({
		structuredOutput: {
			// The website calls its stories s1, s2 and the app n0, n1. The backend drops the others.
			tasks: ["s1", "s2", "n0", "n1"].map((id, index) => ({
				story_id: id,
				task: index % 2 ? "नमूना काम: दूध और धनिया लाइए" : "नमूना काम: Rahul को ball के बारे में बताइए",
				when: index % 2 ? null : "शाम 6 बजे",
			})),
		},
	}),
	"/v1/conversations/mock": () => ({}), // Deleting the session.
	"/v2/dictate": () => ({ text: "शाम को बिजली का bill भरना है।", language_code: "hi-IN" }),
};

async function respond(request, response) {
	const chunks = [];
	for await (const chunk of request) {
		chunks.push(chunk);
	}
	const body = Buffer.concat(chunks);
	process.stdout.write(`[mock sarvam] ${request.url} ${body.length} bytes\n`);
	if (request.url === "/text-to-speech/stream" || request.url === "/voices/clone/stream") {
		response.end(tone());
		return;
	}
	const { pathname, searchParams } = new URL(request.url, "http://127.0.0.1");
	const reply = replies[request.url] ?? replies[pathname];
	if (!reply) {
		response.writeHead(404).end("{}");
		return;
	}
	const isJson = request.headers["content-type"]?.startsWith("application/json");
	response.setHeader("content-type", "application/json");
	response.end(JSON.stringify(reply(isJson ? JSON.parse(body.toString()) : {}, searchParams)));
}

const serverOnly = process.argv.includes("--server-only");

createServer((request, response) => {
	void respond(request, response);
}).listen(PORT, "127.0.0.1", () => {
	if (serverOnly) {
		return; // The evals bring their own client.
	}
	const dev = spawn("npm run dev -- --mode mock", { shell: true, stdio: "inherit" });
	dev.on("exit", (code) => process.exit(code ?? 0));
});
