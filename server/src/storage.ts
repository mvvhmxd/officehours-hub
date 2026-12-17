import { randomUUID } from 'node:crypto';
import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';
import './config.js'; // AWS_* come from the repo-root env files, or are injected in a Function

/**
 * Pictures live in Neon Object Storage, on the same branch as the rows that point at them,
 * so a branch of the database carries its own copy of the files.
 *
 * What a row stores is the **object key**, never the bytes and never a signed URL: a
 * signature expires, a key does not. `pictureUrl(stored)` signs on read.
 *
 * With no bucket credentials in the environment — a clean clone, CI, or a developer who has
 * not run `neon env pull` — `enabled()` is false and the callers keep the data-URL
 * behaviour they had before. Nothing silently loses a picture.
 */

const BUCKET = process.env.NEON_BUCKET ?? 'pictures';
const SIGNED_URL_TTL_S = 60 * 60;

let client: Files | undefined;

export const enabled = () =>
  Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY && process.env.AWS_ENDPOINT_URL_S3);

/** The adapter reads endpoint, region and credentials from the standard AWS env chain. */
const files = () => (client ??= new Files({ adapter: neon({ bucket: BUCKET }) }));

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
};

export const extensionFor = (contentType: string) => EXTENSIONS[contentType] ?? 'bin';

/** `avatars/<user-id>/<uuid>.jpg` — a new key per version, so nothing is cached stale. */
export const newKey = (prefix: string, ownerId: string, contentType: string) =>
  `${prefix}/${ownerId}/${randomUUID()}.${extensionFor(contentType)}`;

export async function putImage(key: string, bytes: Uint8Array, contentType: string) {
  await files().upload(key, bytes, { contentType });
  return key;
}

/** A stored value is either a data URL (storage off) or a key in the bucket. */
export const isKey = (stored: string) => !stored.startsWith('data:');

/** What the API returns to the client: the data URL as-is, or a freshly signed GET URL. */
export async function pictureUrl(stored: string | null): Promise<string | null> {
  if (!stored) return null;
  if (!isKey(stored)) return stored;
  if (!enabled()) return null; // a key with no credentials to sign it is not a URL
  return files().url(stored, { expiresIn: SIGNED_URL_TTL_S });
}

export async function deleteImage(stored: string | null) {
  if (!stored || !isKey(stored) || !enabled()) return;
  await files().delete(stored).catch(() => {
    // A picture that is already gone is the state we wanted; the row is cleared either way.
  });
}

/** Decode `data:<type>;base64,<data>` into the bytes and type a bucket upload needs. */
export function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  return { contentType: match[1]!, bytes: new Uint8Array(Buffer.from(match[2]!, 'base64')) };
}
