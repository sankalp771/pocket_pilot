// Offline tests for src/agent/watcher.js and the watch-from baseline in src/policy/ledger.js.
// tests/fixtures/list-tx.txt is real `list-tx` output: one mined memo at height 4581198.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pollOnce } from "../../src/agent/watcher.js";
import { openLedger, loadLedger, withWatchFromHeight, emptyLedger } from "../../src/policy/ledger.js";

const LIST_TX = readFileSync(new URL("../fixtures/list-tx.txt", import.meta.url), "utf8");
const TXID = "181534918ec79f876e0d25934fcedab80c25b96cee99f98c1f8ea2857569e808";
const MINED_AT = 4581198;

// zdt stand-in: records the calls and returns the given list-tx text.
function fakeZdt(text = LIST_TX) {
  const calls = [];
  return {
    calls,
    sync: async (w) => { calls.push(["sync", w]); },
    enhance: async (w) => { calls.push(["enhance", w]); },
    listTxRaw: async (w) => { calls.push(["listTxRaw", w]); return text; },
  };
}

function freshLedger() {
  return openLedger(join(mkdtempSync(join(tmpdir(), "pp-watch-")), "ledger.json"));
}

// Settles the txid as a rejection, the way handleIntent does, so the watcher treats it as seen.
const markSeen = (ledger, txid) => ledger.recordDecision({
  txid, decision: { allowed: false, code: "BAD_MEMO", reason: "test" }, nowMs: 1,
});

test("a mined memo is handed to onIntent once; the next pass skips it as a replay", async () => {
  const ledger = freshLedger();
  const seen = [];
  const logs = [];
  const onIntent = async (m) => { seen.push(m.txid); markSeen(ledger, m.txid); return { txid: m.txid }; };

  const first = await pollOnce({ zdt: fakeZdt(), ledger, onIntent, log: (l) => logs.push(l) });
  assert.deepEqual(seen, [TXID]);
  assert.equal(first.outcomes.length, 1);

  const second = await pollOnce({ zdt: fakeZdt(), ledger, onIntent, log: (l) => logs.push(l) });
  assert.deepEqual(seen, [TXID], "not handled again");
  assert.equal(second.outcomes.length, 0);
  assert.ok(logs.some((l) => l.includes(`skip ${TXID}: already in ledger (replay)`)));
});

test("each pass runs sync, then enhance, then list-tx: enhance is what makes the memo visible", async () => {
  const zdt = fakeZdt();
  await pollOnce({ zdt, ledger: freshLedger(), onIntent: async () => null });
  assert.deepEqual(zdt.calls, [["sync", "agent"], ["enhance", "agent"], ["listTxRaw", "agent"]]);
});

test("unmined memos wait: no decision before the transaction is mined", async () => {
  const unmined = LIST_TX.replace(`Mined: ${MINED_AT}`, "Unmined");
  const seen = [];
  const out = await pollOnce({ zdt: fakeZdt(unmined), ledger: freshLedger(), onIntent: async (m) => seen.push(m.txid) });
  assert.equal(out.seen, 0);
  assert.deepEqual(seen, []);
});

test("memos mined before watchFromHeight are ignored, so an old authenticated memo cannot buy", async () => {
  const ledger = freshLedger();
  const seen = [];
  const logs = [];
  const out = await pollOnce({
    zdt: fakeZdt(), ledger, minHeight: MINED_AT + 1,
    onIntent: async (m) => seen.push(m.txid), log: (l) => logs.push(l),
  });
  assert.equal(out.seen, 1);
  assert.deepEqual(seen, []);
  assert.equal(ledger.hasTxid(TXID), false, "not recorded, so nothing is burned");
  assert.ok(logs.some((l) => l.includes(`mined at ${MINED_AT}, before watchFromHeight ${MINED_AT + 1}`)));
});

test("watchFromHeight: set once, validated, and it survives a reopen", () => {
  assert.equal(emptyLedger().watchFromHeight, null);
  assert.equal(withWatchFromHeight(emptyLedger(), 4581200).watchFromHeight, 4581200);
  assert.throws(() => withWatchFromHeight(emptyLedger(), -1), TypeError);
  assert.throws(() => withWatchFromHeight(emptyLedger(), 1.5), TypeError);

  const path = join(mkdtempSync(join(tmpdir(), "pp-baseline-")), "ledger.json");
  openLedger(path).setWatchFromHeight(4581200);
  assert.equal(openLedger(path).data.watchFromHeight, 4581200);
});

test("a ledger file written before the baseline existed loads with watchFromHeight null", () => {
  const path = join(mkdtempSync(join(tmpdir(), "pp-old-")), "ledger.json");
  writeFileSync(path, JSON.stringify({ version: 1, decisions: [], purchases: [] }));
  assert.equal(loadLedger(path).watchFromHeight, null);
});
