/**
 * PocketPilot Guardrail & Private Alias Engine (Lane 1)
 * Enforces deterministic budget caps, anti-replay nonces, and alias resolution.
 */

class GuardrailEngine {
  constructor(dailyCap = 50.0, currency = "INR") {
    this.dailyCap = dailyCap;
    this.currency = currency;
    this.spentToday = 0.0;
    this.minCooldownSeconds = 10;
    this.lastTransactionTime = 0;

    // In-memory anti-replay cache (in production backed by SQLite)
    this.seenNonces = new Set();
    this.seenTxids = new Set();
    this.auditLedger = [];

    // Pre-registered local aliases (NEVER exposed in memo or LLM prompt)
    this.aliasRegistry = {
      "family_1": {
        phone: "+919842107123",
        carrier: "Airtel",
        description: "Mom's Prepaid Line"
      },
      "family_2": {
        phone: "+919842108456",
        carrier: "Jio",
        description: "Emergency SIM"
      }
    };
  }

  /**
   * Resolves a private alias to real phone number.
   * @param {string} alias - e.g. "family_1"
   */
  resolveAlias(alias) {
    const entry = this.aliasRegistry[alias];
    if (!entry) {
      throw new Error(`Alias '${alias}' not found in local private registry. Refusing execution.`);
    }
    return entry;
  }

  /**
   * Checks if an incoming Zcash intent has already been executed.
   */
  checkReplay(txid, nonce) {
    if (this.seenTxids.has(txid)) {
      return { isReplay: true, reason: `Transaction ID ${txid} already processed.` };
    }
    if (this.seenNonces.has(nonce)) {
      return { isReplay: true, reason: `Nonce ${nonce} already consumed.` };
    }
    return { isReplay: false };
  }

  /**
   * Evaluates if a proposed purchase satisfies guardrails.
   */
  evaluateProposal(amount, txid, nonce) {
    // 1. Replay check
    const replay = this.checkReplay(txid, nonce);
    if (replay.isReplay) {
      return { allowed: false, reason: replay.reason };
    }

    // 2. Velocity check
    const now = Date.now();
    const timeSinceLast = (now - this.lastTransactionTime) / 1000;
    if (this.lastTransactionTime > 0 && timeSinceLast < this.minCooldownSeconds) {
      return {
        allowed: false,
        reason: `Velocity limit triggered: Wait ${Math.ceil(this.minCooldownSeconds - timeSinceLast)}s before next transaction.`
      };
    }

    // 3. Amount sanity check
    if (amount <= 0) {
      return { allowed: false, reason: `Invalid purchase amount: ₹${amount}` };
    }

    // 4. Daily Cap check
    if (this.spentToday + amount > this.dailyCap) {
      const remaining = Math.max(0, this.dailyCap - this.spentToday);
      return {
        allowed: false,
        reason: `Daily budget exceeded! Attempted: ₹${amount}, Remaining cap: ₹${remaining.toFixed(2)} ${this.currency}.`
      };
    }

    return {
      allowed: true,
      reason: `Proposal approved. Within daily cap (${(this.spentToday + amount).toFixed(2)} / ${this.dailyCap} ${this.currency}).`
    };
  }

  /**
   * Commits the executed intent and links TxID to Bitrefill Invoice ID.
   */
  commitSpend(amount, txid, nonce, invoiceId, alias) {
    this.spentToday += amount;
    this.lastTransactionTime = Date.now();
    this.seenTxids.add(txid);
    this.seenNonces.add(nonce);

    this.auditLedger.push({
      timestamp: new Date().toISOString(),
      zcashTxid: txid,
      bitrefillInvoiceId: invoiceId,
      alias,
      amount,
      currency: this.currency
    });
  }

  getStatus() {
    return {
      dailyCap: this.dailyCap,
      spentToday: this.spentToday,
      remainingBudget: Math.max(0, this.dailyCap - this.spentToday),
      currency: this.currency,
      totalProcessed: this.auditLedger.length
    };
  }
}

module.exports = { GuardrailEngine };
