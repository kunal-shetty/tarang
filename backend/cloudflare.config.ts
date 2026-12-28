import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

/**
 * Tara's voice agent, made in Sarvam's dashboard (see docs/voice-agent.md). These ids are not
 * secret. While `app` is empty, the website hides "Talk to Tara".
 */
const AGENT = {
	org: "019fc858-7424-724b-b547-e7dfa4123be6",
	workspace: "019fc858-742c-7d9f-b54c-e6c3a108794e",
	app: "Tara-Agent-c699495f-260b",
};

/**
 * "Tara calls", the second voice agent, which rings a person (see docs/voice-agent-calls.md). It
 * is in the same workspace. None of this is secret. While anything is empty, nobody can be called.
 */
const CALL_AGENT = {
	/** Off until a call has worked on a real phone. The agent is "Tara-calls-21888bc0-833e". */
	app: "",
	/** The committed version to use, such as 1. Change it after you commit a new one. */
	version: 1,
	/** The id of the phone connection, and the number rented on it, such as "+91804XXXXXXX". */
	connection: "6a09e6ca-a2-3ad7cb0e-1d0e",
	phone: "+917965865189",
};

/** The to-do agent on Managed Agents, made from agent/todo.json by `npm run agent`. Not secret. */
const TODO_AGENT = "01MAPVCE98ESJ6RSV2CBP7WG7F";

export default defineConfig(({ mode }) => ({
	worker: {
		name: "tarang",
		compatibilityDate: "2026-12-17",
		entrypoint,
		// Someone who opens a wrong address gets the site's 404.html. The API still answers in JSON.
		assets: { notFoundHandling: "404-page" },
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			SARVAM_API_KEY: bindings.secret(),
			// `npm run dev:mock` points this at a pretend Sarvam that costs nothing.
			SARVAM_URL: bindings.text(
				mode === "mock" ? "http://127.0.0.1:8799" : "https://api.sarvam.ai",
			),
			AGENT_ORG: bindings.text(mode === "mock" ? "mock" : AGENT.org),
			AGENT_WORKSPACE: bindings.text(mode === "mock" ? "mock" : AGENT.workspace),
			AGENT_APP: bindings.text(mode === "mock" ? "mock" : AGENT.app),
			AGENT_URL: bindings.text(
				mode === "mock" ? "http://127.0.0.1:8799" : "https://apps.sarvam.ai/api/app-runtime",
			),
			TODO_AGENT: bindings.text(mode === "mock" ? "mock" : TODO_AGENT),
			MANAGED_AGENTS_URL: bindings.text(
				mode === "mock" ? "http://127.0.0.1:8799" : "https://chat.sarvamclaw.sarvam.ai",
			),
			// Voice agents have a key of their own. It is only needed once there is an agent.
			SARVAM_AGENT_KEY: AGENT.app && mode !== "mock" ? bindings.secret() : bindings.text("not-set"),
			CALL_APP: bindings.text(mode === "mock" ? "mock-calls" : CALL_AGENT.app),
			CALL_VERSION: bindings.text(mode === "mock" ? "1" : String(CALL_AGENT.version)),
			CALL_CONNECTION: bindings.text(mode === "mock" ? "mock" : CALL_AGENT.connection),
			CALL_PHONE: bindings.text(mode === "mock" ? "+918000000000" : CALL_AGENT.phone),
			CALL_URL: bindings.text(
				mode === "mock" ? "http://127.0.0.1:8799" : "https://apps.sarvam.ai/api",
			),
			// Without this code nobody can place a call. It is only needed once there is a call agent.
			CALL_CODE:
				CALL_AGENT.app && mode !== "mock"
					? bindings.secret()
					: bindings.text(mode === "mock" ? "mock-code" : ""),
			REQUEST_LIMIT: bindings.rateLimit({
				namespace: "7301",
				simple: { limit: 40, period: 60 },
			}),
		},
		exports: {
			DailyBudget: exports.durableObject({ storage: "sqlite" }),
		},
	},
}));
