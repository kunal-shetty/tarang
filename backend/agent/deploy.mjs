/* Creates or updates the to-do agent from todo.json and makes it live: npm run agent.
   It needs SARVAM_API_KEY in .env. It does not run the agent, so no model is called. */
import { readFile } from "node:fs/promises";

const BASE = "https://chat.sarvamclaw.sarvam.ai";
const spec = JSON.parse(await readFile(new URL("todo.json", import.meta.url), "utf8"));

async function send(method, path, body) {
	const response = await fetch(BASE + path, {
		method,
		headers: {
			authorization: `Bearer ${process.env.SARVAM_API_KEY}`,
			"x-panja-origin": "managed_agents",
			"content-type": "application/json",
		},
		body: body && JSON.stringify(body),
	});
	const text = await response.text();
	if (!response.ok) {
		throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 500)}`);
	}
	return text ? JSON.parse(text) : {};
}

// Pass the id of an existing agent to update it instead of making a new one.
let [, , id] = process.argv;
if (id) {
	await send("PATCH", `/v1/agents/${id}/settings`, spec.settings);
	await send("PUT", `/v1/agents/${id}/instructions`, { data: spec.instructions });
} else {
	({ id } = await send("POST", "/v2/agents", spec));
}
await send("POST", `/v2/agents/${id}/versions`, { note: "From agent/todo.json" });
await send("POST", `/v2/agents/${id}/deploy`, {});
process.stdout.write(`Live: ${id}\nPut this id in TODO_AGENT in cloudflare.config.ts.\n`);
