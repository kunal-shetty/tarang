/* Builds every page from its own HTML plus the shared pieces in web/parts.
   `<!-- part:tara -->` in a page is replaced by web/parts/tara.html. */
import { readdirSync, readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const SITE = "https://tarang.kunalshetty567.workers.dev";
const PART = /<!-- part:([\w-]+) -->/g;

/** Every page of the site, for the build. */
export const pages = readdirSync(root).filter((name) => name.endsWith(".html"));

const part = (name) => readFileSync(new URL(`web/parts/${name}.html`, root), "utf8").trimEnd();
const fill = (html) => html.replaceAll(PART, (_, name) => fill(part(name)));

export function layout() {
	return {
		name: "tarang-layout",
		transformIndexHtml: {
			order: "pre",
			handler(html, { path }) {
				// On Windows this is a path on the disk, so only the name of the file counts.
				const name = path.split(/[\\/]/).at(-1);
				const address = `/${name.replace(/^index\.html$|\.html$/, "")}`;
				const title = /<title>([^<]*)/.exec(html)?.[1] ?? "";
				const about = /name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? "";
				return fill(html)
					.replaceAll("%title%", title)
					.replaceAll("%about%", about)
					.replaceAll("%url%", SITE + address)
					.replaceAll("%site%", SITE)
					.replaceAll(`data-page="${address}"`, 'aria-current="page"')
					.replaceAll(/ data-page="[^"]*"/g, "");
			},
		},
	};
}
