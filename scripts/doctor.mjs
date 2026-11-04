// npm run doctor: PASS / WARN / FAIL for every dependency. Read-only: syncs the wallets and calls
// read-only Bitrefill tools (tools/list, get-product-details); never buy-products. Exits 1 on any FAIL.
// WARN does not block: an empty Bitrefill balance or unconfirmed TAZ still lets you run the demo
// (the first with DRY_RUN=1, the second once the TAZ confirms).
// Prints no secrets: the API key and INTENT_SECRET are only checked for presence, the phone is masked.
// Usage: npm run doctor [-- --out evidence/<file>.txt]
import { spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, bitrefillConfig, dryRunEnabled, ledgerPath, nlConfig, numberEnv, policyConfig } from "../src/config.js";
import { connectBitrefill } from "../src/bitrefill/mcpClient.js";
import { PRODUCTS, maskPhone, pickBalance, pickPackage, toRefillInput } from "../src/bitrefill/fulfil.js";
import { usage } from "../src/policy/guardrails.js";
import { loadLedger } from "../src/policy/ledger.js";
import * as zdt from "../src/zcash/devtool.js";

const REQUIRED_TOOLS = ["search-products", "get-product-details", "buy-products", "get-invoice-by-id", "get-balances"];
const SEND_FEE_ZATS = 10_000; // ZIP-317 fee seen on every send so far (HANDOFF: 10,000 + 10,000 fee)
const short = (s) => `${s.slice(0, 12)}…${s.slice(-6)}`;

const rows = [];
const add = (status, check, detail) => rows.push({ status, check, detail });
const fail = (check, err) => add("FAIL", check, err.message.split("\n")[0]);

function local() {
  const major = Number(process.versions.node.split(".")[0]);
  add(major >= 22 ? "PASS" : "FAIL", "Node >= 22", process.versions.node);
  add(existsSync(join(ROOT, ".env")) ? "PASS" : "FAIL", ".env", existsSync(join(ROOT, ".env")) ? "present" : "missing: run npm run setup");
  add(process.env.BITREFILL_API_KEY?.trim() ? "PASS" : "FAIL", "BITREFILL_API_KEY", process.env.BITREFILL_API_KEY?.trim() ? "set (not shown)" : "empty: add your key to .env");
  const secret = process.env.INTENT_SECRET?.trim() ?? "";
  add(secret.length >= 32 ? "PASS" : "FAIL", "INTENT_SECRET", secret.length >= 32 ? `set, ${secret.length} chars (not shown)` : "missing or shorter than 32 chars: run npm run setup");
  try {
    toRefillInput(process.env.DEMO_PHONE_E164);
    add("PASS", "DEMO_PHONE_E164", `${maskPhone(process.env.DEMO_PHONE_E164)} (alias family_1)`);
  } catch {
    add("FAIL", "DEMO_PHONE_E164", "empty or not 8-15 digits with country code");
  }
  const ua = process.env.AGENT_UA?.trim() ?? "";
  add(ua.startsWith("utest1") ? "PASS" : "FAIL", "AGENT_UA", ua.startsWith("utest1") ? short(ua) : "missing: run npm run setup");
  try {
    const cfg = policyConfig();
    const ledger = loadLedger(ledgerPath());
    const u = usage(ledger, Date.now(), cfg);
    add("PASS", "Guardrails + ledger", `₹${u.spentTodayInr}/₹${cfg.dailyCapInr} and ${u.purchasesToday}/${cfg.maxPurchasesPerDay} purchases used today (IST); products ${cfg.allowedProducts.join(",") || "none"}`);
  } catch (err) { fail("Guardrails + ledger", err); }
  add("INFO", "Mode", dryRunEnabled() ? "DRY_RUN=1: the agent stops before buy-products" : "LIVE: an allowed memo buys a real top-up");
  try {
    const nl = nlConfig();
    add("INFO", "PP1-NL memos", nl.enabled ? `on: ${nl.model} translates signed text; guardrails still decide` : "off (NL_MEMO=1 + ANTHROPIC_API_KEY to enable; optional)");
  } catch (err) { fail("PP1-NL memos", err); }

  const docker = spawnSync("docker", ["version", "--format", "{{.Server.Version}}"], { encoding: "utf8", windowsHide: true });
  if (docker.status !== 0) { add("FAIL", "Docker", "not reachable: start Docker Desktop"); return false; }
  add("PASS", "Docker", docker.stdout.trim());
  const { image } = zdt.zcashConfig();
  const hasImage = spawnSync("docker", ["image", "inspect", image], { stdio: "ignore" }).status === 0;
  add(hasImage ? "PASS" : "FAIL", "zcash-devtool image", hasImage ? image : `${image} missing: run npm run setup`);
  let walletsOk = hasImage;
  for (const which of ["user", "agent"]) {
    const there = existsSync(join(ROOT, "wallets", which, "keys.toml"));
    add(there ? "PASS" : "FAIL", `${which} wallet`, there ? `wallets/${which}` : "missing: run npm run setup");
    walletsOk &&= there;
  }
  return walletsOk;
}

