**Draft only, not posted.** Comment for https://github.com/NoirWallet/noir-wallet-sdk/issues/23. Post only with the user's go-ahead (`gh issue comment 23 --repo NoirWallet/noir-wallet-sdk --body-file <body only>`).

---

Confirming the failure on **v1.0.40** and the fix in **v1.0.41** (testnet builds, Chrome, 2026-11-04):

- v1.0.40 (`v1.0.40-beta.local.20261024101618.bf99d98-testnet`): funds sent to the wallet (0.002 TAZ to the UA, `f1d09796…6307`; 0.002 TAZ to its Sapling receiver, `bdd68640…9f10`, both 25+ confirmations) showed as "unspendable", and a 0.0001 send with a memo via `zcash.sendTransaction` from a dApp page failed with `Failed to propose transfer. Possibly insufficient permitted funds: InsufficientFunds { available: Zatoshis(0), required: Zatoshis(20000) }`. Its WASM's network-upgrade enum ends at `Nu6_3`.
- **v1.0.41** (released today from `NoirWallet/noir-wallet`; WASM enum ends `…Nu6_3Nu7`): same seed restored, same funds, same dApp call → sent fine: txid `5cb820d6d457d2b3793cfe346eefa5a9c6849f169e9fff19b38e27ac48245f64` (Ironwood output, mined at 4582014, memo intact at the receiver).

One note for others landing here from the hackathon material: the releases page of this sdk repo still lists v1.0.40 as the newest; the NU7-capable build is only on the `noir-wallet` repo's releases. This issue could probably be closed with a pointer to v1.0.41.
