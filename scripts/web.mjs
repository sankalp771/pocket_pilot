// npm run web: bundles the Noir composer (web/app.js → web/bundle.js, esbuild) and serves it on
// http://127.0.0.1:5173 (PORT to change). localhost counts as a secure context, so WebCrypto works
// and the Noir extension can inject. Serves exactly three paths; config.json carries only public
// values (agent address, amount, packages), never the secret or the phone number.
// --build-only: bundle and exit.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { ROOT, numberEnv } from "../src/config.js";
import { DEFAULTS as POLICY_DEFAULTS } from "../src/policy/guardrails.js";

const WEB = join(ROOT, "web");

export async function bundle() {
  await build({
    entryPoints: [join(WEB, "app.js")],
    outfile: join(WEB, "bundle.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    logLevel: "warning",
  });
}

export function publicConfig(env = process.env) {
  const packages = env.ALLOWED_PACKAGES?.trim()
    ? env.ALLOWED_PACKAGES.split(",").map((s) => s.trim()).filter(Boolean)
    : POLICY_DEFAULTS.allowedPackages;
  return { agentUa: env.AGENT_UA?.trim() ?? "", valueZats: numberEnv("INTENT_VALUE_ZATS", 10_000), packages };
}

const ROUTES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/bundle.js": ["bundle.js", "text/javascript; charset=utf-8"],
};

export function handler(req, res) {
  const path = new URL(req.url, "http://localhost").pathname;
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (req.method !== "GET") { res.writeHead(405, headers).end(); return; }
  if (path === "/config.json") {
    res.writeHead(200, { ...headers, "Content-Type": "application/json" }).end(JSON.stringify(publicConfig()));
    return;
  }
  const route = ROUTES[path];
  if (!route) { res.writeHead(404, headers).end("not found"); return; }
  res.writeHead(200, { ...headers, "Content-Type": route[1] }).end(readFileSync(join(WEB, route[0])));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await bundle();
  if (process.argv.includes("--build-only")) {
    console.log("web/bundle.js built");
  } else {
    const port = numberEnv("PORT", 5173);
    createServer(handler).listen(port, "127.0.0.1", () => {
      console.log(`Noir composer: http://localhost:${port}  (testnet only; Ctrl+C to stop)`);
    });
  }
}
