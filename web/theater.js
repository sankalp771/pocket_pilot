// Renders /state.json from scripts/demo-record.mjs: real agent and sender output, plus captions.
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
const cls = (line) => {
  if (/^\[demo\] ✓/.test(line)) return "ok";
  if (/^\[demo\] [✗!]/.test(line) || /rejected:|refused/.test(line)) return "bad";
  if (/PP1-NL/.test(line)) return "nl";
  if (/^\[demo\]/.test(line)) return "demo";
  if (/^\[agent\] skip|pass done|no new mined memo/.test(line)) return "dim";
  return "";
};
const render = (el, lines, max) => {
  el.innerHTML = lines.slice(-max).map((l) => `<span class="${cls(l)}">${esc(l)}</span>`).join("\n");
  el.scrollTop = el.scrollHeight;
};
const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

async function tick() {
  try {
    const s = await (await fetch("state.json", { cache: "no-store" })).json();
    render($("agent"), s.agentLines ?? [], 34);
    render($("sender"), s.senderLines ?? [], 14);
    $("k").textContent = s.caption?.kicker ?? "";
    $("title").textContent = s.caption?.title ?? "";
    $("body").textContent = s.caption?.body ?? "";
    $("clock").textContent = mmss(s.elapsedMs ?? 0);
    $("mode").textContent = s.dryRun ? "DRY RUN" : "LIVE";
    $("mode").className = `mode${s.dryRun ? " dry" : ""}`;
    const media = $("media");
    if (s.media?.image) { media.className = "media on"; media.innerHTML = `<img src="${s.media.image}" alt="">`; }
    else if (s.media?.text) { media.className = "media on"; media.innerHTML = `<pre>${esc(s.media.text)}</pre>`; }
    else { media.className = "media"; media.innerHTML = ""; }
  } catch { /* server not up yet */ }
}
setInterval(tick, 400);
tick();
