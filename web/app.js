// DOM wiring for web/index.html. Logic lives in composer.js; this file only reads inputs and
// shows results. Bundled by scripts/web.mjs into web/bundle.js (esbuild).
import { detectProvider, getNoirWallet } from "@noir-wallet/sdk";
import { composeIntent, sendIntent, zatsToZec, isTestnetUa, assertTestnetWallet } from "./composer.js";

const $ = (id) => document.getElementById(id);
const state = { zcash: null, memo: null, valueZats: 10_000 };

const show = (el, text, cls = "") => { el.textContent = text; el.className = cls; };
const short = (a) => (a ? `${a.slice(0, 10)}…${a.slice(-6)}` : "—");
const refresh = () => {
  $("compose").disabled = !($("secret").value && $("alias").value && isTestnetUa($("agent").value.trim()));
  $("send").disabled = !(state.zcash && state.memo);
};

async function loadConfig() {
  const cfg = await (await fetch("config.json")).json();
  $("agent").value = cfg.agentUa ?? "";
  state.valueZats = cfg.valueZats ?? state.valueZats;
  for (const pv of cfg.packages ?? ["10"]) $("pv").add(new Option(`₹${pv}`, pv));
  $("amount-hint").textContent = `Sends ${zatsToZec(state.valueZats)} TAZ plus the memo from your shielded balance.`;
}

async function findWallet() {
  try {
    await detectProvider(3000);
    const wallet = getNoirWallet();
    show($("wallet-status"), `Noir Wallet found${wallet.version ? ` (v${wallet.version})` : ""}. Not connected yet.`);
    $("connect").disabled = false;
    return wallet;
  } catch {
    show($("wallet-status"), "Noir Wallet not found. Install the testnet build (see README → Noir composer) and reload.", "err");
    return null;
  }
}

$("connect").addEventListener("click", async () => {
  const wallet = getNoirWallet();
  try {
    const accounts = await wallet.zcash.connect();
    assertTestnetWallet(accounts);
    state.zcash = wallet.zcash;
    show($("wallet-status"), `Connected: ${short(accounts.shielded)}`, "ok");
  } catch (err) {
    state.zcash = null;
    show($("wallet-status"), err.message, "err");
  }
  refresh();
});

$("compose").addEventListener("click", async () => {
  const secretInput = $("secret");
  try {
    const { memo, bytes } = await composeIntent({ pv: $("pv").value, to: $("alias").value, secret: secretInput.value });
    state.memo = memo;
    $("memo").hidden = false;
    $("memo").textContent = `${memo}\n(${bytes} bytes)`;
  } catch (err) {
    state.memo = null;
    $("memo").hidden = false;
    $("memo").textContent = err.message;
  } finally {
    secretInput.value = "";
    refresh();
  }
});

$("send").addEventListener("click", async () => {
  $("send").disabled = true;
  show($("result"), "Waiting for approval in Noir Wallet…");
  try {
    const { txid, explorer } = await sendIntent({ zcash: state.zcash, agentUa: $("agent").value.trim(), valueZats: state.valueZats, memo: state.memo });
    $("result").className = "ok";
    $("result").replaceChildren("Sent. txid ", Object.assign(document.createElement("code"), { textContent: txid }), " · ",
      Object.assign(document.createElement("a"), { href: explorer, target: "_blank", rel: "noopener", textContent: "explorer" }));
    state.memo = null; // one memo, one send: a re-send would be a replay the agent rejects anyway
  } catch (err) {
    show($("result"), err.message, "err");
  }
  refresh();
});

for (const id of ["agent", "secret"]) $(id).addEventListener("input", refresh);
// A composed memo is only valid for the fields it was signed with.
for (const id of ["alias", "pv"]) $(id).addEventListener("input", () => { state.memo = null; $("memo").hidden = true; refresh(); });
await loadConfig().catch((err) => show($("amount-hint"), `Could not load config.json: ${err.message}`, "err"));
await findWallet();
refresh();
