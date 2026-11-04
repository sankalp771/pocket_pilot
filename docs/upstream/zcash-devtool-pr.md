**Title:** walkthrough: send a memo, then read it with enhance and list-tx

**Body:**

The walkthrough shows how to receive funds and how to put a memo on a PCZT, but not `wallet send --memo`, and not how to read a memo on the receiving wallet. The second part is easy to get stuck on: after `sync`, `list-tx` shows the received note with `0 memos` and `Fee paid: Unknown`, because compact blocks don't carry memos. The memo appears only after `wallet enhance`.

This adds a "Sending and Reading Memos" section after "Receiving Payments":

- `wallet send -i … --address … --value … --memo …`, with the 512-byte limit and the shielded-receiver requirement
- on the receiver: `sync` → `list-tx` (no memo) → `enhance` → `list-tx` (memo and fee filled in)
- `list-tx --mode csv` for the plain memo text (`--json` lists only txids and heights)

The output blocks come from a real testnet run against current `main` (`0b3436bb`), with ids replaced by `<...>`: send txid `6db4cbf81ffdbd6c5fcba8448bb120df20e02fbede481fbe03e9a7bf4c2c5358`, mined at height 4581755.

Docs only; no code changes.
