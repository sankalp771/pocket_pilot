# 30-day milestone

**One sentence (Stadium):** Move the agent to a view-only wallet that syncs over Tor, make the Noir Wallet composer the default sender, and publish the PP1 memo-intent spec, with our zcash-devtool memo docs merged upstream.

Each item is done only when its evidence file exists (same rule as `docs/EVIDENCE.md`).

| # | Deliverable | Why | Done when |
|---|---|---|---|
| 1 | **View-only agent.** Create the agent wallet with `wallet init-fvk` from a UFVK, so the machine that runs the agent holds no spending key. | The agent only receives memos and never spends TAZ; a viewing key is enough to decrypt memos (`enhance` + `list-tx`). A compromised agent box then can't move funds. | `evidence/m30-ufvk-agent.txt`: a PP1 memo decoded by an `init-fvk` agent wallet. |
| 2 | **Sync over Tor.** Run the watcher's `sync` and `enhance` with zcash-devtool's built-in `--connection tor`. | Without it, the lightwalletd server sees the agent's IP address next to every poll and every full transaction it fetches (`enhance` asks for exactly the transactions carrying memos to it). Tor removes the IP; the open upstream PR "wallet enhance: fetch transactions over PIR with `--blindfetch`" would also hide which transactions. | `evidence/m30-tor.txt`: memo detection time over Tor vs direct (Phase 2 direct: 33.6 s). |
| 3 | **Noir Wallet as the default sender.** The composer (`npm run web`, Phase 6) becomes the documented way to send an intent; `send-intent` stays for scripts. | A family member shouldn't need Docker or a CLI to send a top-up instruction. | Needs Noir NU7 support first (NoirWallet/noir-wallet-sdk#23; `evidence/6-noir-blocked.txt`). Then a Noir send verified (`evidence/6-noir-txid.txt`) and the README Quickstart uses the composer. |
| 4 | **PP1 spec published** as a standalone document: fields, HMAC tag, replay rules, rejection codes. | Lets other wallets and agents produce and check the same memos. | `docs/PP1.md` in the repo, linked from the README. |
| 5 | **Upstream work landed or answered.** zcash-devtool walkthrough memo section; bitrefill/agents `buy-products` reply-shape issue. | Continuing beyond the hackathon. | PR merged or reviewed; issue answered (`docs/UPSTREAM.md`). |

Not in the 30 days: mainnet, and more products than Airtel India prepaid.
