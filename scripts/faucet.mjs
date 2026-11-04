// npm run faucet: asks the public testnet faucet for 0.1 TAZ for this repo's user wallet.
// zcash-faucet's proof-of-work needs Node >= 24.7, so it runs in a node:24-slim container
// (Phase 0, evidence/0-funding.txt: ~4 min of proof-of-work, 0.1 TAZ per 24 h).
// Alternative without Docker: paste the address into https://faucet.testnet.valargroup.dev
import { spawnSync } from "node:child_process";
import { listAddresses } from "../src/zcash/devtool.js";

const FAUCET = "zcash-faucet@1.2.1";

const [userUa] = await listAddresses("user");
if (!userUa) {
  console.error("✖ no user wallet address; run npm run setup first.");
  process.exit(1);
}
console.log(`Requesting testnet TAZ for ${userUa.slice(0, 12)}…${userUa.slice(-6)} (proof-of-work takes a few minutes)`);
const res = spawnSync("docker", ["run", "--rm", "node:24-slim", "npx", "-y", FAUCET, userUa], { stdio: "inherit" });
if (res.status !== 0) {
  console.error("✖ faucet request failed (it allows one drip per 24 h). Try https://faucet.testnet.valargroup.dev instead.");
  process.exit(1);
}
console.log("Next: npm run doctor. The TAZ becomes spendable after some confirmations; doctor shows WARN until then.");
