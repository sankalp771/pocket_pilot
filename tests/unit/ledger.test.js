// Offline tests for the JSON ledger: atomic writes, persistence across restart, refusal to reset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeIntent } from "../../src/intent/schema.js";
import { evaluate } from "../../src/policy/guardrails.js";
import { emptyLedger, loadLedger, saveLedger, openLedger, recordDecision, settlePurchase } from "../../src/policy/ledger.js";

const SECRET = "test-secret";
const CFG = { secret: SECRET, aliases: ["family_1"] };
const NOON = Date.UTC(2026, 10, 4, 6, 30);
const TX1 = "1".repeat(64);
const TX2 = "2".repeat(64);
const memo = (n, over = {}) => encodeIntent({ p: "airtel", pv: "10", to: "family_1", n, ...over }, SECRET);

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "pp-ledger-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a missing file is an empty ledger; the state directory is created on save", (t) => {
  const path = join(tempDir(t), "state", "ledger.json");
  assert.deepEqual(loadLedger(path), emptyLedger());
  saveLedger(path, emptyLedger());
  assert.deepEqual(loadLedger(path), emptyLedger());
});

test("persistence across restart: a reopened ledger still rejects the replayed txid and nonce", (t) => {
  const path = join(tempDir(t), "ledger.json");
  const input = { txid: TX1, memo: memo(101) };

  const first = openLedger(path);
  const decision = evaluate(first.data, input, NOON, CFG);
  assert.equal(decision.code, "ALLOWED");
  first.recordDecision({ txid: TX1, decision, nowMs: NOON });
  first.settlePurchase(TX1, { status: "complete", invoiceId: "test-invoice", priceInr: 10.66 });

  // "Restart": a fresh instance reads only what is on disk.
  const second = openLedger(path);
  assert.equal(second.hasTxid(TX1), true);
  assert.equal(evaluate(second.data, input, NOON + 3600_000, CFG).code, "REPLAY_TXID");
  assert.equal(evaluate(second.data, { txid: TX2, memo: memo(101) }, NOON + 3600_000, CFG).code, "REPLAY_NONCE");
  assert.deepEqual(second.data.purchases.map((p) => [p.status, p.invoiceId, p.amountInr]), [["complete", "test-invoice", 10.66]]);
});

test("crash after the pending write: restart sees the txid and counts the spend", (t) => {
  const path = join(tempDir(t), "ledger.json");
  const ledger = openLedger(path);
  ledger.recordDecision({ txid: TX1, decision: evaluate(ledger.data, { txid: TX1, memo: memo(102) }, NOON, CFG), nowMs: NOON });
  // Process dies inside buy-products; nothing is settled.
  const reopened = openLedger(path);
  assert.equal(reopened.data.purchases[0].status, "pending");
  const cfg = { ...CFG, maxPurchasesPerDay: 1 };
  assert.equal(evaluate(reopened.data, { txid: TX2, memo: memo(103) }, NOON + 60_000, cfg).code, "OVER_PURCHASES_PER_DAY");
});

test("rejections are recorded too, so a restart skips them", (t) => {
  const path = join(tempDir(t), "ledger.json");
  const ledger = openLedger(path);
  const input = { txid: TX1, memo: memo(104, { to: "stranger" }) };
  ledger.recordDecision({ txid: TX1, decision: evaluate(ledger.data, input, NOON, CFG), nowMs: NOON });
  const reopened = openLedger(path);
  assert.equal(reopened.hasTxid(TX1), true);
  assert.deepEqual(reopened.data.decisions[0], { txid: TX1, code: "UNKNOWN_ALIAS", atMs: NOON, nonce: 104 });
  assert.equal(reopened.data.purchases.length, 0);
});

test("writes are atomic: no temp file is left behind and a stray one is ignored", (t) => {
  const dir = tempDir(t);
  const path = join(dir, "ledger.json");
  const ledger = openLedger(path);
  ledger.recordDecision({ txid: TX1, decision: evaluate(ledger.data, { txid: TX1, memo: memo(105) }, NOON, CFG), nowMs: NOON });
  assert.deepEqual(readdirSync(dir), ["ledger.json"]);
  writeFileSync(`${path}.9999.tmp`, "{ half-written");
  assert.equal(openLedger(path).hasTxid(TX1), true);
});

test("a corrupt or foreign ledger throws instead of silently starting empty", (t) => {
  const path = join(tempDir(t), "ledger.json");
  writeFileSync(path, "{ not json");
  assert.throws(() => loadLedger(path), /not valid JSON/);
  writeFileSync(path, JSON.stringify({ version: 99, decisions: [], purchases: [] }));
  assert.throws(() => loadLedger(path), /unexpected shape/);
});

test("a failed save leaves the in-memory ledger unchanged", (t) => {
  const dir = tempDir(t);
  const path = join(dir, "ledger.json");
  const ledger = openLedger(path);
  // Make the target path a directory so the rename fails.
  saveLedger(join(path, "x"), emptyLedger());
  assert.ok(existsSync(path));
  const decision = evaluate(ledger.data, { txid: TX1, memo: memo(106) }, NOON, CFG);
  assert.throws(() => ledger.recordDecision({ txid: TX1, decision, nowMs: NOON }));
  assert.equal(ledger.hasTxid(TX1), false);
  assert.deepEqual(readdirSync(dir), ["ledger.json"], "temp file cleaned up after the failed rename");
});

test("recordDecision refuses a duplicate txid; settlePurchase validates its input", () => {
  const decision = evaluate(emptyLedger(), { txid: TX1, memo: memo(107) }, NOON, CFG);
  const ledger = recordDecision(emptyLedger(), { txid: TX1, decision, nowMs: NOON });
  assert.throws(() => recordDecision(ledger, { txid: TX1, decision, nowMs: NOON }), /already in the ledger/);
  assert.throws(() => settlePurchase(ledger, TX1, { status: "pending" }), /Cannot settle/);
  assert.throws(() => settlePurchase(ledger, TX1, { status: "done" }), /Cannot settle/);
  assert.throws(() => settlePurchase(ledger, TX2, { status: "complete" }), /No purchase/);
});
