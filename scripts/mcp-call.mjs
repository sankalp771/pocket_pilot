// Phase 0 helper: call one READ-ONLY tool on Bitrefill's hosted MCP and print the decoded result.
// Tools that spend or mutate (buy-products, update-order, submit-prepayment-step) are refused.
// Usage: node scripts/mcp-call.mjs <tool> ['<json args>'] [--out evidence/<file>.txt]
//   node scripts/mcp-call.mjs get-balances
//   node scripts/mcp-call.mjs search-products '{"query":"Airtel","country":"IN","intent":"..."}'
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { decode } from "@toon-format/toon";

const READ_ONLY = new Set([
  "get-balances", "search-products", "get-product-details", "get-invoice-by-id", "list-invoices",
  "list-saved-fiat-cards", "search_help_articles", "get_help_article", "list_help_articles",
]);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(root, ".env")); } catch { /* fall back to the real environment */ }

const argv = process.argv.slice(2);
const outIdx = argv.indexOf("--out");
const outFile = outIdx >= 0 ? argv.splice(outIdx, 2)[1] : null;
const [tool, rawArgs = "{}"] = argv;
if (!tool) {
  console.error("Usage: node scripts/mcp-call.mjs <tool> ['<json args>'] [--out <file>]");
  process.exit(1);
}
if (!READ_ONLY.has(tool)) {
  console.error(`Refusing "${tool}": this helper only calls read-only tools (${[...READ_ONLY].join(", ")}).`);
  process.exit(1);
}
const args = JSON.parse(rawArgs);

const key = process.env.BITREFILL_API_KEY;
if (!key) {
  console.error("BITREFILL_API_KEY is not set. Put it in .env (see .env.example).");
  process.exit(1);
}
const base = (process.env.BITREFILL_MCP_BASE || "https://api.bitrefill.com/mcp").replace(/\/+$/, "");

const client = new Client({ name: "pocketpilot-mcp-call", version: "0.1.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(base), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }),
);
const res = await client.callTool({ name: tool, arguments: args });
await client.close();

// Results come back as JSON or TOON text; decode whichever it is.
const text = res.content?.find((c) => c.type === "text")?.text ?? "";
let data;
try { data = JSON.parse(text); } catch { try { data = decode(text); } catch { data = text; } }

const out = [
  `$ mcp ${tool} ${JSON.stringify(args)}`,
  `Captured: ${new Date().toISOString()}${res.isError ? "  (isError: true)" : ""}`,
  typeof data === "string" ? data : JSON.stringify(data, null, 2),
].join("\n").replaceAll(key, "<API_KEY>");
console.log(out);
if (outFile) writeFileSync(resolve(root, outFile), out + "\n");
if (res.isError) process.exit(2);
