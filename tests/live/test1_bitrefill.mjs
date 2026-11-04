// Phase 1 live test: one real ₹10 Airtel top-up through Bitrefill's hosted MCP (consumes 1 of the 5/day budget).
//   LIVE=1 node tests/live/test1_bitrefill.mjs     real purchase → evidence/1-invoice.txt
//   node tests/live/test1_bitrefill.mjs --dry-run  search + details + balance check only, nothing bought
//                                                  → evidence/1-dry-run.txt
//   node tests/live/test1_bitrefill.mjs --verify-invoice <id>  read-only get-invoice-by-id for an invoice
//                                                  that an earlier run created → evidence/1-invoice.txt
//                                                  (recovery after NO_INVOICE_ID / POLL_TIMEOUT; never buys again)
// Refuses a second real purchase if evidence/1-invoice.txt already exists, unless FORCE_PURCHASE=1.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, bitrefillConfig, numberEnv } from "../../src/config.js";
import { connectBitrefill } from "../../src/bitrefill/mcpClient.js";
import { fulfil, maskPhone, redact, toRefillInput, invoiceOf, statusOf } from "../../src/bitrefill/fulfil.js";

const dryRun = process.argv.includes("--dry-run");
const verifyIdx = process.argv.indexOf("--verify-invoice");
const verifyId = verifyIdx >= 0 ? process.argv[verifyIdx + 1] : null;
const evidenceFile = join(ROOT, "evidence", dryRun ? "1-dry-run.txt" : "1-invoice.txt");
const PACKAGE_VALUE = "10";

function fail(message, code = 1) {
  console.error(`✖ ${message}`);
  process.exit(code);
}

if (verifyIdx >= 0 && !/^[0-9a-f-]{36}$/.test(verifyId ?? "")) fail("--verify-invoice needs the invoice UUID.");
const buys = !dryRun && !verifyId;
if (buys && process.env.LIVE !== "1") {
  fail("Refusing to spend: this test buys a real ₹10 top-up. Re-run with LIVE=1, or use --dry-run.");
}
if (buys && existsSync(evidenceFile) && process.env.FORCE_PURCHASE !== "1") {
  fail(`${evidenceFile} already exists, so the Phase 1 purchase was already made. Set FORCE_PURCHASE=1 to buy again.`);
}

let config;
try { config = bitrefillConfig(); } catch (err) { fail(err.message); }

let phone = process.env.DEMO_PHONE_E164?.trim();
if (!phone) {
  if (!dryRun) fail("DEMO_PHONE_E164 is not set. Put your own number (with country code) in .env.");
  phone = "910000000000"; // never sent anywhere: the dry run stops before buy-products
  console.log("DEMO_PHONE_E164 not set; dry run uses a placeholder number.");
}
const maxInr = numberEnv("PER_PURCHASE_MAX_INR", 50);

const lines = [];
const log = (line) => { lines.push(line); console.log(`[bitrefill] ${line}`); };
const stamp = new Date().toISOString();
const header = [
  `Phase 1 — Bitrefill rail ${dryRun ? "DRY RUN (nothing bought)" : verifyId ? `READ-ONLY VERIFY of invoice ${verifyId} (nothing bought)` : "LIVE purchase"}`,
  `Captured: ${stamp}`,
  `Product: airtel / package_value "${PACKAGE_VALUE}" / recipient ${maskPhone(phone)} / per-purchase max ₹${maxInr}`,
  "",
];

function writeEvidence(file, sections) {
  mkdirSync(join(ROOT, "evidence"), { recursive: true });
  writeFileSync(file, [...header, "Steps:", ...lines.map((l) => `  ${l}`), "", ...sections].join("\n") + "\n");
  console.log(`evidence → ${file}`);
}

const client = await connectBitrefill({ ...config, log });
try {
  if (verifyId) {
    // The purchase already happened in an earlier run (its buy-products response is in
    // evidence/1-invoice-error.txt). This only reads the invoice back and records it.
    log(`get-invoice-by-id: ${verifyId}`);
    const raw = await client.callTool("get-invoice-by-id", { invoice_id: verifyId });
    const invoice = invoiceOf(raw);
    const summary = {
      invoiceId: invoice?.invoice_id ?? invoice?.id ?? verifyId,
      invoiceStatus: statusOf(invoice),
      orderStatus: invoice?.orders?.[0]?.status ?? null,
      recoveredFrom: "evidence/1-invoice-error.txt (buy-products response of the same invoice)",
    };
    writeEvidence(evidenceFile, [
      "Result:", JSON.stringify(summary, null, 2), "",
      "Raw get-invoice-by-id response (redacted: no codes, tokens or full phone number):",
      JSON.stringify(redact(raw, toRefillInput(phone)), null, 2),
    ]);
    if (summary.invoiceStatus !== "complete") fail(`invoice ${verifyId} is ${summary.invoiceStatus}, not complete`, 2);
    console.log(`✔ invoice ${summary.invoiceId} is ${summary.invoiceStatus} (order: ${summary.orderStatus ?? "n/a"})`);
    process.exit(0);
  }
  const result = await fulfil({ client, product: "airtel", packageValue: PACKAGE_VALUE, phone, maxInr, dryRun, log });
  const { raw, ...summary } = result;
  writeEvidence(evidenceFile, [
    "Result:", JSON.stringify(summary, null, 2), "",
    "Raw responses (redacted: no codes, tokens or full phone number):", JSON.stringify(raw, null, 2),
  ]);
  if (!dryRun) {
    console.log(`✔ invoice ${result.invoiceId} is ${result.invoiceStatus} (order: ${result.orderStatus ?? "n/a"})`);
    console.log(`Cross-verify: npx -y @bitrefill/cli --json get-invoice-by-id --invoice_id ${result.invoiceId} > evidence/1-cli-verify.txt`);
  } else {
    console.log("✔ dry run passed: product, package, price cap and balance all check out.");
  }
} catch (err) {
  const code = err.code ?? err.name;
  // A failed live run can still have created an invoice (e.g. POLL_TIMEOUT); keep its id and redacted responses.
  const errorFile = dryRun ? evidenceFile : join(ROOT, "evidence", "1-invoice-error.txt");
  writeEvidence(errorFile, [
    `Stopped: ${code}: ${err.message}`,
    ...(err.invoiceId ? [`Invoice id: ${err.invoiceId}`] : []),
    ...(err.raw ? ["", "Raw responses (redacted):", JSON.stringify(redact(err.raw), null, 2)] : []),
  ]);
  fail(`${code}: ${err.message}`, 2);
} finally {
  await client.close();
}
