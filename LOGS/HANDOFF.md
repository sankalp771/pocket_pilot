# Handoff: start here in a new chat

Read in this order: this file → `CLAUDE.md` (session rules, including the no-refill spend rule) → `docs/BITREFILL_CREDITS.md` (credits per phase) → `LOGS/DEV_LOG.md` (done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–021). Then `git log --oneline -10`.

**Work on `main`** (ADR 019): commit small, push `main` yourself, never force-push. Phases 1–5 branches are merged and kept on `origin` as history.

## Where things stand

| Phase | Status | Gate / what's open |
|---|---|---|
| 0–5 | [VERIFIED] | Works: memo txid `699da94e…8d8f` → invoice `ccdd51a2…38f0` `complete` (`evidence/4-e2e.txt`). Easy: fresh clone → first memo in 10 min 9 s (`evidence/5-fresh-clone-timing.txt`). User items still open: `evidence/2-explorer.png`, `4-explorer.png`, `4-bitrefill-order.png`, `1-cli-verify.txt` |
| 6 Bitrefill breadth + Noir | [VERIFIED] | Skill in-repo, read-only REST fallback, **Bonus claimed**: Noir Wallet v1.0.41 sent PP1 memo txid `5cb820d6…245f64` through the composer; agent in `DRY_RUN=1` decoded it, `ALLOWED`, nothing bought (`evidence/6-noir-txid.txt`, `6-noir.png`). v1.0.40 could not send (no NU7; `6-noir-blocked.txt`, ADR 021) |
| 7 Continuing + Needed | [BUILT] | Published and open: PR https://github.com/zcash/zcash-devtool/pull/271, issue https://github.com/bitrefill/agents/issues/18 (`evidence/7-pr-url.txt`, `7-issue-url.txt`); 30-day milestone `docs/ROADMAP.md`. **Open: validation conversations (user)** |
| 8 Docs, privacy note, video, submission | [PLANNED] | Video = purchase 3 of 5 |
| 9 Optional NL memo | [PLANNED] | Only after Phase 8 is submitted |

**Real purchases used: 2 of 5** (Phase 1 `c9e16be2…`, Phase 4 `ccdd51a2…`). Balance ≈ USD 24.78, **not refillable**. Remaining: Phase 8 video (1), reserve (1), stage demo (1).

Wallets: user ≈ 0.0943 TAZ (9 sends so far). The user's Noir wallet (v1.0.41, seed held by the user) has ≈ 0.0039 TAZ left and can send more intents. Agent wallet holds 7 memos, all in the ledger.

## Next actions

1. **Phase 8**, only when the user asks: `docs/PLAN.md` §6 Phase 8 (doc corrections, `EVIDENCE.md` final pass, `FEEDBACK.md` wording, `PRIVACY_NOTE.md` ≤ 3000 chars, 2–3 min video per `docs/DEMO_SCRIPT.md` = purchase 3 of 5, Stadium draft). `docs/SUBMISSION.md` already has every field except the video URL and the validation rows.
2. **Phase 7 leftover (user):** 3+ conversations → rows in `docs/VALIDATION.md` (questions are there). Only real words. Watch PR #271 / issue #18 for review (`gh pr view 271 --repo zcash/zcash-devtool --comments`); changes go on `sankalp771/zcash-devtool` branch `walkthrough-memos` (`docs/UPSTREAM.md`).
3. **Optional, needs the user's go-ahead:** post `docs/upstream/noir-issue-23-comment.md` (v1.0.40 fails, v1.0.41 works, with our txid) on NoirWallet/noir-wallet-sdk#23. Small extra for Continuing.
4. Stadium submission txid: `699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f`. Bonus txid: `5cb820d6d457d2b3793cfe346eefa5a9c6849f169e9fff19b38e27ac48245f64`.

## Working rules (from the user)

- Work on `main`; push after committing; no force-push.
- Keep `docs/BITREFILL_CREDITS.md` current per phase (credits needed + funded steps).
- Stop at each phase boundary; update logs and this file; wait for the user.
- Evidence or it didn't happen: a DEV_LOG line needs an `evidence/` file; `docs/EVIDENCE.md` is the ledger.
- Never print or commit the API key, `INTENT_SECRET`, the full phone number (last 2 digits only), redemption codes, or the `#…` fragments of Bitrefill links. Scan the staged diff before every commit.
- Outward-facing actions (PRs, issues, posts) need the user's go-ahead each time.
- Docs keep current context only; history lives in git and DEV_LOG.

