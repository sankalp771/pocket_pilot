// Offline tests for the pure guardrail engine: every code, the evaluation order, caps and replay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeIntent } from "../../src/intent/schema.js";
import { evaluate, usage, dayKey, DEFAULTS } from "../../src/policy/guardrails.js";
import { emptyLedger, recordDecision, settlePurchase } from "../../src/policy/ledger.js";

const SECRET = "test-secret";
const CFG = { secret: SECRET, aliases: ["family_1"] };
// 2026-11-04 12:00 IST.
const NOON = Date.UTC(2026, 10, 4, 6, 30);
const S = 1000;

let seq = 0;
const txid = () => (++seq).toString(16).padStart(64, "0");
const memo = (over = {}) => encodeIntent({ p: "airtel", pv: "10", to: "family_1", n: 1_000_000 + ++seq, ...over }, SECRET);

// Records an allowed purchase at `atMs` and returns the new ledger.
function buy(ledger, atMs, over = {}) {
  const input = { txid: txid(), memo: memo(over) };
  const decision = evaluate(ledger, input, atMs, CFG);
  assert.equal(decision.code, "ALLOWED", decision.reason);
  return recordDecision(ledger, { txid: input.txid, decision, nowMs: atMs });
}

test("a valid intent on an empty ledger is ALLOWED with a price ceiling", () => {
  const d = evaluate(emptyLedger(), { txid: txid(), memo: memo() }, NOON, CFG);
  assert.equal(d.allowed, true);
  assert.equal(d.code, "ALLOWED");
  assert.equal(d.amountInr, 10);
  assert.equal(d.maxInr, 50);
  assert.equal(d.intent.to, "family_1");
});

test("decode failures keep the schema code (BAD_MEMO / BAD_VERSION / BAD_FORMAT)", () => {
  const cases = [["hello", "BAD_MEMO"], ['{"v":"PP2"}', "BAD_VERSION"], ['{"v":"PP1"}', "BAD_FORMAT"]];
  for (const [m, code] of cases) {
    const d = evaluate(emptyLedger(), { txid: txid(), memo: m }, NOON, CFG);
    assert.deepEqual([d.allowed, d.code], [false, code]);
    assert.equal(d.authenticated, undefined);
  }
});

test("BAD_AUTH: tampered field, wrong secret, or no secret configured", () => {
  const tampered = memo().replace('"pv":"10"', '"pv":"500"');
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: tampered }, NOON, CFG).code, "BAD_AUTH");
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo() }, NOON, { ...CFG, secret: "other" }).code, "BAD_AUTH");
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo() }, NOON, { ...CFG, secret: "" }).code, "BAD_AUTH");
});

test("UNKNOWN_ALIAS: alias not in the local registry", () => {
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo({ to: "stranger" }) }, NOON, CFG).code, "UNKNOWN_ALIAS");
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo() }, NOON, { ...CFG, aliases: [] }).code, "UNKNOWN_ALIAS");
});

test("PRODUCT_NOT_ALLOWED: product or package outside the allow-list", () => {
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo({ p: "jio" }) }, NOON, CFG).code, "PRODUCT_NOT_ALLOWED");
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo({ pv: "11" }) }, NOON, CFG).code, "PRODUCT_NOT_ALLOWED");
});

test("REPLAY_TXID: the same txid is never handled twice", () => {
  const input = { txid: txid(), memo: memo() };
  const decision = evaluate(emptyLedger(), input, NOON, CFG);
  const ledger = recordDecision(emptyLedger(), { txid: input.txid, decision, nowMs: NOON });
  assert.equal(evaluate(ledger, input, NOON + 3600 * S, CFG).code, "REPLAY_TXID");
});

test("REPLAY_NONCE: the same signed memo in a new tx is rejected", () => {
  const m = memo();
  const first = { txid: txid(), memo: m };
  const ledger = recordDecision(emptyLedger(), { txid: first.txid, decision: evaluate(emptyLedger(), first, NOON, CFG), nowMs: NOON });
  assert.equal(evaluate(ledger, { txid: txid(), memo: m }, NOON + 3600 * S, CFG).code, "REPLAY_NONCE");
});

test("a rejected authenticated intent still burns its nonce; a BAD_AUTH one does not", () => {
  const over = { txid: txid(), memo: memo({ pv: "500" }) };
  const overDecision = evaluate(emptyLedger(), over, NOON, CFG);
  assert.equal(overDecision.code, "OVER_PER_PURCHASE");
  let ledger = recordDecision(emptyLedger(), { txid: over.txid, decision: overDecision, nowMs: NOON });
  assert.equal(ledger.decisions[0].nonce, overDecision.intent.n);
  assert.equal(ledger.purchases.length, 0);

  const bad = { txid: txid(), memo: memo().replace('"pv":"10"', '"pv":"120"') };
  ledger = recordDecision(ledger, { txid: bad.txid, decision: evaluate(ledger, bad, NOON, CFG), nowMs: NOON });
  assert.equal("nonce" in ledger.decisions[1], false);
});

test("COOLDOWN: a second purchase inside the cooldown waits, after it passes", () => {
  const ledger = buy(emptyLedger(), NOON);
  const d = evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 10 * S, CFG);
  assert.equal(d.code, "COOLDOWN");
  assert.match(d.reason, /wait 20 s/);
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + DEFAULTS.cooldownSeconds * S, CFG).code, "ALLOWED");
});

