**Draft only, not posted.** Comment for https://github.com/NoirWallet/noir-wallet-sdk/issues/23. Post only with the user's go-ahead, and add the second error's exact text first if we have it.

---

Still reproduces on **v1.0.40-beta.local.20261024101618.bf99d98 (testnet build)**, Chrome, 2026-11-04.

- Funded the wallet twice from a zcash-devtool wallet: 0.002 TAZ to the Unified Address (txid `f1d09796c69cc16d02cfa110379a38a0b0f11c5ba5745d91cc9e6939f9366307`, height 4581869) and 0.002 TAZ to its Sapling receiver (txid `bdd6864008a0459690184650482e63ada77e6eeaaca489f2045860a4f6019f10`, height 4581906). Both had 25+ confirmations before we tried to send.
- After the first funding, Noir showed the note as "0.0018 ZEC unspendable", and a 0.0001 send with a memo (via `zcash.sendTransaction` from a dApp page) failed with:
  `Failed to propose transfer. Possibly insufficient permitted funds: InsufficientFunds { available: Zatoshis(0), required: Zatoshis(20000) }`
- After the Sapling funding, the send failed again and nothing reached the chain.
- Separately, the Valar testnet faucet refuses to pay the wallet's address ("the wallet cannot pay this address").

Receiving and balance display work; sending doesn't, which matches the missing `Nu7` upgrade described above.
