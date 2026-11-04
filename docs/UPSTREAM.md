# Upstream contributions (Phase 7, Continuing)

Two contributions back to the projects we build on, each from something we actually hit. Both are published (with the user's go-ahead) and open.

| Where | What | Link | Evidence |
|---|---|---|---|
| `zcash/zcash-devtool` | PR: walkthrough section "Sending and Reading Memos" | https://github.com/zcash/zcash-devtool/pull/271 | `evidence/7-pr-url.txt`, `evidence/7-walkthrough-run.txt` |
| `bitrefill/agents` | Issue: MCP `buy-products` reply envelope is undocumented | https://github.com/bitrefill/agents/issues/18 | `evidence/7-issue-url.txt`, `evidence/1-invoice-error.txt` |

## 1. zcash-devtool PR #271

**Gap:** `doc/walkthrough.md` (upstream `main` `0b3436bb`) covers `init`, `sync`, `balance` and the PCZT flow, but not `wallet send --memo`, and not how to read a received memo. The part that cost us time in Phase 2 (ADR 015): after `sync` alone, `list-tx` shows the received note with `0 memos`, because compact blocks don't carry memos; the memo appears only after `wallet enhance`.

**Change:** `send -i … --address … --value … --memo …`; on the receiver `sync` → `list-tx` (no memo) → `enhance` → `list-tx` (memo); `--mode csv` for the memo text, `--json` lists only txids and heights. Every block was run on testnet against the image built from upstream `main` (send txid `6db4cbf8…5358`, receiver a throwaway wallet).

**Source:** commit `8ccab61` on `sankalp771/zcash-devtool` branch `walkthrough-memos`; same change as `docs/upstream/zcash-devtool-walkthrough-memos.patch`; PR text `docs/upstream/zcash-devtool-pr.md`. If review asks for changes: commit on that branch (local clone `D:\tmp\zcash-devtool-upstream`, or a fresh clone + `git am` of the patch) and `git push fork walkthrough-memos`.

## 2. bitrefill/agents issue #18

**Friction (Phase 1, `evidence/1-invoice-error.txt`):** `buy-products` replies `{ "response": { "invoice_id", … }, "agent_instructions" }`, while every read tool replies with the bare object. Our agent read `invoice_id` at the top level, found none and stopped with `NO_INVOICE_ID` after the balance was charged; the top-up was delivered 19 s later. ADR 014 (never retry `buy-products`) is what prevented a double purchase.

**Not a duplicate:** open PR bitrefill/agents#14 fixes the skill's shut-down `/mcp/<key>` URL, the 12-tool list and `invoice_status` (three of our `FEEDBACK.md` items, so we didn't file them). It does not describe the `buy-products` reply, and the live `tools/list` entry for `buy-products` has no `outputSchema`. Issue text: `docs/upstream/bitrefill-agents-issue.md`.

The REST items in `FEEDBACK.md` (`/accounts/balance` shows only the BTC sub-account; `api.md` polls for `status: "complete"` while a delivered balance invoice reports `all_delivered`) stay in the private Bitrefill feedback.
