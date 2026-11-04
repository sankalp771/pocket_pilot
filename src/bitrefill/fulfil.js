// R4: search-products → get-product-details → buy-products (balance) → poll get-invoice-by-id.
// Redemption data is never returned or logged; phone numbers are masked to the last 2 digits.

// Verified in Phase 0 (evidence/0-airtel-details.txt). Jio only offers bundle packages
// (reliance-jio-india-bundles), so it is not wired up until a package is verified.
export const PRODUCTS = {
  airtel: { query: "Airtel", productId: "airtel-india" },
};

export const INVOICE_COMPLETE = "complete";
export const INVOICE_FAILED = new Set(["blocked", "denied", "payment_error"]);
export const POLL_INTERVAL_MS = 3_000;
export const POLL_TIMEOUT_MS = 60_000;

export class FulfilError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = "FulfilError";
    this.code = code;
    Object.assign(this, details);
  }
}

// "+91 98XXX-XXXXX" → "9198XXXXXXXX" (digits only). The live schema example has no "+".
export function toRefillInput(phone) {
  const digits = String(phone ?? "").replace(/[\s()-]/g, "").replace(/^\+/, "");
  if (!/^\d{8,15}$/.test(digits)) throw new FulfilError("BAD_PHONE", "Phone must be 8-15 digits with country code, e.g. +9198XXXXXXXX.");
  return digits;
}

export function maskPhone(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length <= 2 ? "**" : `${"*".repeat(digits.length - 2)}${digits.slice(-2)}`;
}

// Removes anything that is cash-like or grants access: codes, PINs, eSIM links, access tokens.
// payment_link, checkout_url and access_link carry access fragments (#…) in the live responses
// (Phase 1, evidence/1-invoice.txt): anyone with the link can open the invoice or order page.
const SECRET_KEY = /redemption|esim_install|token|payment_link|checkout_url|access_link|^codes?$|^pins?$/i;

export function redact(value, phoneDigits) {
  if (Array.isArray(value)) return value.map((v) => redact(v, phoneDigits));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).filter(([k]) => !SECRET_KEY.test(k)).map(([k, v]) => [k, redact(v, phoneDigits)]),
    );
  }
  if (typeof value === "string" && phoneDigits && value.includes(phoneDigits)) {
    return value.replaceAll(phoneDigits, maskPhone(phoneDigits));
  }
  return value;
}

export function findProduct(searchResult, productId) {
  const product = searchResult?.products?.find((p) => p.slug === productId || p._id === productId);
  if (!product) throw new FulfilError("PRODUCT_NOT_FOUND", `search-products did not return ${productId}.`);
  if (product.in_stock === false) throw new FulfilError("OUT_OF_STOCK", `${productId} is out of stock.`);
  return product;
}

// Exact package_value match only; the price must be quoted in INR so caps compare like with like.
export function pickPackage(details, packageValue) {
  if (details?.recipient_type !== "phone_number") {
    throw new FulfilError("BAD_RECIPIENT_TYPE", `Expected recipient_type "phone_number", got "${details?.recipient_type}".`);
  }
  if (details.in_stock === false) throw new FulfilError("OUT_OF_STOCK", `${details.id} is out of stock.`);
  const pkg = details.packages?.find((p) => p.package_value === packageValue);
  if (!pkg) {
    const offered = (details.packages ?? []).map((p) => p.package_value).join(", ");
    throw new FulfilError("PACKAGE_NOT_FOUND", `Package "${packageValue}" not offered (offered: ${offered}).`);
  }
  if (pkg.payment_currency !== "INR") throw new FulfilError("PRICE_NOT_INR", `Price quoted in ${pkg.payment_currency}, expected INR.`);
  const priceInr = Number(pkg.payment_price);
  if (!Number.isFinite(priceInr) || priceInr <= 0) throw new FulfilError("BAD_PRICE", `Unusable price "${pkg.payment_price}".`);
  return { packageValue: pkg.package_value, priceInr };
}

// Picks a balance sub-account (BTC/EUR/USD) that covers the price, preferring the primary one.
export function pickBalance(details, priceInr) {
  const balances = (details?.account_balances?.balances ?? []).filter((b) => b.payment_method === "balance");
  const covering = balances
    .filter((b) => Number(b.equivalent_in_product_currency?.amount) >= priceInr)
    .sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)));
  if (!covering.length) {
    const have = balances.map((b) => `${b.balance_currency} ≈ ₹${b.equivalent_in_product_currency?.amount ?? "?"}`).join(", ");
    throw new FulfilError("INSUFFICIENT_BALANCE", `No Bitrefill balance covers ₹${priceInr} (have: ${have || "none"}). Fund the account first.`);
  }
  return covering[0].balance_currency;
}

