// R3: deterministic guardrails. Pure: evaluate(ledger, input, nowMs, cfg) reads nothing but its
// arguments, makes no network call and asks no LLM. First failure wins, in this order (PLAN §8):
//   decode (BAD_MEMO / BAD_VERSION / BAD_FORMAT), BAD_AUTH, UNKNOWN_ALIAS, PRODUCT_NOT_ALLOWED,
//   REPLAY_TXID, REPLAY_NONCE, COOLDOWN, OVER_PER_PURCHASE, OVER_PURCHASES_PER_DAY, OVER_DAILY_CAP, ALLOWED.
import { decodeIntent } from "../intent/schema.js";
import { verifyAuthTag } from "../intent/auth.js";

export const DEFAULTS = Object.freeze({
  dailyCapInr: 50,
  perPurchaseMaxInr: 50,
  maxPurchasesPerDay: 3,
  cooldownSeconds: 30,
  allowedProducts: ["airtel"],
  // Airtel India packages verified in Phase 0 (evidence/0-airtel-details.txt).
  allowedPackages: ["10", "120", "500", "1000", "5000"],
  // A "day" is the calendar day in IST (UTC+05:30, no DST).
  dayOffsetMinutes: 330,
});

const DAY_MS = 86_400_000;

export function dayKey(ms, dayOffsetMinutes = DEFAULTS.dayOffsetMinutes) {
  return Math.floor((ms + dayOffsetMinutes * 60_000) / DAY_MS);
}

// Every purchase that reached buy-products counts, whatever its outcome: a timed-out or
// failed invoice may still have been charged or complete later (ADR 014). Only NOT_BOUGHT
// (fulfil stopped before buy-products) releases its reservation.
const counts = (purchase) => purchase.status !== "not_bought";

export function usage(ledger, nowMs, cfg = {}) {
  const c = { ...DEFAULTS, ...cfg };
  const today = dayKey(nowMs, c.dayOffsetMinutes);
  const live = ledger.purchases.filter(counts);
  const todays = live.filter((p) => dayKey(p.atMs, c.dayOffsetMinutes) === today);
  const spentTodayInr = round2(todays.reduce((sum, p) => sum + p.amountInr, 0));
  return {
    spentTodayInr,
    purchasesToday: todays.length,
    remainingInr: Math.max(0, round2(c.dailyCapInr - spentTodayInr)),
    lastPurchaseMs: live.reduce((max, p) => Math.max(max, p.atMs), 0) || null,
  };
}

const round2 = (x) => Math.round(x * 100) / 100;
const deny = (code, reason, extra = {}) => ({ allowed: false, code, reason, ...extra });

// input: { txid, memo, amountInr? }. amountInr defaults to the package's face value in INR;
// the real price is bounded again at purchase time (fulfil's maxInr = min(per-purchase max, remainingInr)).
export function evaluate(ledger, input, nowMs, cfg) {
  const c = { ...DEFAULTS, ...cfg };
  if (!input?.txid) throw new TypeError("evaluate() needs input.txid");
  if (!Number.isFinite(nowMs)) throw new TypeError("evaluate() needs a numeric nowMs");

  const decoded = decodeIntent(input.memo);
  if (!decoded.ok) return deny(decoded.code, decoded.reason);
  const intent = decoded.intent;

  // From here on the intent is well-formed; BAD_AUTH decisions are recorded without the nonce.
  if (!c.secret || !verifyAuthTag(c.secret, intent)) return deny("BAD_AUTH", "auth tag does not match INTENT_SECRET", { intent });
  const authed = { intent, authenticated: true };

  if (!new Set(c.aliases ?? []).has(intent.to)) return deny("UNKNOWN_ALIAS", `alias "${intent.to}" is not in the local registry`, authed);
  if (!c.allowedProducts.includes(intent.p)) return deny("PRODUCT_NOT_ALLOWED", `product "${intent.p}" is not allow-listed`, authed);
  if (!c.allowedPackages.includes(intent.pv)) return deny("PRODUCT_NOT_ALLOWED", `package "${intent.pv}" is not allow-listed`, authed);

  if (ledger.decisions.some((d) => d.txid === input.txid)) return deny("REPLAY_TXID", "txid already processed", authed);
  if (ledger.decisions.some((d) => d.nonce === intent.n)) return deny("REPLAY_NONCE", `nonce ${intent.n} already used`, authed);

  const u = usage(ledger, nowMs, c);
  if (u.lastPurchaseMs !== null) {
    const waitMs = u.lastPurchaseMs + c.cooldownSeconds * 1000 - nowMs;
    if (waitMs > 0) return deny("COOLDOWN", `cooldown: wait ${Math.ceil(waitMs / 1000)} s`, authed);
  }

  const amountInr = input.amountInr ?? Number(intent.pv);
  // NaN would pass every comparison below, so a bad amount is a caller bug, not a policy decision.
  if (!(amountInr > 0) || !Number.isFinite(amountInr)) throw new TypeError(`evaluate() got an unusable amountInr: ${amountInr}`);
  if (amountInr > c.perPurchaseMaxInr) {
    return deny("OVER_PER_PURCHASE", `₹${amountInr} exceeds the per-purchase max ₹${c.perPurchaseMaxInr}`, authed);
  }
  if (u.purchasesToday >= c.maxPurchasesPerDay) {
    return deny("OVER_PURCHASES_PER_DAY", `${u.purchasesToday} of ${c.maxPurchasesPerDay} purchases already made today`, authed);
  }
  if (u.spentTodayInr + amountInr > c.dailyCapInr) {
    return deny("OVER_DAILY_CAP", `₹${amountInr} would exceed the daily cap (₹${u.spentTodayInr} of ₹${c.dailyCapInr} used)`, authed);
  }

  return {
    allowed: true,
    code: "ALLOWED",
    reason: `within caps: ₹${round2(u.spentTodayInr + amountInr)} of ₹${c.dailyCapInr} today, purchase ${u.purchasesToday + 1} of ${c.maxPurchasesPerDay}`,
    ...authed,
    amountInr,
    // Hard ceiling for the real price at purchase time.
    maxInr: Math.min(c.perPurchaseMaxInr, round2(c.dailyCapInr - u.spentTodayInr)),
  };
}
