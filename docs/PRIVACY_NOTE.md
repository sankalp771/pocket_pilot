# Privacy & Trust Note

Status: final wording (Phase 8); every claim below maps to a `docs/EVIDENCE.md` row. Paste from "**1." on into Stadium; `npm run check:submission` confirms that part is ≤ 3000 characters (`evidence/8-submission-check.txt`).

**1. What stays private?**
The instruction itself. The purchase intent (product, denomination, recipient alias, nonce, auth tag) travels only inside the encrypted memo of a shielded Ironwood transaction on the Zcash NU7 testnet. On-chain observers see a shielded transaction and nothing else: no sender, no recipient, no amount, no memo. The recipient's phone number is never on-chain; the memo carries an alias (family_1) that only the agent's local registry can resolve. Spending policy (caps, cooldown, replay and auth checks) runs locally in code; no LLM is in the decision path. The optional plain-text memo mode (off by default) sends only the signed memo text to Claude, never the phone number, the ledger or the caps, and the code still decides.

**2. What does the app reveal, and to whom?**
Bitrefill sees the product, denomination, the destination phone number (required to deliver the top-up), the time of purchase and the agent's IP address. The mobile operator sees the top-up on that number. The lightwalletd server (testnet.zec.rocks) sees the agent's IP and sync timing, and the sender's IP when broadcasting. The public explorer shows that a shielded transaction exists and its block height; anyone who can observe both the chain and the Bitrefill order could correlate them in time. With plain-text memos switched on, Anthropic sees the memo text (an alias and an amount). The agent host's local files hold the alias registry, the ledger (txids, nonces, amounts, invoice ids) and the API keys.

**3. What do users have to trust?**
Their own machine, which runs the agent and holds the API key, the alias registry and the wallet files. If they send from the Noir Wallet composer: the Noir extension, which holds their keys and builds the transaction, and the local page, where they paste the intent secret (cleared after use, never stored or sent). Bitrefill, to deliver what was paid for and to handle the phone number responsibly. The Zcash protocol and the zcash-devtool wallet implementation. Us, that the published code enforces the caps and never logs phone numbers or codes: the guardrails are pure functions with unit tests, and the three on-chain rejections and the replay-safe restart are recorded with real txids.

**4. What would you fix next?**
Run the agent on a view-only wallet (UFVK) so the host never holds spending keys. Sync over Tor with zcash-devtool's --connection tor, and route Bitrefill traffic the same way, to remove IP exposure. Add timing jitter between detection and purchase to weaken explorer-to-invoice correlation. Make the Noir Wallet composer the default sender so nobody needs a CLI. Encrypt the local alias registry at rest with a user passphrase.
