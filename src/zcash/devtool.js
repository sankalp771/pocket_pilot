// spawn wrapper around the zcash-devtool Docker image. No shell: every argument (including the
// memo) is passed as its own argv element, so Windows quoting never touches it.
// `-t` is mandatory: the image is built with the `tui` feature and fails with "os error 11" without a terminal.
import { spawn } from "node:child_process";
import { join } from "node:path";
import { ROOT } from "../config.js";

const ANSI = /\x1b\[[0-?]*[ -\/]*[@-~]|\x1b\][^\x07]*\x07/g;
const TXID = /\b[0-9a-f]{64}\b/;

export function stripAnsi(text) {
  return text.replace(ANSI, "").replace(/\r\n?/g, "\n");
}

export function zcashConfig() {
  return {
    image: process.env.ZDT_IMAGE?.trim() || "pocketpilot/zcash-devtool",
    server: process.env.ZDT_SERVER?.trim() || "zecrocks",
    walletsHostDir: join(ROOT, "wallets"),
    userWallet: process.env.USER_WALLET_DIR?.trim() || "/wallets/user",
    agentWallet: process.env.AGENT_WALLET_DIR?.trim() || "/wallets/agent",
  };
}

export function dockerArgs(args, cfg = zcashConfig()) {
  return ["run", "--rm", "-t", "--mount", `type=bind,src=${cfg.walletsHostDir},dst=/wallets`, cfg.image, ...args];
}

export function run(args, { timeoutMs = 180_000, cfg = zcashConfig() } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("docker", dockerArgs(args, cfg), { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.on("error", (err) => { clearTimeout(timer); reject(new Error(`docker not runnable: ${err.message}`)); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const text = stripAnsi(out);
      if (code === 0) return resolve(text);
      const why = signal ? `killed (${signal}) after ${timeoutMs} ms` : `exit ${code}`;
      reject(new Error(`zcash-devtool ${args.slice(0, 4).join(" ")} failed: ${why}\n${text.slice(-2000)}`));
    });
  });
}

const walletDir = (which, cfg) => (which === "user" ? cfg.userWallet : which === "agent" ? cfg.agentWallet : which);
const keyFile = (dir) => `${dir}/key.txt`;

export function sync(which, cfg = zcashConfig()) {
  return run(["wallet", "-w", walletDir(which, cfg), "sync", "-s", cfg.server], { timeoutMs: 600_000, cfg });
}

// Fetches full transactions for compact-block hits. Without this, list-tx shows received notes but no memos.
export function enhance(which, cfg = zcashConfig()) {
  return run(["wallet", "-w", walletDir(which, cfg), "enhance", "-s", cfg.server], { timeoutMs: 300_000, cfg });
}

export function balance(which, cfg = zcashConfig()) {
  return run(["wallet", "-w", walletDir(which, cfg), "balance"], { cfg });
}

export function listTxRaw(which, cfg = zcashConfig()) {
  return run(["wallet", "-w", walletDir(which, cfg), "list-tx"], { cfg });
}

// Chain tip as the wallet last synced it (`wallet get-info` prints one JSON line).
export async function chainTipHeight(which, cfg = zcashConfig()) {
  return parseChainTip(await run(["wallet", "-w", walletDir(which, cfg), "get-info"], { cfg }));
}

export function parseChainTip(output) {
  const height = output.match(/"chain_tip_height":\s*(\d+)/)?.[1];
  if (!height) throw new Error(`get-info printed no chain_tip_height:\n${output.slice(-500)}`);
  return Number(height);
}

export async function send({ from = "user", address, valueZats, memo }, cfg = zcashConfig()) {
  if (!address?.startsWith("utest1")) throw new Error("send: address must be a testnet unified address (utest1...)");
  if (!Number.isSafeInteger(valueZats) || valueZats <= 0) throw new Error("send: valueZats must be a positive integer");
  const dir = walletDir(from, cfg);
  const args = ["wallet", "-w", dir, "send", "-i", keyFile(dir), "-s", cfg.server,
    "--address", address, "--value", String(valueZats)];
  if (memo !== undefined) args.push("--memo", memo);
  const output = await run(args, { timeoutMs: 600_000, cfg });
  const txid = parseSendTxid(output);
  if (!txid) throw new Error(`send finished but no txid was found in the output:\n${output.slice(-2000)}`);
  return { txid, output };
}

// The last 64-hex token printed by `send` is the txid.
export function parseSendTxid(output) {
  const hits = output.split("\n").map((l) => l.match(TXID)?.[0]).filter(Boolean);
  return hits.at(-1) ?? null;
}

export const explorerUrl = (txid) => `https://testnet.zcashexplorer.app/transactions/${txid}`;
