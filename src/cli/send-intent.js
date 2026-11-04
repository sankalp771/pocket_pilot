// Sender CLI (R6): build a PP1 memo, sign it, send INTENT_VALUE_ZATS + memo from the user wallet to AGENT_UA.
// Usage: npm run send-intent -- --alias family_1 --pv 10 [--product airtel]
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { requireEnv, numberEnv } from "../config.js";
import { encodeIntent } from "../intent/schema.js";
import * as zdt from "../zcash/devtool.js";

export async function sendIntent({ product = "airtel", pv, alias, nonce = Math.floor(Date.now() / 1000), log = console.log }) {
  const secret = requireEnv("INTENT_SECRET");
  const agentUa = requireEnv("AGENT_UA");
  const valueZats = numberEnv("INTENT_VALUE_ZATS", 10_000);
  const memo = encodeIntent({ p: product, pv, to: alias, n: nonce }, secret);

  log(`[send-intent] memo (${Buffer.byteLength(memo)} bytes): ${memo}`);
  log("[send-intent] syncing user wallet...");
  await zdt.sync("user");
  log(`[send-intent] sending ${valueZats} zats to agent ${agentUa.slice(0, 12)}…${agentUa.slice(-6)}`);
  const { txid } = await zdt.send({ from: "user", address: agentUa, valueZats, memo });
  log(`[send-intent] txid ${txid}`);
  log(`[send-intent] explorer ${zdt.explorerUrl(txid)}`);
  return { txid, memo, nonce, valueZats };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    alias: { type: "string" }, pv: { type: "string" }, product: { type: "string", default: "airtel" },
  } });
  if (!values.alias || !values.pv) {
    console.error("usage: npm run send-intent -- --alias family_1 --pv 10 [--product airtel]");
    process.exit(2);
  }
  sendIntent({ product: values.product, pv: values.pv, alias: values.alias })
    .catch((err) => { console.error(`[send-intent] FAILED: ${err.message}`); process.exit(1); });
}
