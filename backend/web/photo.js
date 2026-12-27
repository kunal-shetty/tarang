/* Photos, for the front page and the studio. */

/** Large enough for small print, small enough to send quickly. */
const MAX_PHOTO_SIDE = 2000;

/** Makes a photo small enough to send, as a JPEG. */
export async function shrink(file) {
	const image = await createImageBitmap(file).catch(() => {
		throw new Error("Tara could not open that photo.");
	});
	const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(image.width * scale);
	canvas.height = Math.round(image.height * scale);
	canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve) => {
		canvas.toBlob(resolve, "image/jpeg", 0.85);
	});
}
