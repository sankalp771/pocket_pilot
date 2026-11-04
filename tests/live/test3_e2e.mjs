// Phase 4 gate, live. (a) one real PP1 memo → real purchase → receipt linking txid ↔ invoice;
// (b) three on-chain rejections (over-cap, unknown alias, bad auth); (c) restart → replayed txids skipped.
//   LIVE=1 npm run test:e2e              (a)+(b)+(c). (a) spends 1 of 5 purchases and refuses to send
//                                        its memo unless a read-only dry run shows the balance covers it.
//   LIVE=1 npm run test:e2e:rejections   (b)+(c) only. Testnet TAZ, no Bitrefill purchase.
//   LIVE=1 npm run test:e2e:paired       (a)+(c) only: one memo, one purchase. Use after a rejections-only
//                                        run has already written evidence/4-rejections.txt (minimal spend).
// Writes evidence/4-rejections.txt (when (b) ran), evidence/4-e2e.txt (when (a) ran), evidence/receipts/<txid>.json.
// Refuses the paired purchase if evidence/4-e2e.txt already exists, unless FORCE_PURCHASE=1.
// Sends are spaced 4 min apart: change from one send must get confirmations before it can be spent.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { ROOT, policyConfig, requireEnv, numberEnv, ledgerPath } from "../../src/config.js";
import { encodeIntent } from "../../src/intent/schema.js";
import { authTag } from "../../src/intent/auth.js";
import { loadLedger } from "../../src/policy/ledger.js";
import { fulfil, maskPhone } from "../../src/bitrefill/fulfil.js";
import { createAgent } from "../../src/agent/runtime.js";
import * as zdt from "../../src/zcash/devtool.js";

const SPACING_MS = 4 * 60_000;
const POLL_MS = 15_000;
const DECIDE_DEADLINE_MS = 15 * 60_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (process.env.LIVE !== "1") {
  console.error("Refusing to run: set LIVE=1 (sends real testnet transactions; the full run also buys a real top-up).");
  process.exit(2);
}

const rejectionsOnly = process.argv.includes("--rejections-only");
const pairedOnly = process.argv.includes("--paired-only");
if (rejectionsOnly && pairedOnly) {
  console.error("Pick one of --rejections-only / --paired-only (or neither for the full run).");
  process.exit(2);
}
const mode = rejectionsOnly ? "rejections-only (no Bitrefill purchase)"
  : pairedOnly ? "paired-only (one purchase + restart; rejections proven in an earlier run)"
    : "full (paired purchase + rejections + restart)";
const e2eFile = join(ROOT, "evidence", "4-e2e.txt");
if (!rejectionsOnly && existsSync(e2eFile) && process.env.FORCE_PURCHASE !== "1") {
  console.error(`${e2eFile} already exists, so the Phase 4 purchase was already made. Set FORCE_PURCHASE=1 to buy again.`);
  process.exit(2);
}
const secret = requireEnv("INTENT_SECRET");
const agentUa = requireEnv("AGENT_UA");
const phone = requireEnv("DEMO_PHONE_E164");
const valueZats = numberEnv("INTENT_VALUE_ZATS", 10_000);
const cfg = policyConfig();
const explorer = (txid) => `https://testnet.zcashexplorer.app/transactions/${txid}`;

const lines = [];
const log = (msg) => { console.log(msg); lines.push(msg); };
const fail = (msg) => { throw new Error(msg); };
const header = (result) => [
  "Phase 4 gate: connected agent on public Zcash testnet (watch → guardrails → fulfil → receipt)",
  `Captured: ${new Date().toISOString().slice(0, 10)} by tests/live/test3_e2e.mjs`,
  `Mode: ${mode}`,
  `Result: ${result}`,
  "",
];

const base = Math.floor(Date.now() / 1000); // fresh nonces, so a re-run never collides with an old one
let sends = 0;

// One memo, user wallet → agent UA. Returns the txid.
async function sendMemo(label, memo) {
  if (sends++ > 0) {
    log(`[e2e] waiting ${SPACING_MS / 60_000} min so the previous change can be spent`);
    await sleep(SPACING_MS);
  }
  await zdt.sync("user");
  const { txid } = await zdt.send({ from: "user", address: agentUa, valueZats, memo });
  log(`[e2e] ${label}: sent ${valueZats} zats, txid ${txid}`);
  return txid;
}

