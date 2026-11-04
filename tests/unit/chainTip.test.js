// Offline tests for the chain-tip parser in src/zcash/devtool.js. The sample is real `wallet get-info`
// output (evidence/0-wallets.txt). Not evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChainTip } from "../../src/zcash/devtool.js";

test("parseChainTip reads chain_tip_height from the get-info JSON line", () => {
  const out = '{"chain_name":"test","chain_tip_height":4578326,"server_uri":"https://testnet.zec.rocks:443"}\n';
  assert.equal(parseChainTip(out), 4578326);
});

test("parseChainTip refuses output with no height instead of guessing", () => {
  assert.throws(() => parseChainTip("error: wallet not found\n"), /no chain_tip_height/);
});
