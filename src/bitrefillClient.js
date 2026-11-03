/**
 * Bitrefill Official Hosted MCP Client
 * Interacts with https://api.bitrefill.com/mcp using official tool primitives.
 */

const https = require('https');

class BitrefillClient {
  constructor(apiKey = process.env.BITREFILL_API_KEY, mcpEndpoint = 'https://api.bitrefill.com/mcp') {
    this.apiKey = apiKey;
    this.mcpEndpoint = mcpEndpoint;
    this.isMockMode = !this.apiKey || this.apiKey === 'YOUR_BITREFILL_API_KEY_HERE';
  }

  /**
   * Executes a tool on the official Bitrefill Hosted MCP server.
   * Supports both MCP JSON-RPC format and REST fallback.
   */
  async callMcpTool(toolName, params) {
    if (this.isMockMode) {
      return this._mockMcpTool(toolName, params);
    }

    return new Promise((resolve, reject) => {
      const url = new URL(this.mcpEndpoint);
      const postData = JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: {
          name: toolName,
          arguments: params
        }
      });

      const options = {
        hostname: url.hostname,
        port: 443,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'User-Agent': 'PocketPilot-Agent/2.0'
        }
      };

      const req = https.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.error) {
              reject(new Error(`MCP Tool Error: ${parsed.error.message || JSON.stringify(parsed.error)}`));
            } else {
              resolve(parsed.result || parsed);
            }
          } catch (e) {
            reject(new Error(`Failed to parse MCP response: ${data}`));
          }
        });
      });

      req.on('error', err => reject(err));
      req.write(postData);
      req.end();
    });
  }

  // --- Convenience Wrappers around Official MCP Tools ---

  /**
   * Official Tool: search-products
   */
  async searchProducts(query = 'Airtel', country = 'IN', intent = 'autonomous demo top-up') {
    const res = await this.callMcpTool('search-products', { query, country, intent });
    return res.products || res.data || res;
  }

  /**
   * Official Tool: get-product-details
   */
  async getProductDetails(productId) {
    const res = await this.callMcpTool('get-product-details', { product_id: productId });
    return res.product || res.data || res;
  }

  /**
   * Official Tool: buy-products
   */
  async buyProducts(productId, packageValue = '10', autoPay = true) {
    const params = {
      products: [{
        product_id: productId,
        package_value: packageValue,
        quantity: 1
      }],
      auto_pay: autoPay,
      payment_method: 'balance'
    };
    const res = await this.callMcpTool('buy-products', params);
    return res.invoice || res.data || res;
  }

  /**
   * Official Tool: get-invoice-by-id
   */
  async getInvoiceById(invoiceId) {
    const res = await this.callMcpTool('get-invoice-by-id', { invoice_id: invoiceId });
    return res.invoice || res.data || res;
  }

  /**
   * Polls get-invoice-by-id until status is 'complete' (delivered).
   */
  async pollInvoiceUntilComplete(invoiceId, maxAttempts = 10, intervalMs = 2500) {
    for (let i = 0; i < maxAttempts; i++) {
      const inv = await this.getInvoiceById(invoiceId);
      if (inv.status === 'complete' || inv.status === 'delivered') {
        return inv;
      }
      if (inv.status === 'failed' || inv.status === 'cancelled') {
        throw new Error(`Invoice failed with status: ${inv.status}`);
      }
      await new Promise(r => setTimeout(r, intervalMs));
    }
    return await this.getInvoiceById(invoiceId);
  }

  // --- High-Fidelity Mock for Offline Dev & Regtest ---
  _mockMcpTool(toolName, params) {
    if (toolName === 'search-products') {
      return Promise.resolve({
        products: [
          {
            id: 'airtel-india-prepaid',
            name: 'Airtel India Prepaid Talktime',
            country: 'IN',
            currency: 'INR',
            packages: [
              { package_value: '10', package_currency: 'INR', payment_price: '0.11', payment_currency: 'USD' },
              { package_value: '50', package_currency: 'INR', payment_price: '0.55', payment_currency: 'USD' }
            ]
          }
        ]
      });
    }

    if (toolName === 'get-product-details') {
      return Promise.resolve({
        product: {
          id: params.product_id || 'airtel-india-prepaid',
          name: 'Airtel India Prepaid Talktime',
          packages: [
            { package_value: '10', package_currency: 'INR', payment_price: '0.11', payment_currency: 'USD' }
          ]
        }
      });
    }

    if (toolName === 'buy-products') {
      const mockId = `inv_01jc9z${Math.random().toString(36).substring(2, 8)}`;
      return Promise.resolve({
        invoice: {
          id: mockId,
          status: 'pending',
          currency: 'INR',
          total: 10.0,
          payment_method: 'balance'
        }
      });
    }

    if (toolName === 'get-invoice-by-id') {
      return Promise.resolve({
        invoice: {
          id: params.invoice_id,
          status: 'complete',
          total: 10.0,
          orders: [{
            id: `ord_${Math.random().toString(36).substring(2, 8)}`,
            status: 'delivered',
            redemption_info: {
              pin: '9842-XXXX-7123',
              instructions: 'Talktime credited to recipient line'
            }
          }]
        }
      });
    }

    return Promise.resolve({ success: true });
  }
}

module.exports = { BitrefillClient };
