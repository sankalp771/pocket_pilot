// Offline tests for src/agent/narrate.js (npm run demo's plain-language lines).
import { test } from "node:test";
import assert from "node:assert/strict";
import { introLines, outcomeLines } from "../../src/agent/narrate.js";
import { emptyLedger } from "../../src/policy/ledger.js";

const CFG = { dailyCapInr: 50, perPurchaseMaxInr: 50, maxPurchasesPerDay: 3, cooldownSeconds: 30 };
const NOON_IST = Date.UTC(2026, 10, 4, 6, 30);
const TX = "ab".repeat(32);

test("intro states the mode, the caps, today's usage and only the masked phone", () => {
  const ledgerData = { ...emptyLedger(), watchFromHeight: 100,
    purchases: [{ txid: TX, status: "complete", amountInr: 10.65, atMs: NOON_IST }] };
  const base = { cfg: CFG, ledgerData, agentUa: `utest1${"q".repeat(80)}`, phoneMasked: "**********12", intervalSeconds: 30, nowMs: NOON_IST };
  const live = introLines({ ...base, dryRun: false }).join("\n");
  assert.match(live, /Mode: LIVE/);
  assert.match(live, /₹50\/day, ₹50 per purchase, 3 purchases\/day, 30 s cooldown/);
  assert.match(live, /₹10\.65 of ₹50 spent, 1 of 3 purchases used/);
  assert.match(live, /height 100 or later/);
  assert.match(live, /family_1 → \*{10}12/);
  assert.ok(!live.includes("q".repeat(30)), "the agent UA is shortened");
  assert.match(introLines({ ...base, dryRun: true }).join("\n"), /DRY RUN/);
});

test("each outcome gets a plain line; rejections say nothing reached Bitrefill", () => {
  const result = { priceInr: 10.65, packageValue: "10", phoneMasked: "**12", invoiceId: "id-1", invoiceStatus: "complete", orderStatus: "delivered" };
  assert.match(outcomeLines({ txid: TX, outcome: "rejected", code: "OVER_PER_PURCHASE", reason: "₹500 > ₹50" })[0], /refused by code: OVER_PER_PURCHASE.*Nothing was sent to Bitrefill/);
  assert.match(outcomeLines({ txid: TX, outcome: "dry_run", result }).join("\n"), /DRY RUN stopped before buy-products/);
  const done = outcomeLines({ txid: TX, outcome: "complete", result }).join("\n");
  assert.match(done, /invoice id-1 is complete \(order delivered\)/);
  assert.match(done, new RegExp(`evidence/receipts/${TX}\\.json`));
  assert.match(outcomeLines({ txid: TX, outcome: "not_bought", code: "INSUFFICIENT_BALANCE", reason: "x" })[0], /buy-products was not called/);
  assert.match(outcomeLines({ txid: TX, outcome: "incomplete", code: "POLL_TIMEOUT", reason: "x" })[0], /Counts against today's caps/);
});