// The live server wraps tool results as { response: {...}, agent_instructions } (seen on buy-products,
// Phase 1, evidence/1-invoice-error.txt). Older/plain shapes are kept for the fixtures and fallback.
export const unwrap = (res) => (res && typeof res === "object" && "response" in res ? res.response : res);
export const invoiceOf = (res) => { const r = unwrap(res); return r?.invoice ?? r; };
export const invoiceIdOf = (res) => { const r = unwrap(res); return r?.invoice_id ?? r?.id ?? r?.invoice?.id ?? null; };
// get-invoice-by-id reports `invoice_status` (live, Phase 1); `status` is the older documented name.
export const statusOf = (invoice) => invoice?.invoice_status ?? invoice?.status ?? null;

export async function fulfil({
  client,
  product = "airtel",
  packageValue,
  phone,
  maxInr,
  intent = "Private pre-authorised family mobile top-up (PocketPilot)",
  dryRun = false,
  pollIntervalMs = POLL_INTERVAL_MS,
  pollTimeoutMs = POLL_TIMEOUT_MS,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = () => Date.now(),
  log = () => {},
}) {
  const spec = PRODUCTS[product];
  if (!spec) throw new FulfilError("PRODUCT_NOT_ALLOWED", `Unknown product "${product}".`);
  if (typeof packageValue !== "string" || !packageValue) throw new FulfilError("BAD_PACKAGE", "packageValue must be a non-empty string.");
  const refillInput = toRefillInput(phone);
  const raw = {};

  log(`search-products: "${spec.query}" in IN`);
  raw.search = await client.callTool("search-products", { query: spec.query, country: "IN", product_type: "refill", intent });
  const found = findProduct(raw.search, spec.productId);

  log(`get-product-details: ${found.slug}`);
  raw.details = await client.callTool("get-product-details", { product_id: found.slug, currency: "INR" });
  const { priceInr } = pickPackage(raw.details, packageValue);
  if (maxInr != null && priceInr > maxInr) {
    throw new FulfilError("OVER_MAX", `Price ₹${priceInr} exceeds the per-purchase max ₹${maxInr}.`);
  }
  const balanceCurrency = pickBalance(raw.details, priceInr);
  log(`package "${packageValue}" costs ₹${priceInr}; paying from ${balanceCurrency} balance`);

  const order = {
    cart_items: [{ product_id: found.slug, package_value: packageValue, refill_input: refillInput }],
    payment_method: "balance",
    balance_currency: balanceCurrency,
  };
  const result = { productId: found.slug, packageValue, priceInr, balanceCurrency, phoneMasked: maskPhone(refillInput) };
  if (dryRun) {
    log(`dry run: would call buy-products for ${result.phoneMasked}; nothing bought`);
    return { ...result, dryRun: true, order: redact(order, refillInput), raw: redact(raw, refillInput) };
  }

  // From here on buy-products may have been sent. Every error carries the quoted price, so the
  // caller can count a bought-but-unfinished attempt at its real cost (ADR 016).
  try {
    log(`buy-products: ${found.slug} "${packageValue}" → ${result.phoneMasked}`);
    raw.buy = await client.callTool("buy-products", order);
    const invoiceId = invoiceIdOf(raw.buy);
    if (!invoiceId) {
      throw new FulfilError("NO_INVOICE_ID", "buy-products returned no invoice_id.", { raw: redact(raw, refillInput) });
    }
    log(`invoice ${invoiceId} created; polling every ${pollIntervalMs / 1000}s for up to ${pollTimeoutMs / 1000}s`);

    const deadline = now() + pollTimeoutMs;
    let invoice;
    for (;;) {
      raw.invoice = await client.callTool("get-invoice-by-id", { invoice_id: invoiceId });
      invoice = invoiceOf(raw.invoice);
      const status = statusOf(invoice);
      log(`invoice ${invoiceId}: ${status}`);
      if (status === INVOICE_COMPLETE) break;
      if (INVOICE_FAILED.has(status)) {
        throw new FulfilError("INVOICE_FAILED", `Invoice ${invoiceId} ended as ${status}.`, { invoiceId, raw: redact(raw, refillInput) });
      }
      if (now() + pollIntervalMs > deadline) {
        throw new FulfilError(
          "POLL_TIMEOUT",
          `Invoice ${invoiceId} still "${status}" after ${pollTimeoutMs / 1000}s. Do not buy again; re-check with get-invoice-by-id.`,
          { invoiceId, raw: redact(raw, refillInput) },
        );
      }
      await sleep(pollIntervalMs);
    }

    return {
      ...result,
      invoiceId,
      invoiceStatus: statusOf(invoice),
      orderStatus: invoice.orders?.[0]?.status ?? null,
      raw: redact(raw, refillInput),
    };
  } catch (err) {
    err.priceInr ??= priceInr;
    throw err;
  }
}
