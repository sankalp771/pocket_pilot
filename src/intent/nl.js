// PP1-NL (Phase 9, optional): a natural-language memo that Claude translates into PP1 fields.
//   {"v":"PP1-NL","t":"top up family_1 with 10 rupees of airtel","n":1730635200,"a":"9f3c1a7b2e4d5f60"}
// The auth tag binds the TEXT and the nonce: first 16 hex of HMAC-SHA256(INTENT_SECRET, "PP1-NL|<t>|<n>").
// It is checked BEFORE any model call, so strangers cannot make the agent pay for interpretations,
// and the text Claude sees is exactly the text the sender signed. The model only maps words to
// {product, package_value, alias}; the resulting PP1 intent then goes through the same guardrails
// as a hand-written memo (ADR 022). The text never carries a phone number: 8+ consecutive digits
// are refused before the model sees them.
import { createHmac, timingSafeEqual } from "node:crypto";
import { MAX_MEMO_BYTES, TAG_HEX_LENGTH, FIELD_RULES } from "./pp1.js";

export const NL_VERSION = "PP1-NL";
export const MAX_NL_TEXT_CHARS = 200;

export function nlSigningInput({ t, n }) {
  return `${NL_VERSION}|${t}|${n}`;
}

export function nlAuthTag(secret, fields) {
  if (!secret) throw new Error("INTENT_SECRET is empty; cannot compute an auth tag.");
  return createHmac("sha256", secret).update(nlSigningInput(fields)).digest("hex").slice(0, TAG_HEX_LENGTH);
}

export function verifyNlAuthTag(secret, nl) {
  const expected = Buffer.from(nlAuthTag(secret, nl), "utf8");
  const actual = Buffer.from(String(nl.a ?? ""), "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// Cheap test used by the agent to route a memo: only a JSON object whose "v" is PP1-NL.
export function isNlMemo(memo) {
  return typeof memo === "string" && /"v"\s*:\s*"PP1-NL"/.test(memo);
}

const reject = (code, reason) => ({ ok: false, code, reason });

export function validNlText(t) {
  if (typeof t !== "string" || t.trim().length === 0) return "text is empty";
  if (t.length > MAX_NL_TEXT_CHARS) return `text exceeds ${MAX_NL_TEXT_CHARS} characters`;
  if (!/^[\x20-\x7e]+$/.test(t)) return "text is not printable ASCII";
  if (/\d{8,}/.test(t)) return "text contains a phone-number-like digit run; use an alias";
  return null;
}

export function decodeNlMemo(memo) {
  if (typeof memo !== "string" || memo.length === 0) return reject("BAD_MEMO", "empty memo");
  if (new TextEncoder().encode(memo).length > MAX_MEMO_BYTES) return reject("BAD_MEMO", `memo exceeds ${MAX_MEMO_BYTES} bytes`);
  if (!/^[\x20-\x7e]+$/.test(memo)) return reject("BAD_MEMO", "memo is not printable ASCII");
  let obj;
  try { obj = JSON.parse(memo); } catch { return reject("BAD_MEMO", "memo is not JSON"); }
  if (obj === null || typeof obj !== "object" || Array.isArray(obj)) return reject("BAD_MEMO", "memo is not a JSON object");
  if (obj.v !== NL_VERSION) return reject("BAD_VERSION", `expected v "${NL_VERSION}", got ${JSON.stringify(obj.v)}`);
  const extra = Object.keys(obj).filter((k) => !["v", "t", "n", "a"].includes(k));
  if (extra.length) return reject("BAD_FORMAT", `unexpected field(s): ${extra.join(", ")}`);
  for (const k of ["t", "n", "a"]) if (!(k in obj)) return reject("BAD_FORMAT", `missing field "${k}"`);
  const textProblem = validNlText(obj.t);
  if (textProblem) return reject("BAD_FORMAT", textProblem);
  if (!FIELD_RULES.n(obj.n)) return reject("BAD_FORMAT", 'invalid field "n"');
  if (!FIELD_RULES.a(obj.a)) return reject("BAD_FORMAT", 'invalid field "a"');
  return { ok: true, nl: { v: obj.v, t: obj.t, n: obj.n, a: obj.a } };
}

export function buildNlMemo({ t, n }, tag) {
  return JSON.stringify({ v: NL_VERSION, t, n, a: tag });
}

export function encodeNlIntent({ text, n }, secret) {
  const t = String(text ?? "").trim().replace(/\s+/g, " ");
  const fields = { t, n };
  const memo = buildNlMemo(fields, nlAuthTag(secret, fields));
  const result = decodeNlMemo(memo);
  if (!result.ok) throw new Error(`Refusing to encode an invalid PP1-NL memo: ${result.code} ${result.reason}`);
  return memo;
}

// The model's answer → PP1 fields, or a reason it cannot be used. Pure. Normalises the obvious
// (case, whitespace, "₹10" → "10") and then applies the PP1 field rules, so anything the model
// invents that is not a plain product key, package value and alias stops here with NL_UNCLEAR.
export function toPp1Fields(answer) {
  if (!answer || typeof answer !== "object") return reject("NL_UNCLEAR", "the model returned no usable object");
  const p = String(answer.product ?? "").trim().toLowerCase();
  const pv = String(answer.package_value ?? "").replace(/[^0-9]/g, "");
  const to = String(answer.alias ?? "").trim().toLowerCase();
  if (p === "unknown" || !FIELD_RULES.p(p)) return reject("NL_UNCLEAR", `the text does not name a known product (got "${p || "none"}")`);
  if (!FIELD_RULES.pv(pv)) return reject("NL_UNCLEAR", `the text does not name a package value (got "${pv || "none"}")`);
  if (!FIELD_RULES.to(to)) return reject("NL_UNCLEAR", `the text does not name a recipient alias (got "${to || "none"}")`);
  return { ok: true, fields: { p, pv, to } };
}
