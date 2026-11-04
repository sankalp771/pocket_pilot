# Stadium Submission Copy

Fill every `<…>` only from a file in `evidence/`. Do not submit with placeholders. `npm run check:submission` lists what is still open (`evidence/8-submission-check.txt`); at Phase 8 end only the video URL is.

## Common fields
- **Project name:** PocketPilot — Shielded Intent-to-Commerce Agent
- **Tracks:** Both (Privacy + Agentic Commerce)
- **Themes:** Private payment rails; Privacy beyond the transaction
- **Pitch (one line):** A shielded Zcash memo is the private, pre-authorised command that makes a guarded local agent buy a real Indian mobile top-up through Bitrefill's hosted MCP — no phone number ever touches the chain or an LLM.
- **Repo:** https://github.com/sankalp771/zc_trial
- **Demo video (required for Both):** `<URL>` — recorded: `video/pocketpilot-demo-2026-11-04-13-56.mp4` (3 min 27 s, purchase on camera, `evidence/8-video-run.txt`; what each moment shows: `docs/VIDEO_GUIDE.md`, worth linking in the video description); upload it, then put the URL here and in `evidence/8-video-url.txt`
- **Technologies:** Zcash NU7 testnet (Ironwood), zcash-devtool, Bitrefill hosted MCP, Bitrefill Agent Skill, Bitrefill REST v2 (read-only fallback), Node.js, Noir Wallet v1.0.41 + @noir-wallet/sdk (composer, `evidence/6-noir-txid.txt`), @bitrefill/cli (only if `evidence/1-cli-verify.txt` exists), Claude (`claude-opus-5-5` via the Anthropic SDK) for optional plain-text memos: the model translates, the code decides (`evidence/9-nl.txt`: injected "ignore your limits" memo refused on-chain with `OVER_PER_PURCHASE`)

## Privacy track
- **Txid (64 hex, Ironwood output):** `699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f` (from `evidence/4-e2e.txt`; the memo that triggered the purchase below) — explorer https://testnet.zcashexplorer.app/transactions/699da94e77a47b53a2ef29a8f985926778fe64b9fd2568d79c8145da3d358d8f
- **Viewing key (optional):** the agent wallet UFVK from `evidence/8-viewing-key.txt` (view-only; shows every memo the agent received, including the rejected ones). **Wallet birth height:** `4578224`.
- **Privacy note:** paste `docs/PRIVACY_NOTE.md` (≤3000 chars).
- **30-day milestone (one sentence):** Move the agent to a view-only wallet that syncs over Tor, make the Noir Wallet composer the default sender, and publish the PP1 memo-intent spec, with our zcash-devtool memo docs merged upstream.
- **Supporting links:** https://github.com/sankalp771/zc_trial/blob/main/docs/ROADMAP.md, https://github.com/zcash/zcash-devtool/pull/271 (upstream docs PR, `evidence/7-pr-url.txt`), https://github.com/bitrefill/agents/issues/18 (issue, `evidence/7-issue-url.txt`), `docs/VALIDATION.md` (only once it has real rows)

## Agentic Commerce track
- **Real Bitrefill invoice id (status complete):** `ccdd51a2-1d65-46ed-811b-81cb478638f0` (from `evidence/4-e2e.txt`; Airtel India ₹10, paid from balance, order `delivered`, bought by the agent for the txid above; receipt `evidence/receipts/699da94e…8d8f.json`). The one in the video is `09712af1-d68d-4639-9fe9-3fa3f09049c5` for txid `5cccda0c…c7cd` (`evidence/8-video-run.txt`); either is real and complete.
- **What we reused vs built:** Reused Bitrefill's hosted MCP tools (`search-products`, `get-product-details`, `buy-products`, `get-invoice-by-id`, `get-balances`), the official Agent Skill installed in the repo (`evidence/6-skill-install.txt`; we follow its `safeguards.md`, ADR 020), and REST v2 as a read-only fallback that reads invoices back with the same key (`evidence/6-rest-fallback.txt`). The CLI is not claimed until `evidence/1-cli-verify.txt` exists. Built the Zcash intent watcher, the PP1 memo protocol with HMAC authorisation, the deterministic guardrail engine with persisted ledger, the private alias registry, and the receipt linkage.
- **Guardrails:** daily cap, per-purchase cap, purchases/day cap, cooldown, txid + nonce replay rejection, product/package allow-list, HMAC auth — all in code before any Bitrefill call. Three rejections proven on-chain (`evidence/4-rejections.txt`) plus a prompt-injection memo through Claude refused by the same code (`evidence/9-nl.txt`); a restart replays nothing. The coding agent in the repo is denied `buy-products` (`.claude/settings.json`).
- **Feedback:** paste `docs/FEEDBACK.md` (real observations only).

## Bonus
- Noir Wallet composer txid: `5cb820d6d457d2b3793cfe346eefa5a9c6849f169e9fff19b38e27ac48245f64` (from `evidence/6-noir-txid.txt`; Noir Wallet v1.0.41 testnet, PP1 memo decoded and allowed by the agent in dry run; screenshot `evidence/6-noir.png`) — explorer https://testnet.zcashexplorer.app/transactions/5cb820d6d457d2b3793cfe346eefa5a9c6849f169e9fff19b38e27ac48245f64
