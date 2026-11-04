// Offline tests for the retry/decoding wrapper in src/bitrefill/mcpClient.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import { encode } from "@toon-format/toon";
import { makeCallTool, decodeToolText, isRetryable, McpToolError, RETRY_DELAYS_MS } from "../../src/bitrefill/mcpClient.js";

const textResult = (text, isError = false) => ({ content: [{ type: "text", text }], isError });

function scripted(...steps) {
  const calls = [];
  const sdkCallTool = async (params, schema, options) => {
    calls.push({ params, options });
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    if (step instanceof Error) throw step;
    return step;
  };
  return { calls, sdkCallTool };
}

const noSleep = { sleep: async () => {} };

test("decodeToolText handles JSON, TOON and plain text", () => {
  assert.deepEqual(decodeToolText('{"a":1}'), { a: 1 });
  assert.deepEqual(decodeToolText(encode({ products: [{ slug: "airtel-india" }] })), { products: [{ slug: "airtel-india" }] });
  assert.equal(decodeToolText("plain words"), "plain words");
});

test("isRetryable: 429/5xx/timeouts/network yes; 4xx and tool errors no", () => {
  assert.equal(isRetryable(new StreamableHTTPError(429, "slow down")), true);
  assert.equal(isRetryable(new StreamableHTTPError(503, "unavailable")), true);
  assert.equal(isRetryable(new StreamableHTTPError(401, "nope")), false);
  assert.equal(isRetryable(new McpError(ErrorCode.RequestTimeout, "timed out")), true);
  assert.equal(isRetryable(new McpError(ErrorCode.InvalidParams, "bad")), false);
  assert.equal(isRetryable(new TypeError("fetch failed")), true);
  assert.equal(isRetryable(new McpToolError("x", "y")), false);
});

test("read-only tool retries on 503 then succeeds; passes the 15s timeout", async () => {
  const { calls, sdkCallTool } = scripted(new StreamableHTTPError(503, "down"), textResult('{"ok":true}'));
  const callTool = makeCallTool(sdkCallTool, noSleep);
  assert.deepEqual(await callTool("get-balances"), { ok: true });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.timeout, 15_000);
});

test("read-only tool gives up after the retry budget", async () => {
  const { calls, sdkCallTool } = scripted(new StreamableHTTPError(429, "slow down"));
  const callTool = makeCallTool(sdkCallTool, noSleep);
  await assert.rejects(callTool("search-products", {}), StreamableHTTPError);
  assert.equal(calls.length, RETRY_DELAYS_MS.length + 1);
});

test("buy-products is never retried, even on a retryable error", async () => {
  const { calls, sdkCallTool } = scripted(new McpError(ErrorCode.RequestTimeout, "timed out"), textResult('{"invoice_id":"x"}'));
  const callTool = makeCallTool(sdkCallTool, noSleep);
  await assert.rejects(callTool("buy-products", {}), /not retried: buy-products may have gone through/);
  assert.equal(calls.length, 1);
});

test("isError results become McpToolError and are not retried", async () => {
  const { calls, sdkCallTool } = scripted(textResult("Insufficient balance", true));
  const callTool = makeCallTool(sdkCallTool, noSleep);
  await assert.rejects(callTool("get-product-details", {}), (err) => err instanceof McpToolError && /Insufficient balance/.test(err.message));
  assert.equal(calls.length, 1);
});

test("the API key is scrubbed from error messages", async () => {
  const { sdkCallTool } = scripted(new StreamableHTTPError(401, "bad key sk-SECRET-123"));
  const callTool = makeCallTool(sdkCallTool, { ...noSleep, secret: "sk-SECRET-123" });
  await assert.rejects(callTool("get-balances"), (err) => !err.message.includes("sk-SECRET-123") && err.message.includes("<API_KEY>"));
});
