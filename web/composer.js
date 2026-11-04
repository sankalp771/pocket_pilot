// Noir composer logic (B1), free of DOM so tests/unit/composer.test.js can drive it with a fake wallet.
// Builds the same PP1 memo as `npm run send-intent` (rules shared via src/intent/pp1.js), signs it
// in the browser with WebCrypto, and sends it from the Noir Wallet to the agent's address.
import { authTagAsync, buildMemo, decodeIntent } from "../src/intent/pp1.js";

export const EXPLORER = "https://testnet.zcashexplorer.app/transactions/";
const TESTNET_ADDRESS = /^(utest1|ztestsapling1|tm|t2)[0-9a-zA-Z]+$/;
const MAINNET_ADDRESS = /^(u1|zs1|t1|t3)[0-9a-zA-Z]+$/;

export const explorerUrl = (txid) => `${EXPLORER}${txid}`;

// 10000 → "0.0001". The SDK takes amounts as decimal ZEC strings.
export function zatsToZec(zats) {
  if (!Number.isSafeInteger(zats) || zats <= 0) throw new Error(`Bad amount: ${zats} zats`);
  const whole = Math.floor(zats / 1e8);
  const frac = String(zats % 1e8).padStart(8, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

export const isTestnetUa = (ua) => /^utest1[0-9a-z]+$/.test(String(ua ?? ""));

// Every address the wallet reports must be a testnet one. The Noir testnet build is a separate
// extension; this stops a mainnet wallet from sending real ZEC by mistake.
export function assertTestnetWallet(accounts) {
  const addresses = [accounts?.shielded, accounts?.transparent].filter(Boolean);
  if (!addresses.length) throw new Error("The wallet returned no addresses.");
  const bad = addresses.find((a) => MAINNET_ADDRESS.test(a) || !TESTNET_ADDRESS.test(a));
  if (bad) throw new Error(`This is not a testnet wallet (${bad.slice(0, 6)}…). Install the Noir Wallet testnet build.`);
}

export async function composeIntent({ p = "airtel", pv, to, n = Math.floor(Date.now() / 1000), secret, subtle }) {
  const fields = { p, pv: String(pv ?? ""), to: String(to ?? "").trim(), n };
  const memo = buildMemo(fields, await authTagAsync(secret, fields, subtle));
  const result = decodeIntent(memo);
  if (!result.ok) throw new Error(`Invalid intent: ${result.code} ${result.reason}`);
  return { memo, bytes: new TextEncoder().encode(memo).length, intent: result.intent };
}

// zcash = getNoirWallet().zcash (or a fake in tests). Returns { txid, explorer }.
export async function sendIntent({ zcash, agentUa, valueZats, memo }) {
  if (!isTestnetUa(agentUa)) throw new Error("Agent address must be a testnet unified address (utest1…).");
  if (!decodeIntent(memo).ok) throw new Error("Refusing to send: the memo is not a valid PP1 intent.");
  assertTestnetWallet(await zcash.connect());
  const reply = await zcash.sendTransaction({ to: agentUa, amount: zatsToZec(valueZats), memo, fundingSource: "shielded" });
  const txid = typeof reply === "string" ? reply : reply?.txid;
  if (!/^[0-9a-f]{64}$/.test(String(txid ?? ""))) throw new Error(`Wallet returned no txid (got ${JSON.stringify(reply)}).`);
  return { txid, explorer: explorerUrl(txid) };
}
