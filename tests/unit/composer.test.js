// Offline tests for the Noir composer (web/composer.js) and its local server (scripts/web.mjs).
// The real extension is only exercised in the browser (evidence/6-noir-*); here a fake wallet
// stands in for getNoirWallet().zcash and is labelled as such.
import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeIntent, decodeIntent } from "../../src/intent/schema.js";
import { verifyAuthTag } from "../../src/intent/auth.js";
import { authTagAsync } from "../../src/intent/pp1.js";
import { authTag } from "../../src/intent/auth.js";
import { composeIntent, sendIntent, zatsToZec, isTestnetUa, assertTestnetWallet, explorerUrl } from "../../web/composer.js";
import { publicConfig, handler } from "../../scripts/web.mjs";

const SECRET = "test-secret";
const FIELDS = { p: "airtel", pv: "10", to: "family_1", n: 1730635200 };
const AGENT = `utest1${"q".repeat(100)}`;
const TXID = "ab".repeat(32);

function fakeWallet({ accounts = { shielded: `utest1${"z".repeat(60)}`, transparent: `tm${"x".repeat(33)}` }, reply = TXID } = {}) {
  const calls = [];
  return {
    calls,
    connect: async () => accounts,
    sendTransaction: async (params) => { calls.push(params); return reply; },
  };
}

test("WebCrypto tag (browser path) equals the Node HMAC tag the agent verifies", async () => {
  assert.equal(await authTagAsync(SECRET, FIELDS), authTag(SECRET, FIELDS));
});

test("composeIntent builds byte-for-byte the memo send-intent builds", async () => {
  const { memo, bytes, intent } = await composeIntent({ ...FIELDS, secret: SECRET });
  assert.equal(memo, encodeIntent(FIELDS, SECRET));
  assert.equal(bytes, memo.length);
  assert.ok(verifyAuthTag(SECRET, intent));
});

test("composeIntent refuses an empty secret and an invalid alias", async () => {
  await assert.rejects(composeIntent({ ...FIELDS, secret: "" }), /INTENT_SECRET/);
  await assert.rejects(composeIntent({ ...FIELDS, to: "+91 phone number", secret: SECRET }), /BAD_FORMAT/);
});

test("zatsToZec gives the SDK's decimal ZEC strings", () => {
  assert.equal(zatsToZec(10_000), "0.0001");
  assert.equal(zatsToZec(100_000_000), "1");
  assert.equal(zatsToZec(123_456_789), "1.23456789");
  assert.throws(() => zatsToZec(0));
  assert.throws(() => zatsToZec(1.5));
});

test("testnet checks: agent UA and wallet addresses", () => {
  assert.ok(isTestnetUa(AGENT));
  assert.equal(isTestnetUa(`u1${"q".repeat(100)}`), false);
  assert.doesNotThrow(() => assertTestnetWallet({ shielded: `utest1${"z".repeat(60)}`, transparent: `tm${"x".repeat(33)}` }));
  assert.throws(() => assertTestnetWallet({ shielded: `u1${"z".repeat(60)}`, transparent: `t1${"x".repeat(33)}` }), /not a testnet wallet/);
  assert.throws(() => assertTestnetWallet({ shielded: `utest1${"z".repeat(60)}`, transparent: `t1${"x".repeat(33)}` }), /not a testnet wallet/);
  assert.throws(() => assertTestnetWallet({}), /no addresses/);
});

test("[fake wallet] sendIntent sends 0.0001 TAZ + memo from shielded funds and returns the txid", async () => {
  const zcash = fakeWallet();
  const { memo } = await composeIntent({ ...FIELDS, secret: SECRET });
  const res = await sendIntent({ zcash, agentUa: AGENT, valueZats: 10_000, memo });
  assert.deepEqual(zcash.calls, [{ to: AGENT, amount: "0.0001", memo, fundingSource: "shielded" }]);
  assert.deepEqual(res, { txid: TXID, explorer: explorerUrl(TXID) });
  assert.ok(decodeIntent(zcash.calls[0].memo).ok);
});

test("[fake wallet] sendIntent accepts { txid } replies and rejects a missing txid", async () => {
  const { memo } = await composeIntent({ ...FIELDS, secret: SECRET });
  assert.equal((await sendIntent({ zcash: fakeWallet({ reply: { txid: TXID } }), agentUa: AGENT, valueZats: 10_000, memo })).txid, TXID);
  await assert.rejects(sendIntent({ zcash: fakeWallet({ reply: "ok" }), agentUa: AGENT, valueZats: 10_000, memo }), /no txid/);
});

test("[fake wallet] sendIntent refuses mainnet wallets, mainnet agents and invalid memos before sending", async () => {
  const { memo } = await composeIntent({ ...FIELDS, secret: SECRET });
  const mainnet = fakeWallet({ accounts: { shielded: `u1${"z".repeat(60)}`, transparent: `t1${"x".repeat(33)}` } });
  await assert.rejects(sendIntent({ zcash: mainnet, agentUa: AGENT, valueZats: 10_000, memo }), /not a testnet wallet/);
  const ok = fakeWallet();
  await assert.rejects(sendIntent({ zcash: ok, agentUa: `u1${"q".repeat(100)}`, valueZats: 10_000, memo }), /testnet unified address/);
  await assert.rejects(sendIntent({ zcash: ok, agentUa: AGENT, valueZats: 10_000, memo: "hello" }), /not a valid PP1/);
  assert.equal(mainnet.calls.length + ok.calls.length, 0);
});

test("local server config carries only public values", () => {
  const env = { AGENT_UA: AGENT, ALLOWED_PACKAGES: "10,120", INTENT_SECRET: "s3cret", DEMO_PHONE_E164: "+919000000077", BITREFILL_API_KEY: "k" };
  const cfg = publicConfig(env);
  assert.deepEqual(Object.keys(cfg).sort(), ["agentUa", "packages", "valueZats"]);
  assert.deepEqual(cfg.packages, ["10", "120"]);
  const text = JSON.stringify(cfg);
  for (const secret of ["s3cret", "9000000077", "\"k\""]) assert.ok(!text.includes(secret));
});

test("local server serves only its three paths, GET only", () => {
  const call = (method, url) => {
    let status;
    const res = { writeHead: (s) => { status = s; return res; }, end: () => res };
    handler({ method, url }, res);
    return status;
  };
  assert.equal(call("GET", "/config.json"), 200);
  assert.equal(call("GET", "/../.env"), 404);
  assert.equal(call("GET", "/composer.js"), 404);
  assert.equal(call("POST", "/config.json"), 405);
});
