// Wires the watcher, guardrails and fulfilment into one agent. Used by the CLI and the live test.
import { policyConfig, ledgerPath, requireEnv, numberEnv, bitrefillConfig, dryRunEnabled, nlConfig } from "../config.js";
import { openLedger } from "../policy/ledger.js";
import { connectBitrefill } from "../bitrefill/mcpClient.js";
import { createInterpreter } from "../intent/interpret.js";
import * as zdt from "../zcash/devtool.js";
import { pollOnce } from "./watcher.js";
import { handleIntent } from "./handleIntent.js";
import { buildReceipt, writeReceipt } from "./receipt.js";

// Sets the first block the agent acts on, once. Without this, a first run would act on every old
// authenticated memo in the agent wallet (the Phase 2 memo is already there and would buy ₹10).
export async function ensureWatchBaseline(ledger, { log = () => {} } = {}) {
  if (ledger.data.watchFromHeight != null) return ledger.data.watchFromHeight;
  let height = numberEnv("WATCH_FROM_HEIGHT", null);
  if (height == null) {
    await zdt.sync("agent");
    height = (await zdt.chainTipHeight("agent")) + 1;
  }
  ledger.setWatchFromHeight(height);
  log(`[agent] first run: acting on memos mined at height ${height} or later; older memos are ignored`);
  return height;
}

export async function createAgent({ log = console.log, dryRun = dryRunEnabled() } = {}) {
  const cfg = policyConfig();
  const phone = requireEnv("DEMO_PHONE_E164");
  const ledger = openLedger(ledgerPath());
  await ensureWatchBaseline(ledger, { log });
  const client = await connectBitrefill({ ...bitrefillConfig(), log });
  // Phase 9, optional: PP1-NL memos go to Claude for translation only when NL_MEMO=1.
  const nl = nlConfig();
  const interpreter = nl.enabled ? createInterpreter({ apiKey: nl.apiKey, model: nl.model }) : null;

  return {
    cfg,
    ledger,
    client,
    dryRun,
    interpreter,
    async poll() {
      return pollOnce({
        zdt,
        ledger,
        minHeight: ledger.data.watchFromHeight ?? 0,
        log,
        onIntent: async (m) => {
          const outcome = await handleIntent({ txid: m.txid, memo: m.memo, client, ledger, cfg, phone, dryRun, interpreter, log });
          if (outcome.outcome === "complete") {
            const receipt = buildReceipt({ txid: m.txid, intent: outcome.intent, result: outcome.result, ledgerData: ledger.data, cfg });
            log(`[agent] receipt → ${writeReceipt(receipt)}`);
          }
          return outcome;
        },
      });
    },
    close: () => client.close(),
  };
}
