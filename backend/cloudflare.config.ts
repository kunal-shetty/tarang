import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
	worker: {
		name: "tarang",
		compatibilityDate: "2026-12-17",
		entrypoint,
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true, headSamplingRate: 0.05 },
			issues: { enabled: true },
		},
		env: {
			SARVAM_API_KEY: bindings.secret(),
			// `npm run dev:fake` points this at a pretend Sarvam that costs nothing.
			SARVAM_URL: bindings.text(
				mode === "fake" ? "http://127.0.0.1:8799" : "https://api.sarvam.ai",
			),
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
