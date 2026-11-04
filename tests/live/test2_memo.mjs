// Phase 2 gate: a PP1 memo round-trips on the public Zcash testnet. Spends ~0.0002 TAZ, no Bitrefill purchase.
// Run: LIVE=1 npm run test:live:memo   → writes evidence/2-txid.txt
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, requireEnv } from "../../src/config.js";
import { sendIntent } from "../../src/cli/send-intent.js";
import { decodeIntent } from "../../src/intent/schema.js";
import { verifyAuthTag } from "../../src/intent/auth.js";
import { incomingMemos, parseListTx } from "../../src/zcash/memoParser.js";
import * as zdt from "../../src/zcash/devtool.js";

const POLL_MS = 15_000;
const DEADLINE_MS = 15 * 60_000;

if (process.env.LIVE !== "1") {
  console.error("Refusing to run: set LIVE=1 (sends a real testnet transaction).");
  process.exit(2);
}

const lines = [];
const log = (msg) => { console.log(msg); lines.push(msg); };
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;

const sent = await sendIntent({ product: "airtel", pv: "10", alias: "family_1", log });
const t0 = Date.now();
let minedSeenAt = null;
let found = null;
let rawBlock = "";

while (Date.now() - t0 < DEADLINE_MS) {
  await zdt.sync("agent");
  await zdt.enhance("agent");
  const raw = await zdt.listTxRaw("agent");
  const tx = parseListTx(raw).find((t) => t.txid === sent.txid);
  if (tx?.mined && minedSeenAt === null) {
    minedSeenAt = Date.now();
    log(`[test2] agent sees tx mined at height ${tx.height} after ${secs(minedSeenAt - t0)}`);
  }
  found = incomingMemos(raw).find((m) => m.txid === sent.txid);
  if (found) {
    const start = raw.indexOf(sent.txid);
    const next = raw.slice(start + 64).search(/\n[0-9a-f]{64}\n/);
    rawBlock = raw.slice(start, next === -1 ? undefined : start + 64 + next);
    break;
  }
  log(`[test2] memo not visible yet (${secs(Date.now() - t0)}), retrying in ${POLL_MS / 1000} s`);
  await new Promise((r) => setTimeout(r, POLL_MS));
}

const fail = (msg) => { log(`[test2] FAIL: ${msg}`); writeEvidence("FAIL"); process.exit(1); };

function writeEvidence(result) {
  const body = [
    "Phase 2 gate: PP1 memo round-trip on public Zcash testnet (zcash-devtool in Docker, server zecrocks)",
    `Captured: ${new Date().toISOString().slice(0, 10)} by tests/live/test2_memo.mjs`,
    `Result: ${result}`,
    "",
    ...lines,
    "",
    "Agent wallet list-tx block for this txid (after sync + enhance):",
    rawBlock.trimEnd() || "(not found)",
    "",
  ].join("\n");
  writeFileSync(join(ROOT, "evidence", "2-txid.txt"), body);
}

if (!found) fail(`memo for ${sent.txid} not decoded within ${secs(DEADLINE_MS)}`);
const latency = Date.now() - t0;
log(`[test2] memo decoded by agent after ${secs(latency)} (send broadcast → sync+enhance+list-tx)`);

const decoded = decodeIntent(found.memo);
if (!decoded.ok) fail(`decode failed: ${decoded.code} ${decoded.reason}`);
const { intent } = decoded;
if (found.memo !== sent.memo) fail("received memo text differs from sent memo");
if (intent.p !== "airtel" || intent.pv !== "10" || intent.to !== "family_1" || intent.n !== sent.nonce) fail("decoded fields differ");
if (!verifyAuthTag(requireEnv("INTENT_SECRET"), intent)) fail("auth tag does not verify");
if (found.valueZats !== sent.valueZats) fail(`value ${found.valueZats} != sent ${sent.valueZats}`);
log(`[test2] decoded: p=${intent.p} pv=${intent.pv} to=${intent.to} n=${intent.n} auth=valid value=${found.valueZats} zats pool=${found.pool} height=${found.height}`);
log("[test2] PASS");
writeEvidence("PASS");
