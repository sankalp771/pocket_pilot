// Read-only check of the REST v2 fallback (src/bitrefill/restFallback.js): ping, balance, and
// one invoice read back over REST and, for comparison, over the hosted MCP. Buys nothing.
// Use it to check an unfinished purchase when the MCP is down (ADR 014, ADR 020).
// Usage: npm run bitrefill:rest-check -- [--invoice <id>] [--out evidence/<file>.txt]
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, requireEnv, bitrefillConfig } from "../src/config.js";
import { connectBitrefillRest, summarizeRestInvoice } from "../src/bitrefill/restFallback.js";
import { connectBitrefill } from "../src/bitrefill/mcpClient.js";
import { invoiceOf, statusOf } from "../src/bitrefill/fulfil.js";

const { values } = parseArgs({ options: { invoice: { type: "string" }, out: { type: "string" } } });
const apiKey = requireEnv("BITREFILL_API_KEY");
const lines = [];
const say = (line) => { console.log(line); lines.push(line); };

const rest = connectBitrefillRest({
  apiKey,
  baseUrl: process.env.BITREFILL_REST_BASE?.trim() || undefined,
  phone: process.env.DEMO_PHONE_E164,
});
say(`$ npm run bitrefill:rest-check${values.invoice ? ` -- --invoice ${values.invoice}` : ""}`);
say(`Captured: ${new Date().toISOString()} (read-only: GET requests and MCP read tools only)`);

let failed = false;
const step = async (label, fn) => {
  try { say(`${label}: ${JSON.stringify(await fn())}`); } catch (err) { failed = true; say(`${label}: FAILED ${err.message}`); }
};

await step("REST GET /ping", () => rest.ping());
await step("REST GET /accounts/balance", () => rest.balance());

if (values.invoice) {
  await step(`REST GET /invoices/${values.invoice}`, async () => summarizeRestInvoice(await rest.getInvoice(values.invoice)));
  let mcp;
  try {
    mcp = await connectBitrefill(bitrefillConfig());
    const invoice = invoiceOf(await mcp.callTool("get-invoice-by-id", { invoice_id: values.invoice }));
    say(`MCP get-invoice-by-id: ${JSON.stringify({
      invoiceStatus: statusOf(invoice),
      ordersDeliveryStatus: invoice?.orders_delivery_status ?? null,
      orders: (invoice?.orders ?? []).map((o) => o.status),
    })}`);
  } catch (err) {
    say(`MCP get-invoice-by-id: unavailable (${err.message}); the REST read-back above stands on its own`);
  } finally {
    await mcp?.close();
  }
}

const out = lines.join("\n").replaceAll(apiKey, "<API_KEY>") + "\n";
if (values.out) writeFileSync(resolve(ROOT, values.out), out);
process.exit(failed ? 1 : 0);
