// R1: watch the agent wallet. One pass = sync → enhance → list-tx, then hand each new, mined,
// text memo to onIntent exactly once. A txid counts as seen once it is in the ledger, and the
// ledger is saved before any purchase, so a restart does not replay it.
import { incomingMemos } from "../zcash/memoParser.js";

export async function pollOnce({ zdt, ledger, onIntent, minHeight = 0, wallet = "agent", log = () => {} }) {
  await zdt.sync(wallet);
  await zdt.enhance(wallet);
  // Unmined memos wait: a decision is only made on a confirmed transaction.
  const memos = incomingMemos(await zdt.listTxRaw(wallet))
    .filter((m) => m.mined)
    .sort((a, b) => a.height - b.height || a.output - b.output);

  const outcomes = [];
  for (const m of memos) {
    if (m.height < minHeight) {
      log(`[agent] skip ${m.txid}: mined at ${m.height}, before watchFromHeight ${minHeight}`);
      continue;
    }
    if (ledger.hasTxid(m.txid)) {
      log(`[agent] skip ${m.txid}: already in ledger (replay)`);
      continue;
    }
    outcomes.push(await onIntent(m));
  }
  return { seen: memos.length, outcomes };
}
