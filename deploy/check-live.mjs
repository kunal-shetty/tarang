/* Checks a running Tarang without spending credits:
     npm run check:live                          the live site
     npm run check:live -- http://localhost:5173 your own */
const base = (process.argv[2] ?? "https://tarang.kunalshetty567.workers.dev").replace(/\/$/, "");

const get = (path) => fetch(base + path, { signal: AbortSignal.timeout(15_000) });
const post = (path, body) =>
	fetch(base + path, {
		method: "POST",
		headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(15_000),
	});
const rpc = async (method, params) =>
	(await (await post("/mcp", { jsonrpc: "2.0", id: 1, method, params })).json()).result;

const checks = {
	"The backend is up": async () => (await (await get("/health")).json()).ok === true,
	"The website loads": async () => (await (await get("/")).text()).includes("Your day, on air"),
	"The film is on the page": async () =>
		(await (await get("/")).text()).includes("youtube-nocookie.com/embed/"),
	"The saved bulletin plays": async () => {
		const clip = await get("/demo/hinglish/0.mp3");
		return clip.ok && clip.headers.get("content-type")?.startsWith("audio/") === true;
	},
	"Every page opens": async () => {
		const pages = ["studio", "how-it-works", "radio-days", "get-the-app", "about", "faq", "judges"];
		const answers = await Promise.all([...pages, "privacy", "terms"].map((page) => get(`/${page}`)));
		return answers.every(({ ok }) => ok);
	},
	"Talk to Tara is ready": async () => (await (await get("/talk")).json()).ready === true,
	"Call for me is ready": async () => (await (await get("/call")).json()).ready === true,
	"Speech needs a signed line": async () =>
		(await post("/speech", { text: "free speech", language: "hindi" })).status === 403,
	"Unknown languages are refused": async () =>
		(await post("/bulletin", { language: "klingon", stories: [] })).status === 400,
	"Only a real line can be checked": async () => (await post("/check", {})).status === 400,
	"The Cowork connector lists its tools": async () => (await rpc("tools/list")).tools.length === 3,
	"The Cowork connector answers": async () => {
		const call = { name: "get_radio_link", arguments: { language: "marathi" } };
		return (await rpc("tools/call", call)).content[0].text.endsWith("/?language=marathi");
	},
};

const results = await Promise.all(
	Object.entries(checks).map(async ([title, check]) => {
		try {
			return [title, await check()];
		} catch {
			return [title, false];
		}
	}),
);
for (const [title, ok] of results) {
	console.log(`${ok ? "ok  " : "FAIL"} ${title}`);
}
process.exitCode = results.every(([, ok]) => ok) ? 0 : 1;
