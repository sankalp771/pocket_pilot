// Phase 0: dump the live tool schemas from Bitrefill's hosted MCP server.
// Read-only (tools/list only, nothing is bought).
// Writes docs/mcp-tools-schema.json (full schemas) and evidence/0-mcp-tools.txt (summary).
// Usage: node scripts/mcp-dump-tools.mjs
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(root, ".env")); } catch { /* fall back to the real environment */ }

const key = process.env.BITREFILL_API_KEY;
if (!key) {
  console.error("BITREFILL_API_KEY is not set. Put it in .env (see .env.example).");
  process.exit(1);
}
// The key goes in the Authorization header. The old /mcp/<API_KEY> URL form has been shut down by Bitrefill.
const base = (process.env.BITREFILL_MCP_BASE || "https://api.bitrefill.com/mcp").replace(/\/+$/, "");

const client = new Client({ name: "pocketpilot-schema-dump", version: "0.1.0" });
try {
  await client.connect(
    new StreamableHTTPClientTransport(new URL(base), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }),
  );
} catch (e) {
  console.error(`Could not connect to ${base}: ${String(e.message).replaceAll(key, "<API_KEY>")}`);
  process.exit(1);
}

const tools = [];
let cursor;
do {
  const page = await client.listTools(cursor ? { cursor } : {});
  tools.push(...page.tools);
  cursor = page.nextCursor;
} while (cursor);
const server = client.getServerVersion();
await client.close();

const capturedAt = new Date().toISOString();
mkdirSync(join(root, "docs"), { recursive: true });
mkdirSync(join(root, "evidence"), { recursive: true });
writeFileSync(
  join(root, "docs", "mcp-tools-schema.json"),
  JSON.stringify({ capturedAt, endpoint: base, auth: "Authorization: Bearer <API_KEY>", server, tools }, null, 2) + "\n",
);

const lines = [
  "Phase 0 step 1 — Bitrefill hosted MCP tools/list",
  `Endpoint: ${base} (Authorization: Bearer <API_KEY>)`,
  `Server: ${server ? `${server.name} ${server.version}` : "unknown"}`,
  `Captured: ${capturedAt}`,
  `Tools: ${tools.length}`,
  "",
];
for (const t of tools) {
  const props = t.inputSchema?.properties ?? {};
  const required = new Set(t.inputSchema?.required ?? []);
  lines.push(`## ${t.name}`);
  if (t.description) lines.push(t.description.split("\n")[0]);
  for (const [name, p] of Object.entries(props)) {
    const type = p.type ?? (p.enum ? "enum" : p.anyOf ? "anyOf" : "?");
    const extra = p.enum ? ` [${p.enum.join(", ")}]` : "";
    lines.push(`  ${required.has(name) ? "*" : " "} ${name}: ${type}${extra}`);
  }
  lines.push("");
}
lines.push("* = required. Full schemas: docs/mcp-tools-schema.json");
writeFileSync(join(root, "evidence", "0-mcp-tools.txt"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
