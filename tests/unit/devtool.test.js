// Offline tests for the pure helpers in src/zcash/devtool.js (no Docker needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { stripAnsi, dockerArgs, parseSendTxid, explorerUrl } from "../../src/zcash/devtool.js";

test("stripAnsi removes colour codes and CRLF from tty output", () => {
  assert.equal(stripAnsi("\x1b[2m2026\x1b[0m \x1b[32m INFO\x1b[0m done\r\nnext\r\n"), "2026  INFO done\nnext\n");
});

test("dockerArgs always allocates a tty and keeps the memo as one argv element", () => {
  const memo = '{"v":"PP1","to":"a b"}';
  const args = dockerArgs(["wallet", "send", "--memo", memo], { image: "img", walletsHostDir: "D:\\x y\\wallets" });
  assert.deepEqual(args.slice(0, 3), ["run", "--rm", "-t"]);
  assert.equal(args[4], "type=bind,src=D:\\x y\\wallets,dst=/wallets");
  assert.equal(args.at(-1), memo);
});

test("parseSendTxid takes the last 64-hex token", () => {
  const a = "a".repeat(64), b = "b".repeat(64);
  assert.equal(parseSendTxid(`Fetching ${a}\nSent\n${b}\n`), b);
  assert.equal(parseSendTxid("no txid here"), null);
});

test("explorerUrl points at the public testnet explorer", () => {
  assert.equal(explorerUrl("c".repeat(64)), `https://testnet.zcashexplorer.app/transactions/${"c".repeat(64)}`);
});
