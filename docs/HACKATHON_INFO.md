# Free Society Hackathon (Zcash + Bitrefill) — Rules, Rubrics, Mechanics

Sources: builder pack, Stadium platform release notes, Bitrefill docs. Items marked (BP) come from the builder pack only.

## Logistics
- Venue: True Tramm Trunk, BKC, Mumbai. Check-in with Luma QR. (BP) WiFi `Zcash4eva` / `gethacking`.
- Telegram general `t.me/joinWebzero/8828`; mentors `t.me/+QHbTGB6jFhllMDk6`; Discord `#zechub`.
- Zcash and Bitrefill mentors are on the floor during hacking hours; afterwards on Telegram.

## Submission gates (Stadium)
- Submissions open when hacking starts. Create the repo on hack day; judges inspect commit history.
- Entries saved by the evening batch cutoff go to the first judging batch. Later entries go to the morning batch.
- A finalized submission stays editable until the absolute close. Code pushed after close is not scored.
- Form fields: tracks (Privacy / Agentic / Both), themes, pitch, teammates (checked-in Luma email), repo, demo video, **txid (64 hex)**, **privacy note (4 questions, ≤3000 chars; required for Privacy/Both)**, **Bitrefill feedback (required for Agentic/Both; never public)**, 30-day milestone sentence + supporting links, technologies, anonymity checkbox.
- Demo video: optional for Privacy-only, **required for Agentic and Both**. (BP) 2–3 min; only the first 3 minutes are watched.
- Txid verification: server calls lightwalletd `testnet.zec.rocks` `GetTransaction` and checks the Sapling/Orchard/Ironwood parts. Badge = verified / not found or not shielded / could not check. Runs after submit, never blocks. Every txid links to `https://testnet.zcashexplorer.app/transactions/<txid>`.
- Ecosystem Prize: admin flags up to two Privacy podium projects; 30-day check-in recorded later.

## Prizes
- Privacy (Zcash, USDC): 1st $1,300; 2nd 2×$300; 3rd 2×$200; Ecosystem Prize $100 + 30-day partner pairing (up to 2 podium teams); Standout MVP NFT. (BP)
- Agentic Commerce (Bitrefill, gift cards): 1st $1,000; 2nd $800; 3rd $600; Best Developer Feedback $100.
- One project may enter and win both tracks.

## Privacy rubric (max 16)
Works, Private, Easy, Needed, Continuing: 0–3 each. Bonus 0/1.
- **Works = 0 disables any prize for the project.**
- Ties: Continuing, then Needed.
- Bonus (BP): reusable ecosystem contribution, or integration with Nym or Noir Wallet.
- Private is scored from the privacy note.

## Agentic Commerce rubric (each 0–5)
1. Use of Bitrefill stack (MCP, CLI, Agent Skills, REST v2, x402).
2. Followed requirements: real invoice id, README runnable in <15 min, guardrails, FEEDBACK.md.
3. Innovation (BP: ties go to innovation).

## Zcash technical facts
- NU7 active on testnet since height 4,465,026; 25 s blocks. Ironwood pool is live; no new value may enter Orchard; unified addresses (`utest1…`) route automatically.
- Lightwalletd: `https://testnet.zec.rocks:443`. Testnet coins are TAZ.
- Avoid old lightwalletd URLs and deprecated crates (BP).
- Faucets: Valar `https://faucet.testnet.valargroup.dev` (0.125 TAZ/IP/day), `npx zcash-faucet <address>`, Jino `https://zcashfaucet.jinolabs.xyz` (uptime varies), venue mentors.
- Local regtest (`ths`, Thus Spoke Zakura) is for offline iteration only; its txids are not evidence.

## Bitrefill technical facts
- Hosted MCP: `https://api.bitrefill.com/mcp` with `Authorization: Bearer <API_KEY>`. The builder pack's key-in-URL form `/mcp/<API_KEY>` is **shut down** (verified Phase 0). 12 tools incl. `get-balances`; full list in `docs/mcp-tools-schema.json`.
- `buy-products` takes `cart_items[]{ product_id, package_value, refill_input }` + `payment_method`. `package_id` is **deprecated** in the live schema. `package_value` is the bare string (`"10"`, `"1GB, 7 Days"`); copy it exactly (Jio strings contain en dashes). `refill_input` carries the phone number for top-ups (schema example has no `+`).
- `search-products` requires `intent` (verified in live schema).
- Invoice statuses: `unpaid`, `payment_detected`, `payment_confirmed`, `pending`, `complete`. Only `complete` means delivered. Errors: `blocked`, `denied`, `payment_error`. Live (Phase 1 and 6): the MCP's `get-invoice-by-id` reports them as `invoice_status`; REST v2 reports a delivered balance invoice as `payment.status: complete` with `status: all_delivered`.
- (BP) Limits: 5 phone top-ups and 15 gift cards per account per day. Cheapest Indian demo: Airtel talktime from ₹10; Jio data from ₹12.
- Codes are cash: never show or log redemption data. Top-ups have no code.
