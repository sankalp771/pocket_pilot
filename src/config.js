// Loads .env once and exposes fail-fast accessors. Nothing here falls back to mock values.
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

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

export function bitrefillConfig() {
  return {
    apiKey: requireEnv("BITREFILL_API_KEY"),
    baseUrl: process.env.BITREFILL_MCP_BASE?.trim() || "https://api.bitrefill.com/mcp",
  };
}
