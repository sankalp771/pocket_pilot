// PP1 memo encode/decode. The rules live in pp1.js (shared with the browser composer);
// encoding here signs with Node's crypto.
import { authTag } from "./auth.js";
import { buildMemo, decodeIntent } from "./pp1.js";

export { VERSION, MAX_MEMO_BYTES, decodeIntent } from "./pp1.js";

export function encodeIntent({ p, pv, to, n }, secret) {
  const fields = { p, pv: String(pv), to, n };
  const memo = buildMemo(fields, authTag(secret, fields));
  const result = decodeIntent(memo);
  if (!result.ok) throw new Error(`Refusing to encode an invalid intent: ${result.code} ${result.reason}`);
  return memo;
}