async function agentWallet() {
  const out = [];
  try {
    const [ua] = await zdt.listAddresses("agent");
    const env = process.env.AGENT_UA?.trim();
    out.push([ua === env ? "PASS" : "FAIL", "AGENT_UA = agent wallet", ua === env ? "match" : "AGENT_UA is not this repo's agent wallet: clear it and re-run setup"]);
    await zdt.sync("agent");
    out.push(["PASS", "Agent wallet sync", `chain tip ${await zdt.chainTipHeight("agent")} (lightwalletd ${zdt.zcashConfig().server})`]);
  } catch (err) { out.push(["FAIL", "Agent wallet", err.message.split("\n")[0]]); }
  return out;
}

async function userWallet() {
  try {
    await zdt.sync("user");
    const b = zdt.parseBalance(await zdt.balance("user"));
    const perIntent = numberEnv("INTENT_VALUE_ZATS", 10_000) + SEND_FEE_ZATS;
    const taz = (z) => (z / 1e8).toFixed(8);
    if (b.spendableZats >= perIntent) {
      return [["PASS", "User wallet TAZ", `${taz(b.spendableZats)} spendable, enough for ${Math.floor(b.spendableZats / perIntent)} intents`]];
    }
    const why = b.totalZats > 0 ? `${taz(b.totalZats)} received, not spendable yet: wait for confirmations and re-run doctor` : "empty: run npm run faucet";
    return [["WARN", "User wallet TAZ", why]];
  } catch (err) { return [["FAIL", "User wallet TAZ", err.message.split("\n")[0]]]; }
}

async function bitrefill() {
  const out = [];
  let client;
  try {
    client = await connectBitrefill(bitrefillConfig());
    const names = new Set((await client.listTools()).map((t) => t.name));
    const missing = REQUIRED_TOOLS.filter((t) => !names.has(t));
    out.push([missing.length ? "FAIL" : "PASS", "Bitrefill hosted MCP", missing.length ? `missing tools: ${missing.join(", ")}` : `${names.size} tools, including ${REQUIRED_TOOLS.join(", ")}`]);
    const details = await client.callTool("get-product-details", { product_id: PRODUCTS.airtel.productId, currency: "INR" });
    const { priceInr } = pickPackage(details, "10");
    out.push(["PASS", "Airtel India \"10\"", `offered, ₹${priceInr}`]);
    try {
      out.push(["PASS", "Bitrefill balance", `${pickBalance(details, priceInr)} balance covers ₹${priceInr}`]);
    } catch (err) {
      out.push(["WARN", "Bitrefill balance", `${err.message} DRY_RUN=1 still works.`]);
    }
  } catch (err) {
    out.push(["FAIL", "Bitrefill hosted MCP", err.message.split("\n")[0]]);
  } finally {
    await client?.close();
  }
  return out;
}

const outIdx = process.argv.indexOf("--out");
const outFile = outIdx >= 0 ? process.argv[outIdx + 1] : null;
console.log("PocketPilot doctor: syncing both wallets and querying Bitrefill (read-only)…");
const walletsOk = local();
const remote = await Promise.all([
  walletsOk ? agentWallet() : [["SKIP", "Agent wallet", "needs Docker, the image and the wallet"]],
  walletsOk ? userWallet() : [["SKIP", "User wallet TAZ", "needs Docker, the image and the wallet"]],
  process.env.BITREFILL_API_KEY?.trim() ? bitrefill() : [["SKIP", "Bitrefill hosted MCP", "needs BITREFILL_API_KEY"]],
]);
for (const [status, check, detail] of remote.flat()) add(status, check, detail);

const width = Math.max(...rows.map((r) => r.check.length));
const lines = rows.map((r) => `${r.status.padEnd(4)}  ${r.check.padEnd(width)}  ${r.detail}`);
const fails = rows.filter((r) => r.status === "FAIL").length;
const warns = rows.filter((r) => r.status === "WARN").length;
lines.push("", fails ? `${fails} FAIL, ${warns} WARN: fix the FAIL rows first.` : `All required checks pass${warns ? ` (${warns} WARN)` : ""}. Next: npm run demo`);
let text = lines.join("\n");
for (const secret of [process.env.BITREFILL_API_KEY, process.env.INTENT_SECRET]) {
  if (secret?.trim()) text = text.replaceAll(secret.trim(), "<redacted>");
}
console.log(`\n${text}`);
if (outFile) {
  writeFileSync(resolve(ROOT, outFile), `$ npm run doctor\nCaptured: ${new Date().toISOString()}\n\n${text}\n`);
  console.log(`evidence → ${outFile}`);
}
process.exit(fails ? 1 : 0);
