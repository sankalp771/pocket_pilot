// Connected agent (R1–R5): watches the agent wallet and fulfils each allowed PP1 memo exactly once.
// Usage: npm start                     loop every WATCH_INTERVAL_SECONDS (default 30)
//        npm run demo                  same loop, with plain-language narration (--demo)
//        node src/cli/agent.js --once  one pass, then exit (used by the live test's restart check)
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { numberEnv, requireEnv } from "../config.js";
import { createAgent } from "../agent/runtime.js";
import { introLines, outcomeLines, usageLine } from "../agent/narrate.js";
import { maskPhone } from "../bitrefill/fulfil.js";

export async function run({ once = false, demo = false, log = console.log } = {}) {
  const intervalSeconds = numberEnv("WATCH_INTERVAL_SECONDS", 30);
  const say = (lines) => { for (const line of lines) log(`[demo] ${line}`); };
  if (demo) log("[demo] starting: syncing the agent wallet and connecting to Bitrefill's hosted MCP…");
  const agent = await createAgent({ log });
  if (demo) {
    say(introLines({
      cfg: agent.cfg, ledgerData: agent.ledger.data, dryRun: agent.dryRun, intervalSeconds,
      agentUa: requireEnv("AGENT_UA"), phoneMasked: maskPhone(process.env.DEMO_PHONE_E164),
      nlModel: agent.interpreter?.model ?? null,
    }));
  }
  try {
    for (;;) {
      try {
        const { seen, outcomes } = await agent.poll();
        log(`[agent] pass done: ${seen} memo(s) seen, ${outcomes.length} new`);
        if (demo) {
          for (const o of outcomes) say(outcomeLines(o));
          say(outcomes.length ? [usageLine(agent.ledger.data, agent.cfg)]
            : [`no new mined memo yet; next check in ${intervalSeconds} s (blocks are ~25 s apart)`]);
        }
      } catch (err) {
        if (once) throw err;
        log(`[agent] pass failed, retrying in ${intervalSeconds} s: ${err.message}`);
      }
      if (once) return;
      await new Promise((resolve) => setTimeout(resolve, intervalSeconds * 1000));
    }
  } finally {
    await agent.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    once: { type: "boolean", default: false }, demo: { type: "boolean", default: false },
  } });
  run({ once: values.once, demo: values.demo }).catch((err) => {
    console.error(`[agent] FAILED: ${err.message}`);
    process.exit(1);
  });
}
