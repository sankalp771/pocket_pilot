# PocketPilot — Shielded Intent-to-Commerce Agent

> Free Society Hackathon (Zcash + Bitrefill), Mumbai. Tracks: Privacy (Zcash) + Agentic Commerce (Bitrefill).

**Status:** Phase 0 is [VERIFIED]. Phase 1 (Bitrefill rail) is [BUILT] on `phase-1`, but its live purchase hasn't run because the Bitrefill account is unfunded. Phase 2 (Zcash rail) is [VERIFIED] on `phase-2`, which is built on top of `phase-1`. Phase 3 (offline policy engine: guardrails + ledger) is [VERIFIED] on `phase-3`, built on `phase-2`. Phases 4–8 are [PLANNED]. A signed PP1 memo has round-tripped on the public testnet (`npm run send-intent`, `LIVE=1 npm run test:live:memo`). No Bitrefill invoice id exists yet, and the agent loop that links the two is not built. See [docs/PLAN.md](docs/PLAN.md) for the build plan and [docs/EVIDENCE.md](docs/EVIDENCE.md) for what has actually been verified.

## What it does

1. The user sends a tiny shielded TAZ payment on the **public Zcash NU7 testnet** to the agent's unified address. The encrypted memo carries a purchase instruction: product, denomination, a private recipient alias, a nonce and an auth tag.
2. The local agent detects the transaction, decodes the memo, and runs **deterministic guardrails** in code: daily cap, per-purchase cap, purchases/day, cooldown, replay rejection, auth check.
3. The alias (`family_1`) is resolved to a phone number **locally**. The phone number is never on-chain and never sent to an LLM.
4. The agent buys ₹10 Airtel talktime through **Bitrefill's official hosted MCP** (`search-products` → `get-product-details` → `buy-products` → `get-invoice-by-id` until `complete`), paid from a pre-funded Bitrefill balance.
5. A private receipt links the public txid to the real invoice id.

Zcash is the private, pre-authorised **command rail**. Bitrefill is the **fulfilment rail**. We do not claim Zcash settles the invoice.

## Evidence (filled only from real runs)

| Item | Value |
|---|---|
| Public testnet txid (Ironwood) | `ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb`: PP1 memo round-trip only, no purchase yet ([evidence/2-txid.txt](evidence/2-txid.txt)) |
| Explorer link | https://testnet.zcashexplorer.app/transactions/ed33c8ad78d597432f68e7d05d0b2e5ebebb505d2c12842f07a5fd2368fe17bb |
| Bitrefill invoice id (`complete`) | _not yet_ |
| Demo video | _not yet_ |

## Quickstart [PLANNED]

Target: a judge with a Bitrefill API key reaches a detected memo in under 15 minutes.

```bash
git clone <repo> && cd <repo>
cp .env.example .env            # fill BITREFILL_API_KEY, INTENT_SECRET, DEMO_PHONE_E164
npm run setup                   # installs deps, builds zcash-devtool image, inits wallets, prints agent UA + faucet links
npm run doctor                  # PASS/FAIL table for every dependency
npm run demo                    # terminal 1: watcher
npm run send-intent -- --alias family_1 --pv 10   # terminal 2: user sends the shielded intent
```

Offline exploration requires `MOCK=1` and is clearly labelled `[MOCK — NOT EVIDENCE]`.

## Tests

```bash
npm test                        # [BUILT] offline unit tests (lint-no-fake [PLANNED])
npm run bitrefill:dry-run       # [BUILT] live search + details + balance check; buys nothing
LIVE=1 npm run test:live:bitrefill   # [BUILT] real ₹10 purchase via hosted MCP (consumes 1 of 5 daily top-ups)
LIVE=1 npm run test:live:memo   # [VERIFIED] real testnet send + detect (no purchase)
LIVE=1 npm run test:e2e:rejections   # [BUILT] 3 on-chain rejections + replay-safe restart; testnet TAZ only, no purchase
LIVE=1 npm run test:e2e         # [BUILT] the above + real memo → real purchase (needs a funded balance; refuses to send otherwise)
npm start                       # [BUILT] connected agent: watches the agent wallet and fulfils allowed memos (--once for one pass)
```

## Guardrails (code, not prompts) [VERIFIED offline, `evidence/3-unit-tests.txt`]

Daily INR cap (default ₹50), per-purchase max (₹50), purchases/day max (3), cooldown (30 s), txid + nonce replay rejection, product/package allow-list (Airtel only), HMAC auth tag on every memo. `src/policy/guardrails.js` is a pure function with a stable code per rejection, and the agent loop in `src/agent/` calls it before any Bitrefill call. Ledger persisted to `state/ledger.json` with atomic writes; it survives restarts and refuses to start empty if the file is corrupt. On its first run the agent records a start height, so old memos in its wallet never trigger a purchase (ADR 017). Order and rules: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) §4.

## Docs

- [docs/PLAN.md](docs/PLAN.md) — build plan / PRD, verified facts, phases, rubric map
- [docs/EVIDENCE.md](docs/EVIDENCE.md) — evidence ledger
- [docs/HACKATHON_INFO.md](docs/HACKATHON_INFO.md) — rules, rubrics, Stadium mechanics
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — flow, memo protocol, failure modes
- [docs/TECH_STACK.md](docs/TECH_STACK.md)
- [docs/PRIVACY_NOTE.md](docs/PRIVACY_NOTE.md) — 4-question privacy & trust note
- [docs/FEEDBACK.md](docs/FEEDBACK.md) — Bitrefill developer feedback (real observations only)
- [docs/SUBMISSION.md](docs/SUBMISSION.md) — Stadium form copy
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/VALIDATION.md](docs/VALIDATION.md)
- [LOGS/DECISIONS.md](LOGS/DECISIONS.md), [LOGS/DEV_LOG.md](LOGS/DEV_LOG.md)

## License

MIT.
