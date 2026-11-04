# PocketPilot — Shielded Intent-to-Commerce Agent

> Free Society Hackathon (Zcash + Bitrefill), Mumbai. Tracks: Privacy (Zcash) + Agentic Commerce (Bitrefill).

**Status:** Phase 0 is [VERIFIED]. Phase 1 (Bitrefill rail) is [VERIFIED] and merged: one real ₹10 Airtel top-up was bought through the hosted MCP from the account balance and delivered (invoice `c9e16be2-a031-46d6-80da-016427581a28`, [evidence/1-invoice.txt](evidence/1-invoice.txt)). Phase 2 (Zcash rail) is [VERIFIED] and merged: a signed PP1 memo has round-tripped on the public testnet (`npm run send-intent`, `LIVE=1 npm run test:live:memo`). Phase 3 (offline policy engine: guardrails + ledger) is [VERIFIED] and merged. Phase 4 (connected agent) is [VERIFIED] on `phase-4`: a PP1 memo on the public testnet (txid `699da94e…8d8f`) was detected by the agent, passed the guardrails, and bought a real ₹10 top-up (invoice `ccdd51a2…38f0`, `complete`), linked in [evidence/receipts/699da94e…8d8f.json](evidence/receipts/699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f.json); three rejection memos were refused on-chain and a restart replayed nothing ([evidence/4-rejections.txt](evidence/4-rejections.txt)). Phases 5–8 are [PLANNED]. See [docs/PLAN.md](docs/PLAN.md) for the build plan and [docs/EVIDENCE.md](docs/EVIDENCE.md) for what has actually been verified.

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
| Public testnet txid (Ironwood) | `699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f`: the PP1 memo that triggered the purchase below ([evidence/4-e2e.txt](evidence/4-e2e.txt)) |
| Explorer link | https://testnet.zcashexplorer.app/transactions/699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f |
| Bitrefill invoice id (`complete`) | `ccdd51a2-1d65-46ed-811b-81cb478638f0`: Airtel India ₹10 (₹10.65), paid from balance, order `delivered`, bought by the agent for the txid above ([evidence/receipts/699da94e…8d8f.json](evidence/receipts/699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f.json)) |
| Rejections on-chain | `2216…4c05` over-cap, `24ab…d3a5` unknown alias, `c93d…81df` bad auth ([evidence/4-rejections.txt](evidence/4-rejections.txt)) |
| Earlier rail checks | memo round-trip `ed33c8ad…17bb` ([evidence/2-txid.txt](evidence/2-txid.txt)); direct purchase `c9e16be2…1a28` ([evidence/1-invoice.txt](evidence/1-invoice.txt)) |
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
LIVE=1 npm run test:live:bitrefill   # [VERIFIED] real ₹10 purchase via hosted MCP (consumes 1 of 5 daily top-ups; refuses to re-run once evidence/1-invoice.txt exists)
node tests/live/test1_bitrefill.mjs --verify-invoice <id>   # [BUILT] read-only read-back of an existing invoice
LIVE=1 npm run test:live:memo   # [VERIFIED] real testnet send + detect (no purchase)
LIVE=1 npm run test:e2e:rejections   # [VERIFIED] 3 on-chain rejections + replay-safe restart; testnet TAZ only, no purchase
LIVE=1 npm run test:e2e:paired  # [VERIFIED] real memo → agent buys a real top-up → receipt; refuses to re-run once evidence/4-e2e.txt exists
LIVE=1 npm run test:e2e         # [BUILT] both of the above in one run (4 sends, 1 purchase); not needed again
npm start                       # [VERIFIED] connected agent: watches the agent wallet and fulfils allowed memos (--once for one pass)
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
