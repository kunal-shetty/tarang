/* The microphone, for the front page and the studio. */
const MAX_RECORDING_MS = 10_000;

/** Records until `button` is pressed again, or for `limit` milliseconds. */
export async function record(button, limit = MAX_RECORDING_MS) {
	const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
	const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 48_000 });
	const chunks = [];
	recorder.addEventListener("dataavailable", (event) => chunks.push(event.data));
	const stopped = new Promise((resolve) => {
		recorder.addEventListener("stop", resolve, { once: true });
	});
	const stop = () => {
		if (recorder.state !== "inactive") {
			recorder.stop();
		}
	};
	const label = button.textContent;
	button.textContent = "Done";
	button.addEventListener("click", stop, { once: true });
	const timer = setTimeout(stop, limit);
	recorder.start();
	await stopped;
	clearTimeout(timer);
	button.removeEventListener("click", stop);
	button.textContent = label;
	for (const track of stream.getTracks()) {
		track.stop();
	}
	return new Blob(chunks, { type: recorder.mimeType });
}

/** What to say when recording fails. */
export function micTrouble(error) {
	const blocked = error.name === "NotAllowedError" || error.name === "NotFoundError";
	return blocked ? "Tara needs the microphone for this" : error.message;
}
