import { timingSafeEqual } from 'node:crypto';
import { parseTriggerDelivery } from '@neon/functions/triggers';

/**
 * Who may run the digest.
 *
 * The Function's URL is public, so this is the whole gate, and it lives here rather than in
 * the handler so it can be tested without deploying. Two callers are allowed:
 *
 * 1. A Neon trigger delivery. `x-neon-trigger-invocation-id` is proof, because the Functions
 *    proxy strips client-supplied `x-neon-*` headers, and `parseTriggerDelivery` also
 *    requires the body's `invocation_id` to match it.
 * 2. A human holding `DIGEST_SECRET`, compared in constant time.
 *
 * `parseTriggerDelivery` **returns** its outcome instead of throwing, so only `parsed.ok`
 * may be trusted: a truthiness check on the result lets every caller through.
 */

export type DigestAuth = { ok: true; via: 'trigger' | 'manual' } | { ok: false; status: 400 | 401 | 403 };

const secretMatches = (offered: string, secret: string) => {
  const a = Buffer.from(offered);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
};

export async function authorizeDigest(request: Request, secret = process.env.DIGEST_SECRET): Promise<DigestAuth> {
  const offered = request.headers.get('x-digest-secret');
  if (offered !== null) {
    // Presenting a secret is a claim to be the manual caller; it is not a second chance.
    if (secret && secretMatches(offered, secret)) return { ok: true, via: 'manual' };
    return { ok: false, status: 403 };
  }

  const parsed = await parseTriggerDelivery(request.clone());
  if (parsed.ok) return { ok: true, via: 'trigger' };
  return { ok: false, status: parsed.error === 'invalid_body' ? 400 : 401 };
}
