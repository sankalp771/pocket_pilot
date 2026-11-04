// PP1 auth tag: first 16 hex chars of HMAC-SHA256(INTENT_SECRET, "PP1|<p>|<pv>|<to>|<n>").
// Stops anyone who learns the agent address from triggering purchases with dust.
import { createHmac, timingSafeEqual } from "node:crypto";

export const TAG_HEX_LENGTH = 16;

export function signingInput({ p, pv, to, n }) {
  return `PP1|${p}|${pv}|${to}|${n}`;
}

export function authTag(secret, fields) {
  if (!secret) throw new Error("INTENT_SECRET is empty; cannot compute an auth tag.");
  return createHmac("sha256", secret).update(signingInput(fields)).digest("hex").slice(0, TAG_HEX_LENGTH);
}

export function verifyAuthTag(secret, intent) {
  const expected = Buffer.from(authTag(secret, intent), "utf8");
  const actual = Buffer.from(String(intent.a ?? ""), "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
