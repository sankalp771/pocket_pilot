// Plain-language lines for `npm run demo`. Pure: callers pass everything in and print the result.
// No phone number (only the masked one), no secrets.
import { usage } from "../policy/guardrails.js";
import { explorerUrl } from "../zcash/devtool.js";

const short = (s, head = 10, tail = 8) => (s && s.length > head + tail + 1 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s);

export function usageLine(ledgerData, cfg, nowMs = Date.now()) {
  const u = usage(ledgerData, nowMs, cfg);
  return `Today (IST): ₹${u.spentTodayInr} of ₹${cfg.dailyCapInr} spent, ${u.purchasesToday} of ${cfg.maxPurchasesPerDay} purchases used`;
}

export function introLines({ cfg, ledgerData, dryRun, agentUa, phoneMasked, intervalSeconds, nowMs = Date.now() }) {
  return [
    "─── PocketPilot demo ───",
    "Zcash is the private command rail; Bitrefill is the fulfilment rail.",
    dryRun
      ? "Mode: DRY RUN (DRY_RUN=1). Every step runs except buy-products; nothing is bought."
      : "Mode: LIVE. An allowed memo buys a real top-up from the Bitrefill balance.",
    `Watching agent wallet ${short(agentUa, 12, 8)} on the public NU7 testnet, every ${intervalSeconds} s; memos mined at height ${ledgerData.watchFromHeight ?? "?"} or later.`,
    `Guardrails (code, not prompts): ₹${cfg.dailyCapInr}/day, ₹${cfg.perPurchaseMaxInr} per purchase, ${cfg.maxPurchasesPerDay} purchases/day, ${cfg.cooldownSeconds} s cooldown, HMAC auth tag, txid + nonce replay check.`,
    usageLine(ledgerData, cfg, nowMs),
    `Alias family_1 → ${phoneMasked} (resolved here; the number is never on-chain).`,
    "In another terminal: npm run send-intent -- --alias family_1 --pv 10",
  ];
}

export function outcomeLines(o) {
  const id = short(o.txid);
  switch (o.outcome) {
    case "rejected":
      return [`✗ ${id} refused by code: ${o.code} (${o.reason}). Nothing was sent to Bitrefill.`];
    case "dry_run":
      return [`✓ ${id} passed every guardrail; Bitrefill quoted ₹${o.result.priceInr} for "${o.result.packageValue}" → ${o.result.phoneMasked}.`,
        "  DRY RUN stopped before buy-products. Set DRY_RUN=0 in .env to buy for real."];
    case "complete":
      return [`✓ ${id} bought: invoice ${o.result.invoiceId} is ${o.result.invoiceStatus} (order ${o.result.orderStatus ?? "n/a"}), ₹${o.result.priceInr}.`,
        `  Receipt evidence/receipts/${o.txid}.json links the public txid to the invoice. Explorer: ${explorerUrl(o.txid)}`];
    case "replay":
      return [`– ${id} already handled before; skipped (replay protection).`];
    case "not_bought":
      return [`– ${id} allowed but not bought: ${o.code} (${o.reason}). buy-products was not called; the cap is released.`];
    default: // failed, incomplete
      return [`! ${id} ${o.outcome}: ${o.code} (${o.reason}). Counts against today's caps; check the invoice read-only before anything else.`];
  }
}
