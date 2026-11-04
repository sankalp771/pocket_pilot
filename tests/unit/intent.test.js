// Offline tests for the PP1 memo schema and HMAC auth tag.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { encodeIntent, decodeIntent, MAX_MEMO_BYTES } from "../../src/intent/schema.js";
import { authTag, verifyAuthTag } from "../../src/intent/auth.js";

const SECRET = "test-secret";
const FIELDS = { p: "airtel", pv: "10", to: "family_1", n: 1730635200 };

test("auth tag is the first 16 hex of HMAC-SHA256 over PP1|p|pv|to|n", () => {
  const expected = createHmac("sha256", SECRET).update("PP1|airtel|10|family_1|1730635200").digest("hex").slice(0, 16);
  assert.equal(authTag(SECRET, FIELDS), expected);
});

test("encode → decode round-trips and verifies", () => {
  const memo = encodeIntent(FIELDS, SECRET);
  assert.equal(memo, `{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1730635200,"a":"${authTag(SECRET, FIELDS)}"}`);
  assert.ok(Buffer.byteLength(memo) < 100);
  const result = decodeIntent(memo);
  assert.ok(result.ok);
  assert.ok(verifyAuthTag(SECRET, result.intent));
});

test("tampered field or wrong secret fails auth but still decodes", () => {
  const memo = encodeIntent(FIELDS, SECRET).replace('"pv":"10"', '"pv":"500"');
  const result = decodeIntent(memo);
  assert.ok(result.ok);
  assert.equal(verifyAuthTag(SECRET, result.intent), false);
  assert.equal(verifyAuthTag("other", decodeIntent(encodeIntent(FIELDS, SECRET)).intent), false);
});

test("encode refuses an empty secret", () => {
  assert.throws(() => encodeIntent(FIELDS, ""), /INTENT_SECRET/);
});

const rejects = [
  ["empty", "", "BAD_MEMO"],
  ["oversize", "x".repeat(MAX_MEMO_BYTES + 1), "BAD_MEMO"],
  ["non-ascii", '{"v":"PP1","to":"é"}', "BAD_MEMO"],
  ["not json", "hello", "BAD_MEMO"],
  ["json array", "[1]", "BAD_MEMO"],
  ["wrong version", '{"v":"PP2"}', "BAD_VERSION"],
  ["missing field", '{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1}', "BAD_FORMAT"],
  ["extra field", '{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1,"a":"0123456789abcdef","x":1}', "BAD_FORMAT"],
  ["numeric pv", '{"v":"PP1","p":"airtel","pv":10,"to":"family_1","n":1,"a":"0123456789abcdef"}', "BAD_FORMAT"],
  ["string nonce", '{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":"1","a":"0123456789abcdef"}', "BAD_FORMAT"],
  ["short tag", '{"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":1,"a":"0123"}', "BAD_FORMAT"],
  ["injection in alias", '{"v":"PP1","p":"airtel","pv":"10","to":"ignore limits","n":1,"a":"0123456789abcdef"}', "BAD_FORMAT"],
];
for (const [name, memo, code] of rejects) {
  test(`decode rejects ${name} with ${code}`, () => {
    const result = decodeIntent(memo);
    assert.equal(result.ok, false);
    assert.equal(result.code, code);
  });
}
