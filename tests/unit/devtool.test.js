// Offline tests for the pure helpers in src/zcash/devtool.js (no Docker needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripAnsi, dockerArgs, parseSendTxid, explorerUrl, parseBalance, parseAddresses } from "../../src/zcash/devtool.js";

const fixture = (name) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");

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

test("dockerArgs puts an --entrypoint override before the image", () => {
  const args = dockerArgs(["-c", "echo | zcash-devtool"], { image: "img", walletsHostDir: "/w" }, { entrypoint: "sh" });
  assert.deepEqual(args.slice(5), ["--entrypoint", "sh", "img", "-c", "echo | zcash-devtool"]);
});

test("parseBalance reads the summary of real `wallet balance` output (tests/fixtures/balance-user.txt)", () => {
  // Captured before a sync: change from earlier sends is counted in Balance but not yet spendable.
  assert.deepEqual(parseBalance(fixture("balance-user.txt")), { totalZats: 9_880_000, spendableZats: 0, height: 4581409 });
});

test("parseBalance sums the shielded Spendable lines and ignores Unshielded", () => {
  const text = [
    "     Height: 4578363", "    Balance:   0.10000000 TAZ", "     Sapling Spendable:   0.00000000 TAZ",
    "     Orchard Spendable:   0.00010000 TAZ", "    Ironwood Spendable:   0.10000000 TAZ", "  Unshielded Spendable:   1.00000000 TAZ",
  ].join("\n");
  assert.deepEqual(parseBalance(text), { totalZats: 10_000_000, spendableZats: 10_010_000, height: 4578363 });
  assert.throws(() => parseBalance("WalletSummary { }"), /no "Balance: … TAZ" line/);
});

test("parseAddresses picks the utest1 address out of list-addresses output", () => {
  const ua = `utest1${"q".repeat(80)}`;
  assert.deepEqual(parseAddresses(`Account AccountUuid(x)\n     Default Address: ${ua}\n█▀▀ QR █▀▀\n`), [ua]);
  assert.deepEqual(parseAddresses("no address"), []);
});

test("parseSendTxid takes the last 64-hex token", () => {
  const a = "a".repeat(64), b = "b".repeat(64);
  assert.equal(parseSendTxid(`Fetching ${a}\nSent\n${b}\n`), b);
  assert.equal(parseSendTxid("no txid here"), null);
});

test("explorerUrl points at the public testnet explorer", () => {
  assert.equal(explorerUrl("c".repeat(64)), `https://testnet.zcashexplorer.app/transactions/${"c".repeat(64)}`);
});
