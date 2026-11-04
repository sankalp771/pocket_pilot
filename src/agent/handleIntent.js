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
//   deferred    PP1-NL only: the interpreter was unreachable (network, 5xx). Nothing is recorded, so the
//               memo is tried again on the next pass.
import { evaluate } from "../policy/guardrails.js";
import { fulfil } from "../bitrefill/fulfil.js";
import { encodeIntent } from "../intent/schema.js";
import { isNlMemo, decodeNlMemo, verifyNlAuthTag, toPp1Fields } from "../intent/nl.js";
import { UNCLEAR_CODES } from "../intent/interpret.js";

// PP1-NL (Phase 9): auth tag and nonce are checked BEFORE the model is asked anything, so an
// unauthenticated memo costs no model call and the model only ever sees signed text. The answer is
// re-encoded as a PP1 memo and judged by the same guardrails; the model never decides (ADR 022).
// Returns { memo } to continue with, or { reject } / { deferred } to stop here.
async function translateNl({ memo, ledger, cfg, interpreter, log }) {
  const decoded = decodeNlMemo(memo);
  if (!decoded.ok) return { reject: { allowed: false, code: decoded.code, reason: decoded.reason } };
  const { nl } = decoded;
  if (!cfg.secret || !verifyNlAuthTag(cfg.secret, nl)) {
    return { reject: { allowed: false, code: "BAD_AUTH", reason: "auth tag does not match INTENT_SECRET (text + nonce); the model was not called" } };
  }
  const authed = { authenticated: true, intent: { n: nl.n } };
  if (ledger.data.decisions.some((d) => d.nonce === nl.n)) {
    return { reject: { allowed: false, code: "REPLAY_NONCE", reason: `nonce ${nl.n} already used; the model was not called`, ...authed } };
  }
  log(`[agent] PP1-NL text (signed, no phone number): "${nl.t}" → asking ${interpreter.model}`);
  let answer;
  try {
    answer = await interpreter.interpret(nl.t, { allowedProducts: cfg.allowedProducts, allowedPackages: cfg.allowedPackages });
  } catch (err) {
    if (UNCLEAR_CODES.has(err.code)) return { reject: { allowed: false, code: "NL_UNCLEAR", reason: err.message, ...authed }, nl: { text: nl.t } };
    return { deferred: { code: "NL_UNAVAILABLE", reason: `${err.name}: ${err.message}` }, nl: { text: nl.t } };
  }
  const fields = toPp1Fields(answer);
  if (!fields.ok) return { reject: { allowed: false, code: fields.code, reason: fields.reason, ...authed }, nl: { text: nl.t, answer } };
  log(`[agent] PP1-NL interpreted as product=${fields.fields.p} pv=${fields.fields.pv} to=${fields.fields.to}; guardrails decide next`);
  return { memo: encodeIntent({ ...fields.fields, n: nl.n }, cfg.secret), nl: { text: nl.t, answer, fields: fields.fields } };
}

export async function handleIntent({ txid, memo, client, ledger, cfg, phone, dryRun = false, interpreter = null, nowMs = Date.now(), log = () => {} }) {
  // The watcher skips seen txids already; this is the same rule for any other caller.
  if (ledger.hasTxid(txid)) {
    log(`[agent] ${txid} skipped: already in ledger`);
    return { txid, outcome: "replay", code: "REPLAY_TXID", reason: "txid already in the ledger", intent: null };
  }

  let nl = null;
  let effectiveMemo = memo;
  if (interpreter && isNlMemo(memo)) {
    const t = await translateNl({ memo, ledger, cfg, interpreter, log });
    nl = t.nl ?? null;
    if (t.deferred) {
      log(`[agent] ${txid} deferred: ${t.deferred.code}: ${t.deferred.reason}`);
      return { txid, outcome: "deferred", code: t.deferred.code, reason: t.deferred.reason, intent: null, nl };
    }
    if (t.reject) {
      ledger.recordDecision({ txid, decision: t.reject, nowMs });
      log(`[agent] ${txid} rejected: ${t.reject.code}: ${t.reject.reason}`);
      return { txid, outcome: "rejected", code: t.reject.code, reason: t.reject.reason, intent: null, nl };
    }
    effectiveMemo = t.memo;
  }

  const decision = evaluate(ledger.data, { txid, memo: effectiveMemo }, nowMs, cfg);
  ledger.recordDecision({ txid, decision, nowMs });
  const base = { txid, code: decision.code, reason: decision.reason, intent: decision.intent ?? null, nl };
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
