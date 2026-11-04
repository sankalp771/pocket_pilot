// Offline tests for the pure parts of scripts/lint-no-fake.mjs and scripts/setup.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { findFakes, lintDir } from "../../scripts/lint-no-fake.mjs";
import { setEnvValue, envValue } from "../../scripts/setup.mjs";

test("lint-no-fake flags txid, invoice id, address and phone literals", () => {
  const rules = (text) => findFakes(text).map((h) => h.rule);
  assert.deepEqual(rules(`const t = "${"ab".repeat(32)}";`), ["64-hex literal (txid)"]);
  assert.deepEqual(rules('id: "c9e16be2-0000-4000-8000-000000000000"'), ["UUID literal (invoice id)"]);
  assert.deepEqual(rules('return "inv_abc123"'), ["inv_ literal (invoice id)"]);
  assert.deepEqual(rules(`ua = "utest1${"x".repeat(40)}"`), ["unified address literal"]);
  assert.deepEqual(rules('phone = "+919812345678"'), ["Indian mobile number literal"]);
  assert.equal(findFakes("const ms = 600_000; // 64-hex check: /[0-9a-f]{64}/").length, 0);
  assert.equal(findFakes("x\ny\nz inv_9").at(0).line, 3);
});

test("src/ has no hard-coded ids (same check npm test runs first)", () => {
  assert.deepEqual(lintDir(fileURLToPath(new URL("../../src", import.meta.url))), []);
});

test("setup fills empty .env values and appends missing keys, leaving the rest alone", () => {
  const env = "A=1\nINTENT_SECRET=\nAGENT_UA=\n# AGENT_UA= comment stays\n";
  const filled = setEnvValue(env, "INTENT_SECRET", "s3");
  assert.equal(envValue(filled, "INTENT_SECRET"), "s3");
  assert.equal(envValue(filled, "A"), "1");
  assert.match(filled, /# AGENT_UA= comment stays/);
  assert.equal(envValue(setEnvValue("A=1", "NEW", "v"), "NEW"), "v");
  assert.equal(envValue(env, "AGENT_UA"), "");
  assert.equal(envValue(env, "MISSING"), "");
});
