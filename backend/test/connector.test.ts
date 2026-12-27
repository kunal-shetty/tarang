import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { connect, readMessages } from "../src/connector.ts";
import { mockSarvam, post } from "./helpers.ts";

describe("Cowork connector", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	const spent: Array<string> = [];
	const rpc = async (method: string, params?: object, id: number | undefined = 1) =>
		connect(
			new Request("https://example.com/mcp", {
				method: "POST",
				body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
			}),
			{
				charge: (kind) => {
					spent.push(kind);
					return Promise.resolve();
				},
				afterwards: () => {},
			},
		);

	it("introduces itself and lists its tools", async () => {
		const hello = await rpc("initialize", { protocolVersion: "2025-06-18" });
		expect(await hello.json()).toMatchObject({ result: { protocolVersion: "2025-06-18" } });
		expect(await (await rpc("tools/list")).json()).toMatchObject({
			result: {
				tools: [{ name: "get_bulletin" }, { name: "get_todo_list" }, { name: "get_radio_link" }],
			},
		});
	});
	it("stays quiet for notifications and refuses what it does not know", async () => {
		const note = { jsonrpc: "2.0", method: "notifications/initialized" };
		expect((await post("/mcp", note)).status).toBe(202);
		expect((await exports.default.fetch("https://example.com/mcp")).status).toBe(405);
		expect((await post("/mcp", [])).status).toBe(400);
		expect(await (await rpc("nope")).json()).toMatchObject({ error: { code: -32_601 } });
		const unknown = await rpc("tools/call", { name: "delete_everything" });
		expect(await unknown.json()).toMatchObject({ error: { code: -32_602 } });
	});
	it("uses Cowork's messages, and the sample only when there are none", () => {
		expect(readMessages(undefined)).toMatchObject({ isSample: true });
		const own = readMessages([{ sender: "Calendar", text: "Dentist at 5" }]);
		expect(own.isSample).toBe(false);
		expect(own.stories).toMatchObject([{ id: "m1", sender: "Calendar", minutesAgo: 0 }]);
		expect(() => readMessages([])).toThrow();
		expect(() => readMessages([{ sender: "Aai" }])).toThrow();
	});
	it("makes a to-do list that says who asked", async () => {
		spent.length = 0;
		mockSarvam({
			"/v1/conversations": { id: "c1" },
			"/v1/responses": { responseId: "r1" },
			"/v1/conversations/c1/responses/r1/status": { status: "completed" },
			"/v1/conversations/c1/responses/r1": {
				structuredOutput: { tasks: [{ story_id: "m1", task: "Bring milk", when: "7 PM" }] },
			},
			"/v1/conversations/c1": {},
			"/v2/systemone": {
				answers: {
					t0: { type: "noul", noul: 0.9 },
					reply_0: { type: "noul", noul: 0.9 },
					event_0: { type: "noul", noul: 0.9 },
				},
			},
			"/v2/chat/completions": {
				choices: [
					{
						message: {
							content: JSON.stringify({
								reply: "Sure, milk by 7.",
								event_title: "Bring milk",
								event_day: "today",
								event_time: "19:00",
								event_place: "",
							}),
						},
					},
				],
			},
		});
		const response = await rpc("tools/call", {
			name: "get_todo_list",
			arguments: { language: "english", messages: [{ sender: "Aai", text: "Bring milk by 7" }] },
		});
		expect(await response.json()).toMatchObject({
			result: {
				content: [
					{
						text: [
							"- Bring milk (7 PM), from Aai",
							"  Reply, not sent: Sure, milk by 7.",
							"  Calendar, not saved: Bring milk, today at 19:00",
						].join("\n"),
					},
				],
			},
		});
		expect(spent).toEqual(["connector", "todos", "actions"]);
	});
	it("explains a bad language and gives links for free", async () => {
		spent.length = 0;
		const bad = await rpc("tools/call", {
			name: "get_radio_link",
			arguments: { language: "klingon" },
		});
		expect(await bad.json()).toMatchObject({ result: { isError: true } });
		const link = await rpc("tools/call", {
			name: "get_radio_link",
			arguments: { language: "marathi" },
		});
		expect(await link.json()).toMatchObject({
			result: { content: [{ text: "https://example.com/?language=marathi" }] },
		});
		expect(spent).toEqual([]);
	});
});
