/**
 * Pure upload validation. No I/O, so every rule is unit-tested.
 * The browser-reported MIME type and file name are never trusted: the file type is read from the first bytes.
 */
export type ImageType = "png" | "jpeg" | "webp";
export const IMAGE_MIME: Record<ImageType, string> = { png: "image/png", jpeg: "image/jpeg", webp: "image/webp" };

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

/** Identify PNG, JPEG or WebP from the file signature. Anything else (including SVG, GIF, HTML) returns null. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (bytes.length < 12) return null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "webp"; // "RIFF" .... "WEBP"
  return null;
}

export type UploadCheck = { ok: true; type: ImageType; mime: string; ext: string } | { ok: false; reason: "empty" | "too_large" | "bad_type" };

export function validateImageUpload(bytes: Uint8Array, opts: { maxBytes: number; allowed?: readonly ImageType[] }): UploadCheck {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > opts.maxBytes) return { ok: false, reason: "too_large" };
  const type = detectImageType(bytes);
  if (!type || !(opts.allowed ?? ["png", "jpeg", "webp"]).includes(type)) return { ok: false, reason: "bad_type" };
  return { ok: true, type, mime: IMAGE_MIME[type], ext: type === "jpeg" ? "jpg" : type };
}

export const UPLOAD_MESSAGES: Record<Exclude<UploadCheck, { ok: true }>["reason"], string> = {
  empty: "That file is empty.",
  too_large: "That image is too large.",
  bad_type: "Use a PNG, JPEG or WebP image.",
};

/** Public-bucket object path for a user's avatar. The folder is always the user id, never anything from the request. */
export const avatarPath = (userId: string, id: string, ext: string) => `${userId}/${id}.${ext}`;

/** True only for a URL that points into this user's own avatar folder of the given public bucket base. */
export function isOwnAvatarUrl(url: string | null | undefined, userId: string, baseUrl: string): boolean {
  if (!url) return false;
  const prefix = `${baseUrl.replace(/\/$/, "")}/avatars/${userId}/`;
  return url.startsWith(prefix) && !url.slice(prefix.length).includes("/") && !url.includes("..");
}
