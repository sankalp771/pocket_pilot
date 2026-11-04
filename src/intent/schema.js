// PP1 memo encode/decode. Decoding checks shape only; the auth tag is checked by the caller
// (guardrails, Phase 3) so a bad tag is reported as BAD_AUTH rather than a parse error.
import { authTag } from "./auth.js";

export const VERSION = "PP1";
export const MAX_MEMO_BYTES = 512;

const FIELDS = {
  v: (x) => typeof x === "string",
  p: (x) => typeof x === "string" && /^[a-z0-9_-]{1,16}$/.test(x),
  pv: (x) => typeof x === "string" && /^[0-9]{1,6}$/.test(x),
  to: (x) => typeof x === "string" && /^[a-z0-9_]{1,32}$/.test(x),
  n: (x) => Number.isSafeInteger(x) && x > 0,
  a: (x) => typeof x === "string" && /^[0-9a-f]{16}$/.test(x),
};

export function encodeIntent({ p, pv, to, n }, secret) {
  const fields = { p, pv: String(pv), to, n };
  const memo = JSON.stringify({ v: VERSION, ...fields, a: authTag(secret, fields) });
  const result = decodeIntent(memo);
  if (!result.ok) throw new Error(`Refusing to encode an invalid intent: ${result.code} ${result.reason}`);
  return memo;
}

const reject = (code, reason) => ({ ok: false, code, reason });

export function decodeIntent(memo) {
  if (typeof memo !== "string" || memo.length === 0) return reject("BAD_MEMO", "empty memo");
  if (Buffer.byteLength(memo, "utf8") > MAX_MEMO_BYTES) return reject("BAD_MEMO", `memo exceeds ${MAX_MEMO_BYTES} bytes`);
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
