// Offline tests for src/zcash/memoParser.js against real captured list-tx output (tests/fixtures).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseListTx, incomingMemos, tazToZats } from "../../src/zcash/memoParser.js";
import { decodeIntent } from "../../src/intent/schema.js";

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
const TXID = "181534918ec79f876e0d25934fcedab80c25b96cee99f98c1f8ea2857569e808";

test("agent wallet after enhance: one incoming PP1 memo", () => {
  const memos = incomingMemos(fixture("list-tx.txt"));
  assert.equal(memos.length, 1);
  const [m] = memos;
  assert.equal(m.txid, TXID);
  assert.equal(m.height, 4581198);
  assert.equal(m.pool, "Ironwood");
  assert.equal(m.valueZats, 10_000);
  assert.equal(m.memo, '{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1793774776,"a":"cad48d83eb690c3a"}');
  const decoded = decodeIntent(m.memo);
  assert.ok(decoded.ok);
  assert.deepEqual({ p: decoded.intent.p, pv: decoded.intent.pv, to: decoded.intent.to }, { p: "airtel", pv: "10", to: "family_1" });
});

test("agent wallet before enhance: note is seen but memo is not available", () => {
  const [tx] = parseListTx(fixture("list-tx-unenhanced.txt"));
  assert.equal(tx.txid, TXID);
  assert.equal(tx.outputs[0].received, true);
  assert.equal(tx.outputs[0].memoKind, null);
  assert.deepEqual(incomingMemos(fixture("list-tx-unenhanced.txt")), []);
});

test("sender wallet: change, sent outputs, unmined and Memo::Empty are not incoming memos", () => {
  const txs = parseListTx(fixture("list-tx-sender.txt"));
  assert.equal(txs.length, 2);
  assert.equal(txs[0].mined, true);
  assert.equal(txs[0].outputs[0].valueZats, 10_000_000);
  assert.equal(txs[1].txid, TXID);
  assert.equal(txs[1].mined, false);
  assert.equal(txs[1].height, null);
  assert.equal(txs[1].outputs[0].change, true);
  assert.equal(txs[1].outputs[0].memoKind, "empty");
  assert.equal(txs[1].outputs[1].memoKind, "text");
  assert.equal(txs[1].outputs[1].received, false);
  assert.deepEqual(incomingMemos(fixture("list-tx-sender.txt")), []);
});

test("multi-line text memo is read up to the closing quote-paren", () => {
  const text = [
    "Transactions:",
    "a".repeat(64),
    "     Mined: 10 (x)",
    "  Output 0 (Ironwood)",
    "    Value:   0.00010000 TAZ",
    "    Received by account: x (agent)",
    '    Memo: Memo::Text("line one',
    'line "two"")',
  ].join("\n");
  assert.equal(incomingMemos(text)[0].memo, 'line one\nline "two"');
});

test("tazToZats avoids float rounding", () => {
  assert.equal(tazToZats("0", "09980000"), 9_980_000);
  assert.equal(tazToZats("18", "40244364"), 1_840_244_364);
});
