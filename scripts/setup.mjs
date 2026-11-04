// npm run setup: everything a fresh clone needs before `npm run doctor`. Safe to re-run: each step
// is skipped when it is already done. Buys nothing and never prints secrets or the mnemonic.
//   1. Node >= 22, Docker reachable       4. zcash-devtool image: local → pull prebuilt → build from source
//   2. npm ci (if node_modules missing)    5. user + agent wallets on the public testnet
//   3. .env from .env.example, INTENT_SECRET generated, AGENT_UA filled in from the agent wallet
// Flags: --build  build the image from source (~25-30 min) instead of pulling the prebuilt one.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const ENV = join(ROOT, ".env");
// Prebuilt from docker/zcash-devtool.Dockerfile (linux/amd64; runs emulated on Apple Silicon). ADR 018.
export const PREBUILT_IMAGE = "docker.io/sankalp771/pocketpilot-zcash-devtool:1";

const step = (n, text) => console.log(`\n[setup ${n}/5] ${text}`);
const ok = (text) => console.log(`  ✔ ${text}`);
const warn = (text) => console.log(`  ! ${text}`);
function die(text) {
  console.error(`  ✖ ${text}`);
  process.exit(1);
}
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { stdio: "inherit", cwd: ROOT, ...opts });
const quiet = (cmd, args) => spawnSync(cmd, args, { stdio: "pipe", encoding: "utf8", windowsHide: true });

// Sets KEY=value in .env text: fills an existing (possibly empty) line, or appends one.
export function setEnvValue(text, key, value) {
  const line = new RegExp(`^${key}=.*$`, "m");
  return line.test(text) ? text.replace(line, `${key}=${value}`) : `${text.replace(/\n?$/, "\n")}${key}=${value}\n`;
}
export const envValue = (text, key) => text.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1]?.trim() ?? "";

async function main() {
  const build = process.argv.includes("--build");

  step(1, "Node and Docker");
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 22) die(`Node ${process.versions.node} found; PocketPilot needs Node 22 or newer.`);
  ok(`Node ${process.versions.node}`);
  const docker = quiet("docker", ["version", "--format", "{{.Server.Version}}"]);
  if (docker.status !== 0) die("Docker is not reachable. Install/start Docker Desktop, then re-run npm run setup.");
  ok(`Docker ${docker.stdout.trim()}`);

  step(2, "npm dependencies");
  if (existsSync(join(ROOT, "node_modules", "@modelcontextprotocol", "sdk"))) ok("already installed");
  else if (sh("npm ci --no-audit --no-fund", [], { shell: true }).status !== 0) die("npm ci failed.");
  else ok("installed");

  step(3, ".env");
  if (!existsSync(ENV)) {
    copyFileSync(join(ROOT, ".env.example"), ENV);
    ok("created .env from .env.example");
  } else ok(".env exists; only empty values are filled in");
  let env = readFileSync(ENV, "utf8");
  if (!envValue(env, "INTENT_SECRET")) {
    env = setEnvValue(env, "INTENT_SECRET", randomBytes(32).toString("hex"));
    writeFileSync(ENV, env);
    ok("generated INTENT_SECRET (64 hex, not printed)");
  } else ok("INTENT_SECRET already set");
  process.loadEnvFile(ENV);

  // Imported only now: config.js reads .env when it is first imported.
  const zdt = await import("../src/zcash/devtool.js");
  const { image } = zdt.zcashConfig();

  step(4, `zcash-devtool image (${image})`);
  if (!build && quiet("docker", ["image", "inspect", image]).status === 0) ok("already present");
  else if (!build && sh("docker", ["pull", "--platform", "linux/amd64", PREBUILT_IMAGE]).status === 0) {
    if (quiet("docker", ["tag", PREBUILT_IMAGE, image]).status !== 0) die(`could not tag ${PREBUILT_IMAGE} as ${image}`);
    ok(`pulled ${PREBUILT_IMAGE}`);
  } else {
    if (!build) warn("prebuilt image unavailable; building from source instead (~25-30 min)");
    if (sh("docker", ["build", "-f", "docker/zcash-devtool.Dockerfile", "-t", image, "."]).status !== 0) die("docker build failed.");
    ok("built from source");
  }

  step(5, "wallets (public Zcash testnet)");
  for (const which of ["user", "agent"]) {
    const hostDir = join(ROOT, "wallets", which);
    if (existsSync(join(hostDir, "keys.toml"))) { ok(`${which} wallet exists`); continue; }
    mkdirSync(hostDir, { recursive: true });
    await zdt.initWallet(which);
    ok(`${which} wallet created (birthday = chain tip; mnemonic age-encrypted in wallets/${which}/, gitignored)`);
  }
  const [agentUa] = await zdt.listAddresses("agent");
  const [userUa] = await zdt.listAddresses("user");
  if (!agentUa || !userUa) die("list-addresses printed no utest1… address.");
  env = readFileSync(ENV, "utf8");
  const current = envValue(env, "AGENT_UA");
  if (!current) {
    writeFileSync(ENV, setEnvValue(env, "AGENT_UA", agentUa));
    ok("AGENT_UA written to .env");
  } else if (current !== agentUa) {
    warn("AGENT_UA in .env is not this repo's agent wallet. Memos would go elsewhere; clear it and re-run setup.");
  } else ok("AGENT_UA matches the agent wallet");

  console.log(`
Done. Your user wallet (sends the intents):
  ${userUa}

Next:
  1. In .env, fill BITREFILL_API_KEY (https://www.bitrefill.com/account/api-keys) and DEMO_PHONE_E164
     (your own Airtel India prepaid number, e.g. +9198XXXXXXXX). DRY_RUN=1 means nothing is bought.
  2. Fund the user wallet with testnet TAZ (free):
       npm run faucet        # zcash-faucet in Docker, ~4 min proof-of-work, 0.1 TAZ
     or paste the address above into https://faucet.testnet.valargroup.dev
  3. npm run doctor        # every row PASS (a WARN on TAZ means: wait for confirmations)
  4. npm run demo          # terminal 1;  terminal 2: npm run send-intent -- --alias family_1 --pv 10`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => die(err.message));
}
