# Privacy & Trust Note

Status: [BUILT] draft that matches what shipped in Phases 1–6 (`docs/EVIDENCE.md`); final wording in Phase 8. Limit 3000 characters.

**1. What stays private?**
The instruction itself. The purchase intent (product, denomination, recipient alias, nonce, auth tag) travels only inside the encrypted memo of a shielded Ironwood transaction on the Zcash NU7 testnet. On-chain observers see a shielded transaction and nothing else: no sender, no recipient, no amount, no memo. The recipient's phone number is never on-chain; the memo carries an alias (`family_1`) that only the agent's local registry can resolve. The agent uses no LLM in the decision path, so no phone number or intent is sent to any model provider. Spending policy (caps, cooldowns, replay checks) runs locally in code.

**2. What does the app reveal, and to whom?**
Bitrefill sees the product, denomination, the destination phone number (required to deliver the top-up), the time of purchase, and the agent's IP address. The mobile operator sees the top-up on that number. The lightwalletd server (`testnet.zec.rocks`) sees the agent's IP and sync timing, and the sender wallet's IP when broadcasting. The public testnet explorer shows that a shielded transaction exists and its block height, which can be correlated in time with the purchase by anyone who can observe both. The agent host's local files hold the alias registry, the ledger (txids, nonces, amounts, invoice ids) and the Bitrefill API key.

**3. What do users have to trust?**
Their own machine, which runs the agent and holds the API key, the alias registry, and the wallet files. If they send from the Noir Wallet composer: the Noir extension, which holds their keys and builds the transaction, and the local page, where they paste the intent secret (cleared after use, never stored or sent). Bitrefill, to deliver what was paid for and to handle the phone number responsibly. The Zcash protocol and the zcash-devtool wallet implementation. Us, that the published code enforces the caps and never logs phone numbers or codes; the code is open and the guardrails are pure functions with unit tests.

**4. What would you fix next?**
Run the agent on a view-only wallet (UFVK) so the host never holds spending keys. Route lightwalletd and Bitrefill traffic through a mixnet or Tor to remove IP exposure. Add timing jitter between detection and purchase to weaken explorer-to-invoice correlation. Make the Noir Wallet composer the default sender so users never touch a CLI. Encrypt the local alias registry at rest with a user passphrase.
