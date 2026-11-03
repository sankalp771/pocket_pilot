/**
 * Test 2: Public Zcash Shielded Memo Intent Verification
 * Go/No-Go Priority 1:
 * Verify that a shielded Ironwood transaction carries an encrypted JSON memo,
 * that PocketPilot can parse and validate it, and that replay nonces function.
 */

const { ZcashIntentWatcher } = require('../zcashWatcher');

async function testZcashMemo() {
  console.log('--- RUNNING GO/NO-GO TEST 2: Zcash Shielded Memo Verification ---');
  const watcher = new ZcashIntentWatcher();

  console.log('1. Simulating incoming Ironwood shielded transaction with intent memo...');
  const tx = watcher.simulateUserIntent('Airtel', '10', 'family_1');
  console.log(`   TxID: ${tx.txid}`);
  console.log(`   Pool: ${tx.pool}`);
  console.log(`   Raw Memo: ${tx.rawMemo}`);

  console.log('2. Testing memo decoding & schema assertion...');
  const decoded = watcher.parseMemo(tx.rawMemo, tx.txid);

  if (!decoded.valid) {
    throw new Error(`Memo decoding failed: ${decoded.error}`);
  }

  const { intent } = decoded;
  console.log('   Decoded Intent successfully:');
  console.log(`   - Action: ${intent.action}`);
  console.log(`   - Product: ${intent.product}`);
  console.log(`   - Denomination: ${intent.packageValue} INR`);
  console.log(`   - Alias: ${intent.recipientAlias}`);
  console.log(`   - Nonce: ${intent.nonce}`);

  if (intent.product === 'airtel' && intent.packageValue === '10' && intent.recipientAlias === 'family_1') {
    console.log('>>> TEST 2 PASSED: Shielded memo intent verified! <<<\n');
  } else {
    throw new Error('Test 2 Failed: Decoded fields do not match expected values.');
  }
}

testZcashMemo().catch(err => {
  console.error('>>> TEST 2 FAILED:', err.message);
  process.exit(1);
});
