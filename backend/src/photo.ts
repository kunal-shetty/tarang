import { ApiError } from "./errors.ts";

/** Clients shrink photos first, so a clear page is well under this. */
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

/** Reads a photo sent as the request body. */
export async function readPhoto(request: Request): Promise<File> {
	const type = (request.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
	const extension = Object.hasOwn(EXTENSIONS, type) ? EXTENSIONS[type] : undefined;
	if (!extension) {
		throw new ApiError(415, "bad_photo", "Tara can only read JPEG and PNG photos.");
	}
	const bytes = Number(request.headers.get("content-length") ?? Number.NaN);
	if (!Number.isFinite(bytes)) {
		throw new ApiError(411, "length_required", "Missing length.");
	}
	if (bytes === 0 || bytes > MAX_PHOTO_BYTES) {
		throw new ApiError(413, "bad_length", "That photo is too large.");
	}
	return new File([await request.arrayBuffer()], `photo.${extension}`, { type });
}