// Runs the agent's own poll until it has recorded a decision for txid.
async function waitForDecision(agent, txid, label) {
  const deadline = Date.now() + DECIDE_DEADLINE_MS;
  while (!agent.ledger.hasTxid(txid)) {
    if (Date.now() > deadline) fail(`${label}: no decision for ${txid} within 15 min`);
    try {
      await agent.poll();
    } catch (err) {
      log(`[e2e] poll failed, retrying: ${err.message}`);
    }
    if (!agent.ledger.hasTxid(txid)) await sleep(POLL_MS);
  }
  return agent.ledger.data.decisions.find((d) => d.txid === txid);
}

// Same fields, tag computed with another secret: must fail the auth check, not the shape check.
function badAuthMemo(n) {
  const fields = { p: "airtel", pv: "10", to: "family_1", n };
  return JSON.stringify({ v: "PP1", ...fields, a: authTag("not-the-intent-secret", fields) });
}

// Restart = a new process with an empty memory, reading only the ledger file on disk.
function runAgentOnce() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(ROOT, "src", "cli", "agent.js"), "--once"], {
      cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
    });
    let output = "";
    child.stdout.on("data", (d) => { output += d; });
    child.stderr.on("data", (d) => { output += d; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}

async function main() {
  const agent = await createAgent({ log });
  let closed = false;
  const close = async () => { if (!closed) { closed = true; await agent.close(); } };
  const txids = [];
  const evidence = { paired: null, rejections: [] };

  try {
    if (!rejectionsOnly) {
      // Read-only preflight: never send a paid intent that the balance cannot cover.
      try {
        await fulfil({ client: agent.client, packageValue: "10", phone, maxInr: cfg.perPurchaseMaxInr, dryRun: true, log });
      } catch (err) {
        fail(`preflight: ${err.code ?? err.name}: ${err.message} No memo was sent; the paired purchase waits for funding.`);
      }
      log("[e2e] preflight: balance covers ₹10 airtel; sending the paired intent");

      const memo = encodeIntent({ p: "airtel", pv: "10", to: "family_1", n: base + 1 }, secret);
      const txid = await sendMemo("(a) paired intent airtel 10 → family_1", memo);
      txids.push(txid);
      const decision = await waitForDecision(agent, txid, "(a) paired");
      const purchase = agent.ledger.data.purchases.find((p) => p.txid === txid);
      if (decision.code !== "ALLOWED" || purchase?.status !== "complete") {
        fail(`(a) paired: decision ${decision.code}, purchase ${purchase?.status ?? "none"}`);
      }
      const receiptRel = `evidence/receipts/${txid}.json`;
      if (!existsSync(join(ROOT, receiptRel))) fail(`(a) paired: no receipt at ${receiptRel}`);
      evidence.paired = { txid, memo, invoiceId: purchase.invoiceId, priceInr: purchase.amountInr, receiptRel };
      log(`[e2e] (a) PASS: txid ${txid} ↔ invoice ${purchase.invoiceId}, ₹${purchase.amountInr}`);
    }

    const rejections = pairedOnly ? [] : [
      { label: "over-cap (pv 500, per-purchase max ₹50)", expect: "OVER_PER_PURCHASE", memo: encodeIntent({ p: "airtel", pv: "500", to: "family_1", n: base + 2 }, secret) },
      { label: "unknown alias (family_9)", expect: "UNKNOWN_ALIAS", memo: encodeIntent({ p: "airtel", pv: "10", to: "family_9", n: base + 3 }, secret) },
      { label: "bad auth tag", expect: "BAD_AUTH", memo: badAuthMemo(base + 4) },
    ];
    for (const r of rejections) {
      const txid = await sendMemo(`(b) ${r.label}`, r.memo);
      txids.push(txid);
      const decision = await waitForDecision(agent, txid, `(b) ${r.label}`);
      const bought = agent.ledger.data.purchases.some((p) => p.txid === txid);
      if (decision.code !== r.expect || bought) fail(`(b) ${r.label}: decision ${decision.code} (expected ${r.expect}), bought=${bought}`);
      evidence.rejections.push({ ...r, txid, code: decision.code });
      log(`[e2e] (b) PASS: ${r.label} → ${decision.code}, txid ${txid}`);
    }

    // (c) restart: a fresh process must skip every txid already in the ledger and buy nothing.
    await close();
    const before = loadLedger(ledgerPath());
    const child = await runAgentOnce();
    const after = loadLedger(ledgerPath());
    const skipped = txids.filter((t) => child.output.includes(`skip ${t}: already in ledger (replay)`));
    evidence.restart = {
      exitCode: child.code,
      skipped: skipped.length,
      sent: txids.length,
      decisions: [before.decisions.length, after.decisions.length],
      purchases: [before.purchases.length, after.purchases.length],
      skipLines: child.output.split("\n").filter((l) => l.includes("already in ledger (replay)")),
    };
    if (child.code !== 0) fail(`(c) restart: agent --once exited ${child.code}`);
    if (skipped.length !== txids.length) fail(`(c) restart: replayed ${skipped.length} of ${txids.length} txids`);
    if (after.decisions.length !== before.decisions.length || after.purchases.length !== before.purchases.length) {
      fail("(c) restart: the ledger changed on restart; something was processed twice");
    }
    log(`[e2e] (c) PASS: restart skipped ${skipped.length} of ${txids.length} txids, ledger unchanged`);
  } finally {
    await close();
  }
  return evidence;
}

function writeEvidence(file, result, evidence) {
  mkdirSync(join(ROOT, "evidence"), { recursive: true });
  const body = [...header(result), ...lines, ""];
  if (evidence?.paired && file.endsWith("4-e2e.txt")) {
    const p = evidence.paired;
    body.push(
      "Paired purchase (gate a):",
      `  memo: ${p.memo}`,
      `  txid: ${p.txid}`,
      `  explorer: ${explorer(p.txid)}`,
      `  invoice: ${p.invoiceId}, price ₹${p.priceInr}, recipient ${maskPhone(phone)}`,
      `  receipt: ${p.receiptRel}`,
      "",
    );
    if (evidence.restart && pairedOnly) {
      const s = evidence.restart;
      body.push(
        "Restart replay (gate c): node src/cli/agent.js --once, fresh process",
        `  exit code ${s.exitCode}; replayed ${s.skipped} of ${s.sent} txids; decisions ${s.decisions[0]} → ${s.decisions[1]}; purchases ${s.purchases[0]} → ${s.purchases[1]}`,
        ...s.skipLines.map((l) => `  ${l.trim()}`),
        "",
      );
    }
  }
  if (evidence?.rejections?.length && file.endsWith("4-rejections.txt")) {
    body.push("On-chain rejections (gate b):");
    for (const r of evidence.rejections) {
      body.push(`  ${r.label}`, `    txid: ${r.txid}`, `    explorer: ${explorer(r.txid)}`, `    decision: ${r.code}`, `    memo: ${r.memo}`);
    }
    if (evidence.restart) {
      const s = evidence.restart;
      body.push(
        "",
        "Restart replay (gate c): node src/cli/agent.js --once, fresh process",
        `  exit code ${s.exitCode}; replayed ${s.skipped} of ${s.sent} txids; decisions ${s.decisions[0]} → ${s.decisions[1]}; purchases ${s.purchases[0]} → ${s.purchases[1]}`,
        ...s.skipLines.map((l) => `  ${l.trim()}`),
      );
    }
    body.push("");
  }
  writeFileSync(file, body.join("\n"));
  console.log(`evidence → ${file}`);
}

try {
  const evidence = await main();
  if (!pairedOnly) writeEvidence(join(ROOT, "evidence", "4-rejections.txt"), "PASS", evidence);
  if (!rejectionsOnly) writeEvidence(e2eFile, "PASS", evidence);
  console.log("[e2e] PASS");
} catch (err) {
  log(`[e2e] FAIL: ${err.message}`);
  writeEvidence(join(ROOT, "evidence", "4-e2e-error.txt"), "FAIL", null);
  process.exitCode = 1;
}
