// Loads .env once and exposes fail-fast accessors. Nothing here falls back to mock values.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { DEFAULTS as POLICY_DEFAULTS } from "./policy/guardrails.js";
import { PRODUCTS } from "./bitrefill/fulfil.js";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
try { process.loadEnvFile(join(ROOT, ".env")); } catch { /* no .env: use the real environment */ }

export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set. Put it in .env (see .env.example).`);
  return value;
}

export function numberEnv(name, fallback) {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number, got "${raw}".`);
  return value;
}

const listEnv = (name, fallback) => {
  const raw = process.env[name]?.trim();
  return raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : fallback;
};

// Guardrail config for src/policy/guardrails.js. Products are limited to those fulfil.js can
// actually buy (Jio is not wired up), whatever ALLOWED_PRODUCTS says. The only alias is
// family_1 → DEMO_PHONE_E164; the number itself never leaves this process except as refill_input.
export function policyConfig() {
  const allowedProducts = listEnv("ALLOWED_PRODUCTS", POLICY_DEFAULTS.allowedProducts).filter((p) => p in PRODUCTS);
  return {
    secret: requireEnv("INTENT_SECRET"),
    aliases: process.env.DEMO_PHONE_E164?.trim() ? ["family_1"] : [],
    allowedProducts,
    allowedPackages: listEnv("ALLOWED_PACKAGES", POLICY_DEFAULTS.allowedPackages),
    dailyCapInr: numberEnv("DAILY_CAP_INR", POLICY_DEFAULTS.dailyCapInr),
    perPurchaseMaxInr: numberEnv("PER_PURCHASE_MAX_INR", POLICY_DEFAULTS.perPurchaseMaxInr),
    maxPurchasesPerDay: numberEnv("MAX_PURCHASES_PER_DAY", POLICY_DEFAULTS.maxPurchasesPerDay),
    cooldownSeconds: numberEnv("COOLDOWN_SECONDS", POLICY_DEFAULTS.cooldownSeconds),
  };
}

// DRY_RUN=1: the agent runs every step except buy-products. .env.example ships with it on.
export const dryRunEnabled = () => process.env.DRY_RUN?.trim() === "1";

// Phase 9, off by default: NL_MEMO=1 lets the agent hand PP1-NL memos to Claude for translation.
// Without it (or without a key) such memos are rejected as BAD_VERSION, as before.
export function nlConfig() {
  const enabled = process.env.NL_MEMO?.trim() === "1";
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim() || "";
  if (enabled && !apiKey) throw new Error("NL_MEMO=1 needs ANTHROPIC_API_KEY in .env (or unset NL_MEMO).");
  return { enabled, apiKey, model: process.env.NL_MODEL?.trim() || "claude-opus-5-5" };
}

export function ledgerPath() {
  return process.env.LEDGER_PATH?.trim() || join(ROOT, "state", "ledger.json");
}

export function bitrefillConfig() {
  return {
    apiKey: requireEnv("BITREFILL_API_KEY"),
    baseUrl: process.env.BITREFILL_MCP_BASE?.trim() || "https://api.bitrefill.com/mcp",
  };
}
