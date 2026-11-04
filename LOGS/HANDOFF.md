# Handoff: start here in a new chat

Read in this order: this file → `CLAUDE.md` (session rules, including the no-refill spend rule) → `docs/BITREFILL_CREDITS.md` (credits per phase) → `LOGS/DEV_LOG.md` (done, with evidence) → `docs/PLAN.md` §2 (verified facts) and §6 (phases and gates) → `LOGS/DECISIONS.md` (ADRs 001–020). Then `git log --oneline -10`.

**Work on `main`** (ADR 019): commit small, push `main` yourself, never force-push. Phases 1–5 branches are merged and kept on `origin` as history.

## Where things stand

| Phase | Status | Gate / what's open |
|---|---|---|
| 0–5 | [VERIFIED] | Passed. Works: memo txid `699da94e…8d8f` → invoice `ccdd51a2…38f0` `complete` (`evidence/4-e2e.txt`). Easy: fresh clone → first memo in 10 min 9 s (`evidence/5-fresh-clone-timing.txt`). User items still open: `evidence/2-explorer.png`, `4-explorer.png`, `4-bitrefill-order.png`, `1-cli-verify.txt` |
| 6 Bitrefill breadth + Noir | [BUILT] | Skill, REST fallback, composer done. **Open: the real Noir send** (user, browser) → `evidence/6-noir-txid.txt` + `6-noir.png`; bonus not claimed until then |
| 7 Continuing + Needed | [BUILT] | Walkthrough PR for `zcash/zcash-devtool` written and run on testnet (`evidence/7-walkthrough-run.txt`); issue for `bitrefill/agents` drafted; 30-day milestone in `docs/ROADMAP.md`. **Open: publishing (user login + go-ahead) and validation conversations (user)** |
| 8 Docs, privacy note, video, submission | [PLANNED] | Video = purchase 3 of 5 |
| 9 Optional NL memo | [PLANNED] | Only after Phase 8 is submitted |

**Real purchases used: 2 of 5** (Phase 1 `c9e16be2…`, Phase 4 `ccdd51a2…`). Balance ≈ USD 24.78, **not refillable**. Remaining: Phase 8 video (1), reserve (1), stage demo (1).

User wallet: ≈ 0.0986 TAZ after 7 sends (each 10,000 + 10,000 fee zats).

## Next actions

1. **Finish Phase 7 (user):**
   - `gh auth login` (the stored token is invalid), then say go: the agent opens the zcash-devtool PR from `D:\tmp\zcash-devtool-upstream` branch `walkthrough-memos` (commit `8ccab61`) and files the bitrefill/agents issue, then writes `evidence/7-pr-url.txt` / `7-issue-url.txt` and flips the rows. Commands and texts: `docs/UPSTREAM.md`, `docs/upstream/`. If `D:\tmp` is cleaned, re-create the branch with `git am docs/upstream/zcash-devtool-walkthrough-memos.patch` on a fresh clone.
   - 3+ conversations (Zcash mentor, Bitrefill mentor, an attendee who tops up family phones) → rows in `docs/VALIDATION.md` (questions are there). Only real words.
2. **Phase 6 Noir send** (user, browser, no purchase): steps in `docs/BITREFILL_CREDITS.md` Phase 6. Run the agent with `DRY_RUN=1`.
3. **Phase 8**, only when the user asks.
4. Stadium submission txid: `699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f`.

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
- **zcash-devtool**: needs `docker run -t` (use `scripts/zdt.sh`; Git Bash needs `MSYS_NO_PATHCONV=1`). Memos need `sync` → `enhance` → `list-tx` (ADR 015). `wallet init` needs its directory to exist and a newline on stdin.
- **Never send test memos to the agent wallet**: the next agent run would decide them (a stray rejection on video). Phase 7 used the throwaway `wallets/walkthrough`.
- **Fresh TAZ / change needs ~4 min of confirmations**; sends 4 min apart always worked.
- **Explorer returns 403 to scripts**; screenshots come from a browser.
- **PowerShell 5.1 garbles UTF-8 evidence**; capture through Git Bash.
- **Daily caps**: purchases 4–5 need `MAX_PURCHASES_PER_DAY=5` and `DAILY_CAP_INR=60`.
- **Don't run `doctor` while the agent runs** (same wallet DB).
- **Noir composer** must be opened on `http://localhost`.
- **`git push` returned HTTP 500 twice** in Phase 6; it went through on the next push. Retry later, never force.

## Local state (not in git)

- `.env`: Bitrefill key, `DEMO_PHONE_E164` (ends in 77), `AGENT_UA`, `INTENT_SECRET`.
- `wallets/user`, `wallets/agent`; `wallets/walkthrough` (Phase 7 throwaway, holds 10,000 zats, safe to delete).
- `state/ledger.json`: `watchFromHeight` 4581317, 4 decisions, 1 complete purchase. **Keep it.**
- `D:\tmp\zcash-devtool-upstream` (Phase 7 PR branch), `D:\tmp\pp-judge` (Phase 5 fresh clone, safe to delete).

## Open decisions for the user

- Commit `9f621ac` (planning scaffold, dated 2026-11-03 15:31 IST, before the Nov 4 11:00 IST start): ask an organizer, or rebuild history in a fresh repo. The agent won't alter commit timestamps.
- Go-ahead to publish the Phase 7 PR and issue under your GitHub account.
