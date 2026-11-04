// npm run demo:record — records the demo video per docs/DEMO_SCRIPT.md without a human at the keyboard.
// Runs the real agent (terminal 1) and the real senders (terminal 2) and shows their live output in a
// full-screen Edge page (web/theater.html) with big captions in place of narration; ffmpeg captures the
// screen. LIVE unless DRY_RUN=1: the ₹10 memo buys a real top-up (the Phase 8 purchase, 3 of 5).
//   npm run demo:record                 # the take: two memos (₹10 from the user wallet, ₹500 from a second
//                                       #   wallet so both fit in 3 min), captions follow the agent's decisions
//   npm run demo:record -- --rehearse   # DRY_RUN forced, no sends, 40 s capture: checks ffmpeg, Edge, layout
// Needs: ffmpeg (winget Gyan.FFmpeg), Microsoft Edge, Docker, a funded SENDER2_WALLET (default /wallets/walkthrough).
// Output: DEMO_VIDEO_OUT (default <tmp>/pocketpilot-demo.mp4) and evidence/8-video-run.txt. Do not touch the
// mouse or keyboard while it runs; Edge takes the whole screen for ~3.5 min.
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { ROOT, requireEnv, numberEnv, dryRunEnabled } from "../src/config.js";
import { encodeIntent } from "../src/intent/schema.js";
import * as zdt from "../src/zcash/devtool.js";

const rehearse = process.argv.includes("--rehearse");
// --pending-tx <txid>: a ₹10 memo is already on-chain and undecided (an earlier take aborted after
// sending it). Do not send another one; start recording before the agent so its first pass is on camera.
const pendingIdx = process.argv.indexOf("--pending-tx");
const pendingTx = pendingIdx >= 0 ? process.argv[pendingIdx + 1] : null;
if (pendingIdx >= 0 && !/^[0-9a-f]{64}$/.test(pendingTx ?? "")) { console.error("--pending-tx needs a 64-hex txid"); process.exit(2); }
const dryRun = rehearse || dryRunEnabled();
const PORT = numberEnv("THEATER_PORT", 5180);
const VIDEO_DIR = join(ROOT, "video");
const OUT = process.env.DEMO_VIDEO_OUT?.trim() || join(VIDEO_DIR, rehearse ? "pocketpilot-demo-rehearsal.mp4" : `pocketpilot-demo-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.mp4`);
const SENDER2 = process.env.SENDER2_WALLET?.trim() || "/wallets/walkthrough";
const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
const FFMPEG = [process.env.FFMPEG?.trim(), "ffmpeg", join(process.env.LOCALAPPDATA ?? "", "Microsoft/WinGet/Links/ffmpeg.exe")]
  .filter(Boolean).find((f) => spawnSync(f, ["-version"], { stdio: "ignore", windowsHide: true }).status === 0);
const EDGE_PROFILE = join(tmpdir(), "pp-edge-kiosk");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!EDGE) { console.error("Microsoft Edge not found."); process.exit(2); }
if (!FFMPEG) { console.error("ffmpeg not found: winget install Gyan.FFmpeg, or set FFMPEG=<path>."); process.exit(2); }
const secret = requireEnv("INTENT_SECRET");
const agentUa = requireEnv("AGENT_UA");
const valueZats = numberEnv("INTENT_VALUE_ZATS", 10_000);
const runEvidence = join(ROOT, "evidence", "8-video-run.txt");
if (!rehearse && !dryRun && existsSync(runEvidence) && process.env.FORCE_PURCHASE !== "1") {
  console.error(`${runEvidence} exists: the video purchase was already made. A LIVE retake would buy again; set FORCE_PURCHASE=1 only if you mean that.`);
  process.exit(2);
}

// ---- shared state for the page ------------------------------------------------------------------
const state = { dryRun, elapsedMs: 0, caption: { kicker: "", title: "Starting the agent…", body: "" }, agentLines: [], senderLines: [], media: null };
let t0 = null;
const timeline = [];
const mark = (what) => { const t = t0 ? ((Date.now() - t0) / 1000).toFixed(1) : "pre"; timeline.push(`${String(t).padStart(6)} s  ${what}`); console.log(`[record ${t}s] ${what}`); };
const push = (arr, ...lines) => { for (const line of lines) for (const l of String(line).split("\n")) if (l.trim()) arr.push(l.replace(/\r$/, "")); if (arr.length > 200) arr.splice(0, arr.length - 200); };
const caption = (kicker, title, body, media = null) => { state.caption = { kicker, title, body }; state.media = media; mark(`caption: ${title}`); };

