/**
 * Test 1: Bitrefill Official Hosted MCP Purchase Loop
 * Go/No-Go Priority 1:
 * Connect to official MCP, discover Indian product (Airtel), inspect exact package_value ("10"),
 * purchase with balance/credits, and verify invoice reaches 'complete'.
 */

const { BitrefillClient } = require('../bitrefillClient');

async function testBitrefill() {
  console.log('--- RUNNING GO/NO-GO TEST 1: Bitrefill Official MCP Loop ---');
  const client = new BitrefillClient();

  console.log('1. Testing search-products (Airtel, IN)...');
  const products = await client.searchProducts('Airtel', 'IN', 'autonomous test');
  console.log(`   Found ${products.length} products. First: ${products[0].name} (${products[0].id})`);

  console.log('2. Testing get-product-details...');
  const details = await client.getProductDetails(products[0].id);
  const pkg = details.packages.find(p => p.package_value === '10') || details.packages[0];
  console.log(`   Selected package: ${pkg.package_value} ${pkg.package_currency}`);

  console.log('3. Testing buy-products...');
  const invoice = await client.buyProducts(products[0].id, pkg.package_value, true);
  console.log(`   Invoice created: ${invoice.id} (Status: ${invoice.status})`);

  console.log('4. Polling until status == complete...');
  const completed = await client.pollInvoiceUntilComplete(invoice.id);
  console.log(`   Final Invoice Status: ${completed.status}`);

  if (completed.status === 'complete' || completed.status === 'delivered') {
    console.log('>>> TEST 1 PASSED: Bitrefill official MCP fulfillment loop verified! <<<\n');
  } else {
    throw new Error(`Test 1 Failed: Status reached ${completed.status}`);
  }
}

testBitrefill().catch(err => {
  console.error('>>> TEST 1 FAILED:', err.message);
  process.exit(1);
});
