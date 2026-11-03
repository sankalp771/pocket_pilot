/**
 * Test 3: Connected Shielded-Intent-to-Commerce Loop & Anti-Replay
 * Go/No-Go Priority 2:
 * Connect Test 1 + Test 2: Ensure an incoming Zcash shielded intent triggers
 * Bitrefill fulfillment under the policy engine, and prove that replay attacks FAIL.
 */

const { GuardrailEngine } = require('../guardrails');
const { BitrefillClient } = require('../bitrefillClient');
const { ZcashIntentWatcher } = require('../zcashWatcher');

async function testConnectedLoop() {
  console.log('--- RUNNING GO/NO-GO TEST 3: Connected Intent-to-Commerce & Anti-Replay ---');
  const guardrails = new GuardrailEngine(50.0, 'INR');
  const bitrefill = new BitrefillClient();
  const watcher = new ZcashIntentWatcher();

  console.log('1. User broadcasts Shielded Intent via Zcash NU7 Ironwood pool...');
  const tx = watcher.simulateUserIntent('Airtel', '10', 'family_1');
  const decoded = watcher.parseMemo(tx.rawMemo, tx.txid);

  console.log('2. Policy engine checks budget, nonces & resolves alias...');
  const price = parseFloat(decoded.intent.packageValue);
  const check1 = guardrails.evaluateProposal(price, tx.txid, decoded.intent.nonce);
  if (!check1.allowed) throw new Error(`Initial check rejected: ${check1.reason}`);
  const recipient = guardrails.resolveAlias(decoded.intent.recipientAlias);
  console.log(`   Resolved alias '${decoded.intent.recipientAlias}' -> ${recipient.phone}`);

  console.log('3. Triggering Bitrefill Hosted MCP fulfillment...');
  const invoice = await bitrefill.buyProducts('airtel-india-prepaid', decoded.intent.packageValue, true);
  const completed = await bitrefill.pollInvoiceUntilComplete(invoice.id);
  console.log(`   Order fulfilled! Invoice ID: ${completed.id}, Status: ${completed.status}`);

  console.log('4. Committing spend to ledger...');
  guardrails.commitSpend(price, tx.txid, decoded.intent.nonce, completed.id, decoded.intent.recipientAlias);

  console.log('5. Replay Attack Test: Attempting to process the EXACT SAME Zcash transaction again...');
  const replayCheck = guardrails.evaluateProposal(price, tx.txid, decoded.intent.nonce);
  console.log(`   Replay test result: Allowed=${replayCheck.allowed}, Reason: "${replayCheck.reason}"`);

  if (!replayCheck.allowed) {
    console.log('>>> REPLAY ATTACK SUCCESSFULLY BLOCKED! <<<');
  } else {
    throw new Error('Test 3 Failed: Replay attack was permitted!');
  }

  console.log('>>> TEST 3 PASSED: Connected Intent-to-Commerce & Replay Defense Verified! <<<\n');
}

testConnectedLoop().catch(err => {
  console.error('>>> TEST 3 FAILED:', err.message);
  process.exit(1);
});
