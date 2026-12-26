import workersLint from "@cloudflare/oxlint-config/vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";
import { layout, pages } from "./web/layout.js";

export default defineConfig({
	plugins: [layout(), cloudflare()],
	environments: { client: { build: { rollupOptions: { input: pages } } } },
	// adb reverse connects over IPv4, so the dev server must listen there.
	server: { host: "127.0.0.1", port: 5173, strictPort: true },
	fmt: { useTabs: true },
	lint: {
		extends: [workersLint],
		env: workersLint.env,
		ignorePatterns: workersLint.ignorePatterns,
		options: { typeAware: true, typeCheck: true },
		overrides: [
			{
				// `import * as entrypoint` lets defineConfig infer the Worker's types.
				// cf only reads the entrypoint's path and doesn't load the module.
				files: ["cloudflare.config.ts"],
				rules: { "import/no-namespace": "off" },
			},
			{
				// Workers Logs captures console output from the Worker.
				files: ["src/**", "test/**"],
				rules: {
					"no-console": ["error", { allow: ["log", "warn", "error"] }],
					// Request bodies and model output stay unknown until bulletin.ts validates them.
					"quality/no-unknown-returns": "off",
					"quality/no-unsafe-dictionary-type": "off",
				},
			},
		],
	},
});
