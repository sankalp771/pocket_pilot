// PP1 memo rules shared by the agent (Node) and the Noir composer (browser, web/composer.js).
// No Node built-ins here, so esbuild can bundle it for the browser. schema.js and auth.js
// re-export these and add the Node-only signing.

export const VERSION = "PP1";
export const MAX_MEMO_BYTES = 512;
// Auth tag: first 16 hex chars of HMAC-SHA256(INTENT_SECRET, "PP1|<p>|<pv>|<to>|<n>").
export const TAG_HEX_LENGTH = 16;

export function signingInput({ p, pv, to, n }) {
  return `PP1|${p}|${pv}|${to}|${n}`;
}

// Same tag as auth.js authTag, computed with WebCrypto (browsers, and Node ≥ 20 via globalThis.crypto).
export async function authTagAsync(secret, fields, subtle = globalThis.crypto?.subtle) {
  if (!secret) throw new Error("INTENT_SECRET is empty; cannot compute an auth tag.");
  if (!subtle) throw new Error("WebCrypto is unavailable (open the page over http://localhost or https).");
  const enc = new TextEncoder();
  const key = await subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await subtle.sign("HMAC", key, enc.encode(signingInput(fields))));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("").slice(0, TAG_HEX_LENGTH);
}

// Also used by nl.js to validate what the model returns for a PP1-NL memo.
export const FIELD_RULES = Object.freeze({
  v: (x) => typeof x === "string",
  p: (x) => typeof x === "string" && /^[a-z0-9_-]{1,16}$/.test(x),
  pv: (x) => typeof x === "string" && /^[0-9]{1,6}$/.test(x),
  to: (x) => typeof x === "string" && /^[a-z0-9_]{1,32}$/.test(x),
  n: (x) => Number.isSafeInteger(x) && x > 0,
  a: (x) => typeof x === "string" && /^[0-9a-f]{16}$/.test(x),
});
const FIELDS = FIELD_RULES;

export function buildMemo({ p, pv, to, n }, tag) {
  return JSON.stringify({ v: VERSION, p, pv: String(pv), to, n, a: tag });
}

const reject = (code, reason) => ({ ok: false, code, reason });

// Decoding checks shape only; the auth tag is checked by the caller (guardrails) so a bad
// tag is reported as BAD_AUTH rather than a parse error.
export function decodeIntent(memo) {
  if (typeof memo !== "string" || memo.length === 0) return reject("BAD_MEMO", "empty memo");
  if (new TextEncoder().encode(memo).length > MAX_MEMO_BYTES) return reject("BAD_MEMO", `memo exceeds ${MAX_MEMO_BYTES} bytes`);
  if (!/^[\x20-\x7e]+$/.test(memo)) return reject("BAD_MEMO", "memo is not printable ASCII");

  let obj;
  try { obj = JSON.parse(memo); } catch { return reject("BAD_MEMO", "memo is not JSON"); }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return reject("BAD_MEMO", "memo is not a JSON object");
  if (obj.v !== VERSION) return reject("BAD_VERSION", `expected v "${VERSION}", got ${JSON.stringify(obj.v)}`);

  const keys = Object.keys(obj);
  const extra = keys.filter((k) => !(k in FIELDS));
  if (extra.length) return reject("BAD_FORMAT", `unexpected field(s): ${extra.join(", ")}`);
  for (const [key, valid] of Object.entries(FIELDS)) {
    if (!(key in obj)) return reject("BAD_FORMAT", `missing field "${key}"`);
    if (!valid(obj[key])) return reject("BAD_FORMAT", `invalid field "${key}"`);
  }
  return { ok: true, intent: { v: obj.v, p: obj.p, pv: obj.pv, to: obj.to, n: obj.n, a: obj.a } };
}
