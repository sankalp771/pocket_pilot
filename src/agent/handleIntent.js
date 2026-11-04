// R3 + R4 for one memo: evaluate → record the decision → fulfil → settle.
// The decision is saved before buy-products is sent (for an allowed memo the purchase is saved as
// "pending" too), so a crash mid-purchase leaves the txid marked and the spend counted.
// Outcomes:
//   rejected    a guardrail said no; nothing was sent to Bitrefill
//   not_bought  fulfil stopped before buy-products (lookup, price, balance); releases the cap
//   complete    invoice reached complete
//   failed      buy-products went through and the invoice ended blocked / denied / payment_error
//   incomplete  buy-products was sent but no complete invoice came back (poll timeout, transport
//               error, no invoice id); still counts against the caps. Check it by hand.
//   dry_run     DRY_RUN=1: search, details and the balance check ran, buy-products did not. The txid
//               is still marked as handled; the reservation is released like not_bought.
import { evaluate } from "../policy/guardrails.js";
import { fulfil } from "../bitrefill/fulfil.js";

export async function handleIntent({ txid, memo, client, ledger, cfg, phone, dryRun = false, nowMs = Date.now(), log = () => {} }) {
  // The watcher skips seen txids already; this is the same rule for any other caller.
  if (ledger.hasTxid(txid)) {
    log(`[agent] ${txid} skipped: already in ledger`);
    return { txid, outcome: "replay", code: "REPLAY_TXID", reason: "txid already in the ledger", intent: null };
  }
  const decision = evaluate(ledger.data, { txid, memo }, nowMs, cfg);
  ledger.recordDecision({ txid, decision, nowMs });
  const base = { txid, code: decision.code, reason: decision.reason, intent: decision.intent ?? null };
  if (!decision.allowed) {
    log(`[agent] ${txid} rejected: ${decision.code}: ${decision.reason}`);
    return { ...base, outcome: "rejected" };
  }

  // Records whether buy-products was actually sent, which decides how a failure is counted.
  let buySent = false;
  const tracked = {
    callTool(name, args) {
      if (name === "buy-products") buySent = true;
      return client.callTool(name, args);
    },
  };

  let result;
  try {
    result = await fulfil({
      client: tracked, product: decision.intent.p, packageValue: decision.intent.pv,
      phone, maxInr: decision.maxInr, dryRun, log,
    });
  } catch (err) {
    const outcome = !buySent ? "not_bought" : err.code === "INVOICE_FAILED" ? "failed" : "incomplete";
    ledger.settlePurchase(txid, { status: outcome, invoiceId: err.invoiceId ?? null, priceInr: err.priceInr });
    log(`[agent] ${txid} ${outcome}: ${err.code ?? err.name}: ${err.message}`);
    return { ...base, outcome, code: err.code ?? err.name, reason: err.message };
  }

  if (result.dryRun) {
    ledger.settlePurchase(txid, { status: "not_bought", priceInr: result.priceInr });
    log(`[agent] ${txid} dry run: would buy ${result.productId} "${result.packageValue}" for ₹${result.priceInr} → ${result.phoneMasked}; buy-products not called`);
    return { ...base, outcome: "dry_run", code: "DRY_RUN", result };
  }

  ledger.settlePurchase(txid, { status: "complete", invoiceId: result.invoiceId, priceInr: result.priceInr });
  log(`[agent] ${txid} complete: invoice ${result.invoiceId}, ₹${result.priceInr}`);
  return { ...base, outcome: "complete", result };
}
