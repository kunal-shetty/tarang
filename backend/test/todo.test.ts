import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import sample from "../../shared/sample-stories.json";
import { parseStories } from "../src/bulletin.ts";
import { checkTasks, makeTodo } from "../src/todo.ts";
import { mockSarvam, post } from "./helpers.ts";

describe("to-do list", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});
	const stories = parseStories(sample);
	const session = "/v1/conversations/c1";
	const replies = (status: string): Record<string, object> => ({
		"/translate": { translated_text: "Bring milk and coriander." },
		"/v1/conversations": { id: "c1" },
		"/v1/responses": { responseId: "r1" },
		[`${session}/responses/r1/status`]: { status },
		[`${session}/responses/r1`]: {
			structuredOutput: {
				tasks: [
					{ story_id: "s1", task: "Tell Rahul about the ball", when: "6 PM" },
					{ story_id: "s7", task: "Buy shoes", when: null },
				],
			},
		},
		[session]: {},
		"/v2/systemone": {
			answers: { t0: { type: "noul", noul: 0.9 }, t1: { type: "noul", noul: 0.1 } },
		},
	});

	it("keeps only tasks that come from a real story", () => {
		const tasks = [
			{ story_id: "s1", task: " Reply to Rahul ", when: " " },
			{ story_id: "made-up", task: "Send money", when: null },
			{ story_id: "s2", task: "", when: null },
			{ story_id: "s3", task: "x".repeat(201), when: null },
			"nonsense",
		];
		expect(checkTasks({ tasks }, stories)).toEqual([
			{ storyId: "s1", text: "Reply to Rahul", when: null },
		]);
		expect(() => checkTasks("no list", stories)).toThrow();
	});
	it("drops tasks Prism doubts and deletes the session", async () => {
		const calls = mockSarvam(replies("completed"));
		const work: Array<Promise<void>> = [];
		const tasks = await makeTodo("key", stories, "english", (item) => {
			work.push(item);
		});
		expect(tasks).toEqual([{ storyId: "s1", text: "Tell Rahul about the ball", when: "6 PM" }]);
		await Promise.all(work);
		expect(calls.filter(({ path }) => path === session)).toHaveLength(1);
	});
	it("deletes the session when the agent fails", async () => {
		const calls = mockSarvam(replies("failed"));
		const work: Array<Promise<void>> = [];
		await expect(
			makeTodo("key", stories, "english", (item) => {
				work.push(item);
			}),
		).rejects.toThrow("could not make a list");
		await Promise.all(work);
		expect(calls.filter(({ path }) => path === session)).toHaveLength(1);
	});
	it("refuses unknown languages", async () => {
		expect((await post("/todo", { language: "klingon", stories: sample })).status).toBe(400);
	});
});
