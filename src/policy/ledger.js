// R3: JSON ledger at state/ledger.json (ADR 008). Records every processed txid (so a restart
// never re-handles one), every authenticated nonce, and every purchase attempt. Writes are
// atomic: temp file + fsync + rename. A missing file is an empty ledger; an unreadable one
// throws, because silently starting fresh would forget past spends and allow a re-buy.
import { readFileSync, writeFileSync, renameSync, rmSync, mkdirSync, openSync, fsyncSync, closeSync } from "node:fs";
import { dirname } from "node:path";

export const LEDGER_VERSION = 1;
export const PURCHASE_STATUSES = new Set(["pending", "complete", "incomplete", "failed", "not_bought"]);

// watchFromHeight: the first block the agent acts on. Memos mined below it were sent before the
// agent first ran (e.g. an old authenticated memo from Phase 2) and must never trigger a purchase.
export function emptyLedger() {
  return { version: LEDGER_VERSION, watchFromHeight: null, decisions: [], purchases: [] };
}

export function loadLedger(path) {
  let text;
  try { text = readFileSync(path, "utf8"); } catch (err) {
    if (err.code === "ENOENT") return emptyLedger();
    throw err;
  }
  let data;
  try { data = JSON.parse(text); } catch {
    throw new Error(`Ledger ${path} is not valid JSON. Refusing to start with an empty ledger; fix or move the file by hand.`);
  }
  if (data?.version !== LEDGER_VERSION || !Array.isArray(data.decisions) || !Array.isArray(data.purchases)) {
    throw new Error(`Ledger ${path} has an unexpected shape (version ${data?.version}).`);
  }
  return { watchFromHeight: null, ...data };
}

export function saveLedger(path, ledger) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  const fd = openSync(tmp, "w");
  try {
    writeFileSync(fd, `${JSON.stringify(ledger, null, 2)}\n`);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  try { renameSync(tmp, path); } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}

// Pure: returns a new ledger with the decision recorded. For an allowed decision it also
// reserves the purchase as "pending"; the caller saves this BEFORE calling buy-products,
// so a crash mid-purchase leaves the txid marked and the spend counted.
export function recordDecision(ledger, { txid, decision, nowMs }) {
  if (ledger.decisions.some((d) => d.txid === txid)) throw new Error(`txid ${txid} is already in the ledger`);
  const entry = { txid, code: decision.code, atMs: nowMs };
  if (decision.authenticated) entry.nonce = decision.intent.n;
  const next = { ...ledger, decisions: [...ledger.decisions, entry] };
  if (decision.allowed) {
    next.purchases = [...ledger.purchases, {
      txid,
      nonce: decision.intent.n,
      product: decision.intent.p,
      packageValue: decision.intent.pv,
      alias: decision.intent.to,
      amountInr: decision.amountInr,
      atMs: nowMs,
      status: "pending",
      invoiceId: null,
    }];
  }
  return next;
}

// Pure: settles a pending purchase. priceInr (the real quoted price) replaces the reserved amount.
export function settlePurchase(ledger, txid, { status, invoiceId = null, priceInr }) {
  if (!PURCHASE_STATUSES.has(status) || status === "pending") throw new Error(`Cannot settle a purchase as "${status}"`);
  const i = ledger.purchases.findIndex((p) => p.txid === txid);
  if (i < 0) throw new Error(`No purchase for txid ${txid}`);
  const purchase = { ...ledger.purchases[i], status, invoiceId: invoiceId ?? ledger.purchases[i].invoiceId };
  if (priceInr != null) purchase.amountInr = priceInr;
  const purchases = ledger.purchases.slice();
  purchases[i] = purchase;
  return { ...ledger, purchases };
}

// Pure: sets the first block the agent acts on (set once, on the first run).
export function withWatchFromHeight(ledger, height) {
  if (!Number.isSafeInteger(height) || height < 0) throw new TypeError(`watchFromHeight must be a block height, got ${height}`);
  return { ...ledger, watchFromHeight: height };
}

// Convenience for the agent: every mutation is saved before the in-memory copy changes.
export function openLedger(path) {
  let data = loadLedger(path);
  const apply = (next) => { saveLedger(path, next); data = next; return data; };
  return {
    path,
    get data() { return data; },
    hasTxid: (txid) => data.decisions.some((d) => d.txid === txid),
    recordDecision: (args) => apply(recordDecision(data, args)),
    settlePurchase: (txid, result) => apply(settlePurchase(data, txid, result)),
    setWatchFromHeight: (height) => apply(withWatchFromHeight(data, height)),
  };
}
