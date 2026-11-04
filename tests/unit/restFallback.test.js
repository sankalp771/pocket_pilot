// Offline tests for the read-only REST v2 fallback (src/bitrefill/restFallback.js),
// pinned to the live invoice shape captured in Phase 6 (tests/fixtures/rest-invoice.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as restFallback from "../../src/bitrefill/restFallback.js";

const { connectBitrefillRest, summarizeRestInvoice, RestError } = restFallback;
const FIXTURE = JSON.parse(readFileSync(new URL("../fixtures/rest-invoice.json", import.meta.url), "utf8"));
const KEY = "test-key-123";
const PHONE = "+919000000077";

function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const { status = 200, body } = handler(url);
    return { ok: status >= 200 && status < 300, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
  };
  return { calls, fetchImpl };
}

test("sends the key as a Bearer header to /v2 with GET only", async () => {
  const { calls, fetchImpl } = fakeFetch(() => ({ body: { meta: {}, message: "pong" } }));
  const rest = connectBitrefillRest({ apiKey: KEY, fetchImpl });
  assert.equal(await rest.ping(), "pong");
  assert.equal(calls[0].url, "https://api.bitrefill.com/v2/ping");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${KEY}`);
  assert.equal(calls[0].init.method, undefined); // fetch default: GET
});

test("exposes no way to buy", () => {
  const rest = connectBitrefillRest({ apiKey: KEY, fetchImpl: async () => ({}) });
  assert.deepEqual(Object.keys(rest).sort(), ["balance", "getInvoice", "ping"]);
  assert.ok(!Object.keys(restFallback).some((k) => /buy|invoice.*create|pay/i.test(k)));
});

test("invoice read-back strips the account's user and e-mail and masks the phone", async () => {
  const live = structuredClone(FIXTURE);
  live.data.user = { id: "u1", email: "someone@example.com" };
  live.data.orders[0].phone_number = PHONE.slice(1);
  const { fetchImpl } = fakeFetch(() => ({ body: live }));
  const invoice = await connectBitrefillRest({ apiKey: KEY, phone: PHONE, fetchImpl }).getInvoice(FIXTURE.data.id);
  const text = JSON.stringify(invoice);
  assert.ok(!("user" in invoice));
  assert.ok(!text.includes("@"));
  assert.ok(!text.includes(PHONE.slice(1)));
  assert.match(invoice.orders[0].phone_number, /^\*+77$/);
});

test("summarizeRestInvoice maps the live shape: payment complete, all delivered", () => {
  const s = summarizeRestInvoice(FIXTURE.data);
  assert.equal(s.invoiceId, FIXTURE.data.id);
  assert.equal(s.paymentStatus, "complete");
  assert.equal(s.deliveryStatus, "all_delivered");
  assert.equal(s.paidWith, "balance USD 0.11");
  assert.deepEqual(s.orders, [{ status: "delivered", product: "airtel-india", value: "10 INR", phone: "**********77" }]);
});

test("HTTP errors become RestError with the status, and the key is scrubbed", async () => {
  const { fetchImpl } = fakeFetch(() => ({ status: 401, body: { message: `bad key ${KEY}` } }));
  const rest = connectBitrefillRest({ apiKey: KEY, fetchImpl });
  await assert.rejects(rest.balance(), (err) => err instanceof RestError && err.status === 401 && !err.message.includes(KEY));
});

test("network failures are scrubbed too", async () => {
  const rest = connectBitrefillRest({ apiKey: KEY, fetchImpl: async () => { throw new TypeError(`fetch failed for ${KEY}`); } });
  await assert.rejects(rest.ping(), (err) => err instanceof RestError && err.status === null && !err.message.includes(KEY));
});

test("refuses a malformed invoice id before any request", async () => {
  const { calls, fetchImpl } = fakeFetch(() => ({ body: {} }));
  const rest = connectBitrefillRest({ apiKey: KEY, fetchImpl });
  await assert.rejects(rest.getInvoice("../accounts/balance"), RestError);
  assert.equal(calls.length, 0);
});
