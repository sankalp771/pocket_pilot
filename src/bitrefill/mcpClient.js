// Client for Bitrefill's official hosted MCP (Streamable HTTP, API key in the Authorization header).
// Live schemas: docs/mcp-tools-schema.json.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import { decode } from "@toon-format/toon";

export const TIMEOUT_MS = 15_000;
export const RETRY_DELAYS_MS = [1_000, 3_000, 9_000];

// Never retried. A timeout or 5xx after the request left may still have created an invoice,
// and a blind retry would buy twice.
export const NON_IDEMPOTENT_TOOLS = new Set(["buy-products", "update-order", "submit-prepayment-step"]);

export class McpToolError extends Error {
  constructor(tool, message, data) {
    super(`${tool} failed: ${message}`);
    this.name = "McpToolError";
    this.tool = tool;
    this.data = data;
  }
}

const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Tool results arrive as JSON or TOON text.
export function decodeToolText(text) {
  try { return JSON.parse(text); } catch { /* not JSON */ }
  try { return decode(text); } catch { /* not TOON either */ }
  return text;
}

// 429, 5xx, request timeouts and network failures are worth retrying for read-only tools.
export function isRetryable(err) {
  const code = err?.code;
  if (err instanceof McpError) return code === ErrorCode.RequestTimeout;
  if (typeof code === "number" && (code === 429 || (code >= 500 && code <= 599))) return true;
  return err instanceof TypeError; // fetch() network failure
}

function scrub(err, secret) {
  if (secret && typeof err?.message === "string" && err.message.includes(secret)) {
    err.message = err.message.replaceAll(secret, "<API_KEY>");
  }
  return err;
}

// Wraps a raw SDK callTool with timeout, decoding, isError handling and retries.
// Split out from connectBitrefill so it can be tested without a network.
export function makeCallTool(sdkCallTool, { timeoutMs = TIMEOUT_MS, sleep = sleepMs, log = () => {}, secret } = {}) {
  return async function callTool(name, args = {}) {
    const attempts = NON_IDEMPOTENT_TOOLS.has(name) ? 1 : RETRY_DELAYS_MS.length + 1;
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await sdkCallTool({ name, arguments: args }, undefined, { timeout: timeoutMs });
        const text = res.content?.find((c) => c.type === "text")?.text ?? "";
        const data = decodeToolText(text);
        if (res.isError) throw new McpToolError(name, typeof data === "string" ? data : JSON.stringify(data), data);
        return data;
      } catch (err) {
        if (err instanceof McpToolError || attempt + 1 >= attempts || !isRetryable(err)) {
          if (NON_IDEMPOTENT_TOOLS.has(name) && isRetryable(err)) {
            err.message += ` (not retried: ${name} may have gone through; check list-invoices before trying again)`;
          }
          throw scrub(err, secret);
        }
        const delay = RETRY_DELAYS_MS[attempt];
        log(`${name}: ${scrub(err, secret).message}; retrying in ${delay / 1000}s`);
        await sleep(delay);
      }
    }
  };
}

export async function connectBitrefill({ apiKey, baseUrl = "https://api.bitrefill.com/mcp", timeoutMs, log } = {}) {
  if (!apiKey) throw new Error("connectBitrefill: apiKey is required");
  const client = new Client({ name: "pocketpilot", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(baseUrl), {
    requestInit: { headers: { Authorization: `Bearer ${apiKey}` } },
  });
  try {
    await client.connect(transport);
  } catch (err) {
    throw new Error(`Could not connect to Bitrefill MCP at ${baseUrl}: ${scrub(err, apiKey).message}`);
  }
  return {
    callTool: makeCallTool(client.callTool.bind(client), { timeoutMs, log, secret: apiKey }),
    listTools: async () => (await client.listTools()).tools,
    close: () => client.close(),
  };
}