test("OVER_PER_PURCHASE: ₹500 package against a ₹50 max (Phase 4 over-cap memo)", () => {
  assert.equal(evaluate(emptyLedger(), { txid: txid(), memo: memo({ pv: "500" }) }, NOON, CFG).code, "OVER_PER_PURCHASE");
});

test("OVER_PURCHASES_PER_DAY: the 4th purchase of the day with the default 3/day", () => {
  let ledger = emptyLedger();
  for (let i = 0; i < 3; i++) ledger = buy(ledger, NOON + i * 60 * S);
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 10 * 60 * S, CFG).code, "OVER_PURCHASES_PER_DAY");
});

test("OVER_DAILY_CAP: counts real settled prices, not face values", () => {
  const cfg = { ...CFG, dailyCapInr: 30, maxPurchasesPerDay: 5 };
  let ledger = emptyLedger();
  for (let i = 0; i < 2; i++) {
    const input = { txid: txid(), memo: memo() };
    ledger = recordDecision(ledger, { txid: input.txid, decision: evaluate(ledger, input, NOON + i * 60 * S, cfg), nowMs: NOON + i * 60 * S });
    ledger = settlePurchase(ledger, input.txid, { status: "complete", invoiceId: `test-${i}`, priceInr: 10.66 });
  }
  // 21.32 + 10 > 30, although 2 × face value + 10 would fit exactly.
  const d = evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 10 * 60 * S, cfg);
  assert.equal(d.code, "OVER_DAILY_CAP");
  assert.deepEqual(usage(ledger, NOON, cfg), { spentTodayInr: 21.32, purchasesToday: 2, remainingInr: 8.68, lastPurchaseMs: NOON + 60 * S });
});

test("maxInr bounds the real price by what is left of the daily cap", () => {
  const ledger = buy(emptyLedger(), NOON);
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 60 * S, CFG).maxInr, 40);
});

test("pending, incomplete and failed purchases count; not_bought releases the reservation", () => {
  const cfg = { ...CFG, maxPurchasesPerDay: 1 };
  for (const status of ["incomplete", "failed", "not_bought"]) {
    const input = { txid: txid(), memo: memo() };
    let ledger = recordDecision(emptyLedger(), { txid: input.txid, decision: evaluate(emptyLedger(), input, NOON, cfg), nowMs: NOON });
    assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 60 * S, cfg).code, "OVER_PURCHASES_PER_DAY", "pending");
    ledger = settlePurchase(ledger, input.txid, { status });
    const expected = status === "not_bought" ? "ALLOWED" : "OVER_PURCHASES_PER_DAY";
    assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 60 * S, cfg).code, expected, status);
  }
});

test("daily limits reset at IST midnight, not UTC midnight", () => {
  const cfg = { ...CFG, maxPurchasesPerDay: 1 };
  const lateEvening = Date.UTC(2026, 10, 4, 18, 0); // 23:30 IST, Nov 4
  const ledger = buy(emptyLedger(), lateEvening);
  const beforeMidnight = lateEvening + 20 * 60 * S; // 23:50 IST
  const afterMidnight = lateEvening + 40 * 60 * S; // 00:10 IST, Nov 5 (still Nov 4 in UTC)
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, beforeMidnight, cfg).code, "OVER_PURCHASES_PER_DAY");
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, afterMidnight, cfg).code, "ALLOWED");
  assert.equal(dayKey(afterMidnight) - dayKey(beforeMidnight), 1);
});

test("order: first failure wins", () => {
  const ledger = buy(emptyLedger(), NOON);
  const soon = NOON + 5 * S;
  const tampered = memo({ to: "stranger", p: "jio" }).replace('"pv":"10"', '"pv":"500"');
  assert.equal(evaluate(ledger, { txid: txid(), memo: tampered }, soon, CFG).code, "BAD_AUTH");
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo({ to: "stranger", p: "jio" }) }, soon, CFG).code, "UNKNOWN_ALIAS");
  assert.equal(evaluate(ledger, { txid: ledger.decisions[0].txid, memo: memo({ p: "jio" }) }, soon, CFG).code, "PRODUCT_NOT_ALLOWED");
  assert.equal(evaluate(ledger, { txid: ledger.decisions[0].txid, memo: memo({ pv: "500" }) }, soon, CFG).code, "REPLAY_TXID");
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo({ pv: "500", n: ledger.decisions[0].nonce }) }, soon, CFG).code, "REPLAY_NONCE");
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo({ pv: "500" }) }, soon, CFG).code, "COOLDOWN");
  const full = { ...CFG, maxPurchasesPerDay: 1, dailyCapInr: 5 };
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo({ pv: "500" }) }, NOON + 60 * S, full).code, "OVER_PER_PURCHASE");
  assert.equal(evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 60 * S, full).code, "OVER_PURCHASES_PER_DAY");
});

test("evaluate is pure: it does not mutate the ledger", () => {
  const ledger = buy(emptyLedger(), NOON);
  const before = JSON.stringify(ledger);
  evaluate(ledger, { txid: txid(), memo: memo() }, NOON + 60 * S, CFG);
  assert.equal(JSON.stringify(ledger), before);
});

test("caller bugs throw instead of becoming a decision", () => {
  assert.throws(() => evaluate(emptyLedger(), { memo: memo() }, NOON, CFG), /txid/);
  assert.throws(() => evaluate(emptyLedger(), { txid: txid(), memo: memo(), amountInr: NaN }, NOON, CFG), /amountInr/);
});
