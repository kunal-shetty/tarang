import { register } from "node:module";
import { scheduler } from "node:timers/promises";

globalThis.scheduler ??= scheduler; // Workers have this built in.
register("./hooks.mjs", import.meta.url);