## Gotchas still relevant

- **Bitrefill MCP**: `https://api.bitrefill.com/mcp` + `Authorization: Bearer <key>`; `package_value`; `refill_input` without `+`. `buy-products` replies `{ response: {…}, agent_instructions }`; invoices report `invoice_status`. **Never retry `buy-products`** (ADR 014); after an error read back with `node tests/live/test1_bitrefill.mjs --verify-invoice <id>`.
- **`DRY_RUN`**: the dev `.env` has none, so `npm start` / `npm run demo` here are LIVE. Prefix `DRY_RUN=1` for anything that must not buy. A Noir memo + LIVE agent = real purchase.
- **Background `npm run demo` / `npm run web` survive TaskStop** (the npm wrapper dies, the `node` child doesn't). Before starting either, kill leftovers: PowerShell `Get-CimInstance Win32_Process -Filter "name='node.exe'" | ? { $_.CommandLine -match 'agent\.js|web\.mjs' }` → `Stop-Process`. Two agents on one wallet DB, or `EADDRINUSE` on 5173, are the symptoms.
- **Noir Wallet needs v1.0.41+** (NU7). Releases live on `NoirWallet/noir-wallet`, not the sdk repo. Verified copy on this box: `C:\Users\PC\noir-wallet-v1.0.41-testnet` (Load unpacked). The composer's `@noir-wallet/sdk@0.1.9` is compatible (only `getTransactionHistory` was removed upstream). Open the composer on `http://localhost`.
- **zcash-devtool**: needs `docker run -t` (use `scripts/zdt.sh`; Git Bash needs `MSYS_NO_PATHCONV=1`). Memos need `sync` → `enhance` → `list-tx` (ADR 015). `wallet init` needs its directory to exist and a newline on stdin.
- **Never send test memos to the agent wallet**: the next agent run would decide them (a stray rejection on video). Phase 7 used the throwaway `wallets/walkthrough`.
- **Don't run `doctor` or `zdt.sh wallet -w /wallets/agent …` while the agent runs** (same wallet DB).
- **Fresh TAZ / change needs ~4 min of confirmations**; sends 4 min apart always worked.
- **Explorer returns 403 to scripts**; screenshots come from a browser.
- **PowerShell 5.1 garbles UTF-8 evidence**; capture through Git Bash. Multi-line `node -e` / heredocs with backticks and apostrophes broke the Bash tool once; put scripts in a file (`D:\tmp\pp7\*.mjs`) and run them.
- **Daily caps**: purchases 4–5 need `MAX_PURCHASES_PER_DAY=5` and `DAILY_CAP_INR=60`.
- **`git push` returned HTTP 500 twice** in Phase 6; it went through on the next push. Retry later, never force.

## Local state (not in git)

- `.env`: Bitrefill key, `DEMO_PHONE_E164` (ends in 77), `AGENT_UA`, `INTENT_SECRET`.
- `wallets/user`, `wallets/agent`; `wallets/walkthrough` (Phase 7 throwaway, holds 10,000 zats, safe to delete).
- `state/ledger.json`: `watchFromHeight` 4581317, 5 decisions (incl. the Noir txid, dry-run), 1 complete purchase. **Keep it.**
- `C:\Users\PC\noir-wallet-v1.0.41-testnet` (the loaded extension; don't delete while it's in Chrome). `D:\tmp\noir-1041` (its zip), `D:\tmp\noir-wallet` (upstream clone), `D:\tmp\zcash-devtool-upstream` (Phase 7 PR branch; remote `fork` = `sankalp771/zcash-devtool`), `D:\tmp\pp-judge` (Phase 5 fresh clone): all safe to delete except the extension folder.

## Open decisions for the user

- Commit `9f621ac` (planning scaffold, dated 2026-11-03 15:31 IST, before the Nov 4 11:00 IST start): ask an organizer, or rebuild history in a fresh repo. The agent won't alter commit timestamps.
- Whether to post the Noir issue comment (Next actions 3).
