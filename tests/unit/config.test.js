// Offline test for policyConfig(): env → guardrail config. Uses throwaway values, never the real .env secrets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { policyConfig } from "../../src/config.js";

const KEYS = ["INTENT_SECRET", "DEMO_PHONE_E164", "ALLOWED_PRODUCTS", "ALLOWED_PACKAGES", "DAILY_CAP_INR", "MAX_PURCHASES_PER_DAY"];

function withEnv(t, values) {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  t.after(() => { for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, values);
}

test("policyConfig drops products fulfil.js cannot buy (jio) and reads caps from env", (t) => {
  withEnv(t, { INTENT_SECRET: "s", DEMO_PHONE_E164: "+910000000000", ALLOWED_PRODUCTS: "airtel,jio", DAILY_CAP_INR: "60", MAX_PURCHASES_PER_DAY: "5" });
  const cfg = policyConfig();
  assert.deepEqual(cfg.allowedProducts, ["airtel"]);
  assert.deepEqual(cfg.aliases, ["family_1"]);
  assert.deepEqual(cfg.allowedPackages, ["10", "120", "500", "1000", "5000"]);
  assert.equal(cfg.dailyCapInr, 60);
  assert.equal(cfg.maxPurchasesPerDay, 5);
  assert.equal(cfg.cooldownSeconds, 30);
});

test("policyConfig: no demo phone means no alias; no secret is a hard error", (t) => {
  withEnv(t, { INTENT_SECRET: "s" });
  assert.deepEqual(policyConfig().aliases, []);
  delete process.env.INTENT_SECRET;
  assert.throws(() => policyConfig(), /INTENT_SECRET is not set/);
});
