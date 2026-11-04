// Connected agent (R1–R5): watches the agent wallet and fulfils each allowed PP1 memo exactly once.
// Usage: npm start                     loop every WATCH_INTERVAL_SECONDS (default 30)
//        node src/cli/agent.js --once  one pass, then exit (used by the live test's restart check)
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { numberEnv } from "../config.js";
import { createAgent } from "../agent/runtime.js";

export async function run({ once = false, log = console.log } = {}) {
  const agent = await createAgent({ log });
  const intervalMs = numberEnv("WATCH_INTERVAL_SECONDS", 30) * 1000;
  try {
    for (;;) {
      try {
        const { seen, outcomes } = await agent.poll();
        log(`[agent] pass done: ${seen} memo(s) seen, ${outcomes.length} new`);
      } catch (err) {
        if (once) throw err;
        log(`[agent] pass failed, retrying in ${intervalMs / 1000} s: ${err.message}`);
      }
      if (once) return;
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
  } finally {
    await agent.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: { once: { type: "boolean", default: false } } });
  run({ once: values.once }).catch((err) => {
    console.error(`[agent] FAILED: ${err.message}`);
    process.exit(1);
  });
}
