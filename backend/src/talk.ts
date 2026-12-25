import { env } from "cloudflare:workers";
import { ApiError } from "./errors.ts";
import { isRecord } from "./guards.ts";

/** What the website needs to call Tara. Not ready until an agent is set in cloudflare.config.ts. */
export function talkSettings(): Response {
	return Response.json({
		ready: env.AGENT_APP !== "",
		org: env.AGENT_ORG,
		workspace: env.AGENT_WORKSPACE,
		app: env.AGENT_APP,
	});
}

/**
 * A single-use link to one live conversation. The browser talks to Sarvam through it, so the key
 * stays here. The ids in the request are ignored: this only ever opens Tara's own agent.
 */
export async function openTalk(): Promise<Response> {
	const path = `/orgs/${env.AGENT_ORG}/workspaces/${env.AGENT_WORKSPACE}/apps/${env.AGENT_APP}/url`;
	let response: Response;
	try {
		response = await fetch(`${env.AGENT_URL}${path}?interaction_type=call`, {
			headers: { "x-api-key": env.SARVAM_AGENT_KEY },
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		throw new ApiError(504, "sarvam_timeout", "Sarvam took too long to answer.");
	}
	if (!response.ok) {
		console.error(JSON.stringify({ event: "sarvam_error", path: "talk", status: response.status }));
		await response.body?.cancel();
		throw new ApiError(502, "sarvam_error", "Tara cannot take calls right now.");
	}
	const link: unknown = await response.json();
	if (!isRecord(link) || typeof link["url"] !== "string") {
		throw new ApiError(502, "sarvam_error", "Tara cannot take calls right now.");
	}
	return Response.json(
		{ url: link["url"], reference_id: link["reference_id"] },
		{ headers: { "cache-control": "no-store" } },
	);
}