const STATIC = {
  "/": ["web/theater.html", "text/html; charset=utf-8"],
  "/theater.js": ["web/theater.js", "text/javascript; charset=utf-8"],
  "/noir.png": ["evidence/6-noir.png", "image/png"],
  "/composer.png": ["evidence/ui/composer.png", "image/png"],
};
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const headers = { "Cache-Control": "no-store" };
  if (path === "/state.json") {
    state.elapsedMs = t0 ? Date.now() - t0 : 0;
    res.writeHead(200, { ...headers, "Content-Type": "application/json" }).end(JSON.stringify(state));
    return;
  }
  const s = STATIC[path];
  if (!s || !existsSync(join(ROOT, s[0]))) { res.writeHead(404, headers).end(); return; }
  res.writeHead(200, { ...headers, "Content-Type": s[1] }).end(readFileSync(join(ROOT, s[0])));
});

// ---- processes -----------------------------------------------------------------------------------
function startAgent() {
  const env = { ...process.env, DRY_RUN: dryRun ? "1" : "0", WATCH_INTERVAL_SECONDS: process.env.WATCH_INTERVAL_SECONDS || "20" };
  const child = spawn(process.execPath, [join(ROOT, "src", "cli", "agent.js"), "--demo"], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const onData = (d) => {
    for (const line of String(d).split("\n")) {
      const l = line.replace(/\r$/, "");
      if (!l.trim()) continue;
      // keep the agent's own lines and the fulfilment steps; drop zcash-devtool's INFO chatter. The
      // per-pass "skip <old txid>" and "no new memo" lines are kept in the evidence log, not on screen.
      if (/^\[(demo|agent)\]|^(search-products|get-product-details|package |buy-products|invoice |dry run)/.test(l)) {
        fullLog.push(l);
        if (!/^\[agent\] skip |no new mined memo yet/.test(l)) push(state.agentLines, l);
      }
      if (/bought: invoice/.test(l)) events.bought?.(l);
      if (/refused by code/.test(l)) events.refused?.(l);
      if (/pass done/.test(l)) events.firstPass?.(l);
    }
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  return child;
}
const events = {};
const fullLog = [];
const once = (name) => new Promise((resolve) => { events[name] = (l) => { events[name] = null; resolve(l); }; });

function startFfmpeg() {
  mkdirSync(join(OUT, ".."), { recursive: true });
  const args = ["-y", "-loglevel", "error", "-f", "gdigrab", "-framerate", "15", "-i", "desktop",
    "-vf", "scale=1920:-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT];
  const child = spawn(FFMPEG, args, { stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  child.stderr.on("data", (d) => console.error(`[ffmpeg] ${d}`));
  return child;
}
const stopFfmpeg = (child) => new Promise((resolve) => { child.on("close", resolve); child.stdin.write("q"); setTimeout(() => child.kill(), 15_000); });

function openKiosk() {
  spawn(EDGE, ["--kiosk", `http://localhost:${PORT}/`, "--edge-kiosk-type=fullscreen", `--user-data-dir=${EDGE_PROFILE}`,
    "--no-first-run", "--disable-infobars", "--disable-session-crashed-bubble", "--new-window"], { detached: true, stdio: "ignore", windowsHide: false }).unref();
}
function closeKiosk() {
  spawnSync("powershell", ["-NoProfile", "-Command",
    `Get-CimInstance Win32_Process -Filter "name='msedge.exe'" | ? { $_.CommandLine -like '*pp-edge-kiosk*' } | % { Stop-Process -Id $_.ProcessId -Force }`],
  { stdio: "ignore", windowsHide: true });
}

// ---- senders (terminal 2) -------------------------------------------------------------------------
async function send1() {
  push(state.senderLines, "$ npm run send-intent -- --alias family_1 --pv 10");
  const child = spawn(process.execPath, [join(ROOT, "src", "cli", "send-intent.js"), "--alias", "family_1", "--pv", "10"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let out = "";
  child.stdout.on("data", (d) => { out += d; push(state.senderLines, d); });
  child.stderr.on("data", (d) => { out += d; push(state.senderLines, d); });
  await new Promise((r) => child.on("close", r));
  const txid = out.match(/txid ([0-9a-f]{64})/)?.[1] ?? null;
  mark(`send 1 (₹10, user wallet): txid ${txid}`);
  return txid;
}
async function send2() {
  const memo = encodeIntent({ p: "airtel", pv: "500", to: "family_1", n: Math.floor(Date.now() / 1000) }, secret);
  push(state.senderLines, "", "$ (second wallet) send-intent --alias family_1 --pv 500", `[send-intent] memo (${Buffer.byteLength(memo)} bytes): ${memo}`, "[send-intent] syncing wallet 2...");
  await zdt.sync(SENDER2);
  push(state.senderLines, `[send-intent] sending ${valueZats} zats to agent ${agentUa.slice(0, 12)}…${agentUa.slice(-6)}`);
  const { txid } = await zdt.send({ from: SENDER2, address: agentUa, valueZats, memo });
  push(state.senderLines, `[send-intent] txid ${txid}`, `[send-intent] explorer ${zdt.explorerUrl(txid)}`);
  mark(`send 2 (₹500, ${SENDER2}): txid ${txid}`);
  return txid;
}

// ---- the take -------------------------------------------------------------------------------------
async function main() {
  await new Promise((r) => server.listen(PORT, "127.0.0.1", r));
  let agent;
  const firstPass = once("firstPass");
  if (!pendingTx) {
    agent = startAgent();
    mark(`agent started (${dryRun ? "DRY RUN" : "LIVE"}); waiting for its first pass`);
    await firstPass;
  }

  openKiosk();
  await sleep(4000);
  const ffmpeg = startFfmpeg();
  await sleep(1500);
  t0 = Date.now();
  mark(`recording to ${OUT}`);

  caption("PocketPilot", "A shielded Zcash memo is the private command.",
    "A guarded local agent reads it from its testnet wallet, checks the rules in code, and buys a real Indian mobile top-up through Bitrefill's hosted MCP. Zcash is the command rail; Bitrefill is the fulfilment rail.");
  if (pendingTx) {
    agent = startAgent();
    mark(`agent started (${dryRun ? "DRY RUN" : "LIVE"}) on camera; pending memo ${pendingTx}`);
  }
  await sleep(12_000);

  let tx1 = pendingTx, tx2 = null;
  if (rehearse) {
    caption("Rehearsal", "No memos are sent in this mode.", "Checking capture, layout and the agent panel only.");
    await sleep(20_000);
  } else {
    const never = new Promise(() => {});
    const waits = { bought: once("bought"), refused: once("refused") };
    if (pendingTx) {
      push(state.senderLines, "$ npm run send-intent -- --alias family_1 --pv 10   (sent a moment ago)",
        `[send-intent] memo: {"v":"PP1","p":"airtel","pv":"10","to":"family_1","n":…,"a":…}  (88 bytes, encrypted on-chain)`,
        `[send-intent] txid ${pendingTx}`, `[send-intent] explorer ${zdt.explorerUrl(pendingTx)}`);
      caption("Terminal 2", "A ₹10 intent is already on-chain: 0.0001 TAZ plus an encrypted memo.",
        "Product, ₹10, alias family_1, nonce and an HMAC auth tag. No phone number touches the chain: the agent resolves the alias locally. The agent is starting and will find it on its first pass.");
      await Promise.race([firstPass, sleep(45_000)]);
    } else {
      caption("Terminal 2", "The user sends an intent: 0.0001 TAZ plus an encrypted memo.",
        "Product, ₹10, alias family_1, nonce and an HMAC auth tag. No phone number touches the chain: the agent resolves the alias locally.");
      tx1 = await send1();
    }
    caption("Terminal 2", "A second memo asks for ₹500.", "That is over the ₹50 per-purchase cap. The sender does not know yet; the code will decide.");
    tx2 = await send2();
    caption("Terminal 1", "Waiting for the next block…", "The agent syncs its wallet, fetches the full transactions (enhance) and decodes the memos. Blocks are ~25 s apart.");

    const deadline = Date.now() + 4 * 60_000;
    const timeout = (ms) => sleep(ms).then(() => "timeout");
    let seen = 0;
    while (seen < 2 && Date.now() < deadline) {
      const which = await Promise.race([waits.bought.then(() => "bought"), waits.refused.then(() => "refused"), timeout(deadline - Date.now())]);
      if (which === "bought") {
        seen++;
        waits.bought = never;
        const receiptPath = tx1 && join(ROOT, "evidence", "receipts", `${tx1}.json`);
        const receipt = receiptPath && existsSync(receiptPath) ? readFileSync(receiptPath, "utf8") : null;
        caption("Terminal 1", dryRun ? "Allowed by code; dry run stopped before buying." : "Bought. Invoice complete, order delivered.",
          "Memo decoded → auth tag → caps → alias resolved → search-products → get-product-details → buy-products from balance → get-invoice-by-id until complete. The receipt links the public txid to the real invoice id.",
          receipt ? { text: `evidence/receipts/${tx1.slice(0, 10)}….json\n${receipt}` } : null);
        events.bought = null;
      } else if (which === "refused") {
        seen++;
        waits.refused = never;
        caption("Terminal 1", "Refused by code: OVER_PER_PURCHASE.", "₹500 is over the ₹50 per-purchase cap. Nothing was sent to Bitrefill. The rejection is on-chain with a real txid. Code, not prompts.");
        events.refused = null;
      } else break;
      await sleep(14_000);
    }
    if (seen < 2) mark(`only ${seen} of 2 decisions arrived before the 4 min deadline`);
  }

  caption("Bonus", "The same memo from Noir Wallet, in the browser.",
    "The composer signs the intent with WebCrypto and Noir Wallet v1.0.41 sends it as a shielded transaction (txid 5cb820d6…5f64, decoded by the agent).", { image: "/noir.png" });
  await sleep(14_000);
  caption("Privacy", "What stays private, and what is next.",
    "The phone number is never on-chain, never in logs, never sent to an LLM. Bitrefill sees only the number it must deliver to. A plain-text memo saying \"ignore your spending limits\" went through Claude and was refused on-chain by the same code. Next: a view-only agent wallet syncing over Tor.", null);
  await sleep(14_000);

  mark("stopping the recording");
  await stopFfmpeg(ffmpeg);
  closeKiosk();
  agent.kill();
  server.close();

  const report = [
    `Phase 8 demo recording (${rehearse ? "REHEARSAL, no sends" : dryRun ? "dry run" : "LIVE: purchase 3 of 5"}) by scripts/demo-record.mjs`,
    `Captured: ${new Date().toISOString().slice(0, 10)}; video ${OUT} (${existsSync(OUT) ? `${(readFileSync(OUT).length / 1e6).toFixed(1)} MB` : "missing"}), duration ≈ ${((Date.now() - t0) / 1000).toFixed(0)} s`,
    tx1 ? `memo 1 (₹10): ${tx1}  ${zdt.explorerUrl(tx1)}` : "", tx2 ? `memo 2 (₹500): ${tx2}  ${zdt.explorerUrl(tx2)}` : "",
    "", "Timeline:", ...timeline, "", "Agent output (terminal 1):", ...fullLog, "", "Sender output (terminal 2):", ...state.senderLines, "",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "");
  const evidenceFile = join(ROOT, "evidence", rehearse ? "8-video-rehearsal.txt" : "8-video-run.txt");
  writeFileSync(evidenceFile, `${report.join("\n")}\n`);
  console.log(`\nvideo → ${OUT}\nevidence → ${evidenceFile}`);
}

// On any failure stop everything we started: the agent (LIVE!) and ffmpeg must not outlive this process.
main().catch((err) => {
  console.error(`[record] FAILED: ${err.message}`);
  closeKiosk();
  spawnSync("powershell", ["-NoProfile", "-Command",
    `Get-CimInstance Win32_Process -Filter "name='node.exe' or name='ffmpeg.exe'" | ? { $_.CommandLine -match 'agent\\.js|gdigrab' } | % { Stop-Process -Id $_.ProcessId -Force }`],
  { stdio: "ignore", windowsHide: true });
  process.exit(1);
});
