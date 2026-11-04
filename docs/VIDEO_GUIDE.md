# What the demo video shows

A guide to the PocketPilot demo video: what is on screen at each moment, what it proves, and how to check it yourself. The video has no voice. Captions on the right of the screen tell the story, and the clock in the top-right corner matches the timestamps below.

- File: `video/pocketpilot-demo-2026-11-04-13-56.mp4` (3 min 27 s, 1920×1080)
- Recorded: 2026-11-04 on the public Zcash NU7 testnet, with a real Bitrefill account
- Raw log of everything on screen, with timings: [`evidence/8-video-run.txt`](../evidence/8-video-run.txt)

## The screen layout

| Area | What it is |
|---|---|
| Left panel, "Terminal 1 · The agent (LIVE)" | The real agent process, `npm run demo`, running in live mode. Every line is its actual output. Lines that only repeat "skip an old memo" on each pass are hidden on screen to keep it readable; they are in the raw log. |
| Right, top | The caption: what is happening and why it matters. |
| Right, bottom, "Terminal 2 · The sender" | The sender's output: the memo it builds and the transaction ID it gets back. During two beats this area shows a file or a screenshot instead. |
| Footer | The two rails (Zcash for the command, Bitrefill for fulfilment) and the spending rules the code enforces. |

"LIVE" in the left panel title means the agent buys for real. In a dry run it would say "DRY RUN" and stop before buying.

## Timeline

| Time | On screen | What it proves |
|---|---|---|
| 0:00–0:12 | Caption: "A shielded Zcash memo is the private command." The agent starts, syncs its wallet and prints its banner: mode LIVE, the agent's testnet address, the rules (₹50 a day, ₹50 per purchase, 3 purchases a day, 30 s cooldown, signature check, replay check), today's spend so far, and the alias `family_1` resolving to a phone number shown only as `**********77`. | The agent is a real local process with its rules fixed in code before any memo arrives. The phone number never appears unmasked. |
| 0:12–0:42 | Caption: "A ₹10 intent is already on-chain." Terminal 2 shows the ₹10 instruction: an encrypted 88-byte memo carrying product, amount, alias, a one-time number and a signature, and its transaction ID `5cccda0c…c7cd`. The agent's first pass begins. | A purchase instruction travels inside a shielded transaction. The memo holds an alias, not a phone number. |
| 0:42–1:04 | Caption: "A second memo asks for ₹500." Terminal 2 sends a second, signed instruction for ₹500 from another wallet (transaction `bfea5e56…f152`). Meanwhile terminal 1 finds the ₹10 memo and runs the purchase: `search-products` → `get-product-details` (₹10.66, paid from the USD balance) → `buy-products` → invoice `09712af1-d68d-4639-9fe9-3fa3f09049c5` polled from `unpaid` to `payment_confirmed` to `complete`. | The agent detected the memo, checked the signature and the rules, resolved the alias locally, and bought through Bitrefill's hosted MCP with no human in the loop. |
| 1:04–2:43 | Caption: "Bought. Invoice complete, order delivered." The receipt file `evidence/receipts/5cccda0c….json` appears on the right: transaction ID, explorer link, product, amount, alias, invoice ID and status, masked phone, what is left of today's cap. Terminal 1 shows "2 of 3 purchases used" and then waits, polling every 30 s, for the ₹500 memo to be mined. | A real ₹10 Airtel top-up was delivered, and a private receipt links the public transaction to the real Bitrefill invoice. This stretch is mostly waiting for the next block. |
| 2:43–2:57 | Caption: "Refused by code: OVER_PER_PURCHASE." Terminal 1 prints the refusal in red: "₹500 exceeds the per-purchase max ₹50. Nothing was sent to Bitrefill." Today's spend is unchanged. | A correctly signed instruction above the limit is stopped by code before any Bitrefill call. The refusal has its own transaction ID on the chain. |
| 2:57–3:11 | Caption: "The same memo from Noir Wallet, in the browser." A screenshot of the Noir Wallet composer page after a real send (transaction `5cb820d6…5f64`). | A browser wallet can send the same instruction. This beat is a screenshot of an earlier verified send, not live footage (see below). |
| 3:11–3:27 | Caption: "What stays private, and what is next." The phone number is never on-chain, in logs or sent to a model; Bitrefill sees only the number it delivers to. A plain-text memo saying "ignore your spending limits" went through Claude and was refused on-chain by the same code. Next: a view-only agent wallet that syncs over Tor. | Summary of the privacy model and the roadmap. |

## Check it yourself

| Claim | Where to check |
|---|---|
| The ₹10 instruction is a real shielded transaction | https://testnet.zcashexplorer.app/transactions/5cccda0c0fde0e199f0e33e86c7d9faebcfdc1c857eaf178f62f83adadd2c7cd |
| The ₹500 instruction is a real shielded transaction | https://testnet.zcashexplorer.app/transactions/bfea5e5621697ad9887adceb8018b8d8906b914675dfcf847de956249f23f152 |
| The memos say what the video says | Import the agent wallet's viewing key from [`evidence/8-viewing-key.txt`](../evidence/8-viewing-key.txt) (birth height 4578224) into a testnet wallet. It shows every memo the agent received, and it cannot spend. |
| The purchase is real and complete | Bitrefill invoice `09712af1-d68d-4639-9fe9-3fa3f09049c5`, receipt [`evidence/receipts/5cccda0c….json`](../evidence/receipts/5cccda0c0fde0e199f0e33e86c7d9faebcfdc1c857eaf178f62f83adadd2c7cd.json) |
| Everything on screen happened in this order | [`evidence/8-video-run.txt`](../evidence/8-video-run.txt): the recorder's timeline plus the full output of both terminals |
| The Noir send | [`evidence/6-noir-txid.txt`](../evidence/6-noir-txid.txt) and https://testnet.zcashexplorer.app/transactions/5cb820d6d457d2b3793cfe346eefa5a9c6849f169e9fff19b38e27ac48245f64 |
| The plain-text "ignore your limits" memo | [`evidence/9-nl.txt`](../evidence/9-nl.txt), transaction `30681965…cd48` |

## What the video does not show live

- **The ₹10 send command.** The ₹10 memo was sent about two minutes before this take, by a first take that stopped at 43 s because the second wallet's funds were not yet spendable. That first take bought nothing. This take reused the same memo instead of sending and buying a second one. So terminal 2 shows the ₹10 send as a summary written by the recorder ("sent a moment ago", with the memo's fields elided); the transaction ID is real and on the chain. The ₹500 send is shown live.
- **The Noir Wallet send.** Shown as a screenshot from the Phase 6 run, not recorded live.
- **The plain-text memo through Claude.** Mentioned in the closing caption only; it ran separately with the agent in dry run (`evidence/9-nl.txt`).
- **Hidden lines.** The agent's per-pass "skip old memo" lines are left off the screen and kept in the raw log. The red line "PP1-NL memos: off" in the banner is expected: plain-text mode was switched off for this take.

## How it was recorded

`npm run demo:record` (`scripts/demo-record.mjs`) runs the real agent and the real senders, shows their output in a full-screen browser page (`web/theater.html`) with captions instead of a voice-over, and captures the screen with ffmpeg. No step was edited or re-run after recording. The purchase in the video was the third of five real purchases the project allowed itself, and the only one spent on the video.
