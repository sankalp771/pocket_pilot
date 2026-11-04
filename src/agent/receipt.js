// R5: the private receipt for one completed purchase. It links the public txid to the Bitrefill
// invoice. The phone number stays masked, and no codes or redemption data reach this file
// (fulfil.js already redacts them before returning).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../config.js";
import { explorerUrl } from "../zcash/devtool.js";
import { usage } from "../policy/guardrails.js";

export const RECEIPT_DIR = join(ROOT, "evidence", "receipts");

export function buildReceipt({ txid, intent, result, ledgerData, cfg, nowMs = Date.now() }) {
  const u = usage(ledgerData, nowMs, cfg);
  return {
    txid,
    explorerUrl: explorerUrl(txid),
    product: intent.p,
    packageValue: intent.pv,
    alias: intent.to,
    nonce: intent.n,
    invoiceId: result.invoiceId,
    invoiceStatus: result.invoiceStatus,
    orderStatus: result.orderStatus,
    priceInr: result.priceInr,
    phoneMasked: result.phoneMasked,
    remainingCapInr: u.remainingInr,
    purchasesToday: u.purchasesToday,
    issuedAt: new Date(nowMs).toISOString(),
  };
}

export function writeReceipt(receipt, dir = RECEIPT_DIR) {
  if (!/^[0-9a-f]{64}$/.test(receipt.txid)) throw new TypeError("receipt txid must be 64 hex characters");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${receipt.txid}.json`);
  writeFileSync(file, `${JSON.stringify(receipt, null, 2)}\n`);
  return file;
}
