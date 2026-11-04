// Read-only Bitrefill REST v2 client (Personal API: same key, "Authorization: Bearer <key>").
// Fallback for when the hosted MCP is down: ping, balance, and invoice read-back, so an
// unfinished purchase can still be checked before anything else is bought (ADR 014).
// It has no way to buy: purchases go through the MCP only (ADR 020).
// Live shapes (Phase 6, tests/fixtures/rest-invoice.json) differ from the MCP's: the invoice
// reports delivery in `status` ("all_delivered") and payment in `payment.status` ("complete").
import { redact, maskPhone } from "./fulfil.js";

export const REST_BASE = "https://api.bitrefill.com/v2";
export const REST_TIMEOUT_MS = 15_000;

export class RestError extends Error {
  constructor(path, status, message) {
    super(`REST ${path} failed: ${message}`);
    this.name = "RestError";
    this.path = path;
    this.status = status;
  }
}

// The live invoice includes the account's user id and e-mail; neither belongs in our output.
const stripAccount = (value) => {
  if (Array.isArray(value)) return value.map(stripAccount);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([k]) => k !== "user" && k !== "email").map(([k, v]) => [k, stripAccount(v)]));
  }
  return value;
};

export function connectBitrefillRest({ apiKey, baseUrl = REST_BASE, phone, timeoutMs = REST_TIMEOUT_MS, fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error("connectBitrefillRest: apiKey is required");
  const phoneDigits = phone ? String(phone).replace(/\D/g, "") : undefined;

  async function get(path) {
    let res;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        headers: { Authorization: `Bearer ${apiKey}`, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new RestError(path, null, String(err?.message ?? err).replaceAll(apiKey, "<API_KEY>"));
    }
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    if (!res.ok) {
      const detail = typeof body === "object" ? (body.message ?? body.error ?? JSON.stringify(body)) : String(body).slice(0, 200);
      throw new RestError(path, res.status, `HTTP ${res.status}: ${String(detail).replaceAll(apiKey, "<API_KEY>")}`);
    }
    return stripAccount(redact(body, phoneDigits));
  }

  return {
    ping: async () => (await get("/ping")).message ?? null,
    balance: async () => (await get("/accounts/balance")).data ?? null,
    getInvoice: async (invoiceId) => {
      if (!/^[A-Za-z0-9-]{8,64}$/.test(String(invoiceId ?? ""))) throw new RestError("/invoices/<id>", null, `bad invoice id "${invoiceId}"`);
      return (await get(`/invoices/${encodeURIComponent(invoiceId)}`)).data ?? null;
    },
  };
}

// Maps a REST invoice to the fields our receipts use. `paymentStatus` is what the MCP calls
// `invoice_status`; `deliveryStatus` is what it calls `orders_delivery_status`.
export function summarizeRestInvoice(invoice) {
  return {
    invoiceId: invoice?.id ?? null,
    paymentStatus: invoice?.payment?.status ?? null,
    deliveryStatus: invoice?.status ?? null,
    paidWith: invoice?.payment ? `${invoice.payment.method} ${invoice.payment.currency} ${invoice.payment.price}` : null,
    orders: (invoice?.orders ?? []).map((o) => ({
      status: o.status ?? null,
      product: o.product?.id ?? null,
      value: o.product ? `${o.product.value} ${o.product.currency}` : null,
      // The live reply already masks it ("**********77"); mask again only if it didn't.
      phone: o.phone_number ? (/^\*+\d{2}$/.test(o.phone_number) ? o.phone_number : maskPhone(o.phone_number)) : null,
    })),
    createdTime: invoice?.created_time ?? null,
    completedTime: invoice?.completed_time ?? null,
  };
}
