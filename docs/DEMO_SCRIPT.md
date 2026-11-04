# Demo Script (video and stage)

Status: [PLANNED] script; the flow it shows is [VERIFIED] (Phase 4, `evidence/4-e2e.txt`). `npm run demo` arrives in Phase 5; until then terminal 1 is `npm start`. Do **not** rehearse with a real purchase: the balance is not refillable (`CLAUDE.md`), so the recording itself is the one Phase 8 purchase (3 of 5), and the stage demo the last.

Before a run that makes more than 3 purchases in an IST day (stage demo), set `MAX_PURCHASES_PER_DAY=5` and `DAILY_CAP_INR=60` (ADR 016); otherwise the guardrails refuse the 4th with `OVER_PURCHASES_PER_DAY`.

Rules: no phone numbers on screen (masked by code), no `.env` on screen, explorer tab open in advance, both terminals pre-sized, `doctor` already green.

| Beat | Screen | Say |
|---|---|---|
| 0:00–0:20 | Title + README top | PocketPilot: a shielded Zcash memo is the private command that makes a guarded agent buy a real top-up through Bitrefill's hosted MCP. Zcash is the command rail, Bitrefill is the fulfilment rail. |
| 0:20–0:40 | Terminal 1: `npm run demo` (`npm start` until Phase 5) | Watcher is syncing the agent wallet on public NU7 testnet. Caps: ₹50/day, 3 purchases/day, replay protection, HMAC auth. |
| 0:40–1:05 | Terminal 2: `npm run send-intent -- --alias family_1 --pv 10` | The user wallet sends 0.0001 TAZ with an encrypted memo: product, denomination, alias, nonce, auth tag. No phone number. Show the txid. |
| 1:05–1:35 | Terminal 1 | Watcher detects the tx, decodes the memo, guardrails pass, alias resolved locally. MCP calls: search → details → buy (balance) → poll. Invoice reaches `complete`. |
| 1:35–1:55 | Terminal 1 receipt + browser | Receipt links txid ↔ invoice id. Explorer shows a shielded transaction with an Ironwood action and nothing else. |
| 1:55–2:20 | Terminal 2: `--pv 500` | Over-cap memo sent on-chain; watcher rejects with `OVER_PER_PURCHASE` (₹500 > ₹50 max) and the real txid. Code, not prompts. |
| 2:20–2:40 | Browser (only if verified) | Noir Wallet composer sends the same memo from a browser extension. |
| 2:40–3:00 | Privacy note slide | What stays private, what Bitrefill sees, what's next: view-only wallet, mixnet transport. |
