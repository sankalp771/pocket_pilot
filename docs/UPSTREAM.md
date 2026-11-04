# Upstream contributions (Phase 7, Continuing)

Two contributions back to the projects we build on, each from something we actually hit. Neither is claimed until its URL is in `evidence/7-pr-url.txt` / `evidence/7-issue-url.txt`.

## 1. `zcash/zcash-devtool`: walkthrough section on memos

**Gap:** `doc/walkthrough.md` (upstream `main` `0b3436bb`) covers `init`, `sync`, `balance` and the PCZT flow, but not `wallet send --memo`, and not how to read a received memo. The part that cost us time in Phase 2 (ADR 015): after `sync` alone, `list-tx` shows the received note with no `Memo:` line, because compact blocks don't carry memos. The memo appears only after `wallet enhance`.

**Change:** a new section "Sending and Reading Memos" between "Receiving Payments" and "PCZT Support": `send -i … --address … --value … --memo …`, then on the receiver `sync` → `list-tx` (no memo) → `enhance` → `list-tx` (memo), and a note that `--mode csv` prints the memo text while `--json` lists only txids and heights.

**Checked on real testnet:** every command and output block in the section was run against the image built from upstream `main` (`evidence/7-walkthrough-run.txt`, send txid `6db4cbf8…5358`, receiver a throwaway wallet).

**Prepared:** commit `8ccab61` on branch `walkthrough-memos` in a clone of upstream (`D:\tmp\zcash-devtool-upstream`); the same change as `docs/upstream/zcash-devtool-walkthrough-memos.patch`, PR text in `docs/upstream/zcash-devtool-pr.md`. Opening it needs a working GitHub login (`gh auth login`; the stored token is invalid) and the user's go-ahead, since it publishes under their account:

```bash
cd /d/tmp/zcash-devtool-upstream   # or: git clone https://github.com/zcash/zcash-devtool && git am <patch>
gh repo fork --remote --remote-name fork
git push fork walkthrough-memos
gh pr create --repo zcash/zcash-devtool --head sankalp771:walkthrough-memos \
  --title "walkthrough: send a memo, then read it with enhance and list-tx" --body-file "<repo>/docs/upstream/zcash-devtool-pr.md"
```
(Use only the **Body** part of `zcash-devtool-pr.md` as the body.) Then save the URL to `evidence/7-pr-url.txt`.

## 2. `bitrefill/agents`: the MCP `buy-products` reply envelope

**Friction (Phase 1, `evidence/1-invoice-error.txt`):** `buy-products` replies `{ "response": { "invoice_id", … }, "agent_instructions" }`, while every read tool replies with the bare object. Our agent read `invoice_id` at the top level, found none and stopped with `NO_INVOICE_ID` after the balance was charged; the top-up was delivered 19 s later. ADR 014 (never retry `buy-products`) is what prevented a double purchase.

**Not a duplicate:** open PR bitrefill/agents#14 ("Make the docs match what the connector and CLI actually do") fixes the shut-down `/mcp/<key>` URL, the 12-tool list and `invoice_status`, which were three of our `FEEDBACK.md` items, so we don't file those. It does not describe the `buy-products` reply shape, and the live `tools/list` entry for `buy-products` has no `outputSchema` (`docs/mcp-tools-schema.json`).

**Issue text (ready to post):** `docs/upstream/bitrefill-agents-issue.md`. Post with `gh issue create --repo bitrefill/agents --title "…" --body-file <body only>` after the same login and go-ahead, then save the URL to `evidence/7-issue-url.txt`.

The REST items in `FEEDBACK.md` (`/accounts/balance` shows only the BTC sub-account; `api.md` polls for `status: "complete"` while a delivered balance invoice reports `all_delivered`) are also not covered by #14. They are server/REST behaviour and stay in the private Bitrefill feedback rather than a second public issue.
