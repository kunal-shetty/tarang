/* How the website asks its backend for something. */

/** Posts JSON, or `body` as it is if it is a recording, photo or form. */
export async function call(path, body, signal) {
	const isForm = Object.prototype.toString.call(body) === "[object FormData]";
	const mediaType = /^(audio|image)\//.test(body.type) && body.type;
	const response = await fetch(path, {
		method: "POST",
		// The browser writes a form's own content type, with its boundary.
		headers: isForm ? {} : { "content-type": mediaType || "application/json" },
		body: isForm || mediaType ? body : JSON.stringify(body),
		signal,
	});
	if (response.ok) {
		return response;
	}
	const data = await response.json().catch(() => null);
	const used = data?.error?.code === "daily_limit";
	throw Object.assign(
		new Error(
			used
				? "Live turns are used up for today. Play still works"
				: (data?.error?.message ?? "Signal lost. Try again."),
		),
		{ used },
	);
}
