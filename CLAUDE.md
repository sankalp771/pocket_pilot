# PocketPilot: rules for every session

Start with `LOGS/HANDOFF.md` on the latest phase branch (`git branch -a`).

- **One branch per phase** (`phase-N`, cut from `main`), merged only after its gate passes with evidence (ADR 013). Commit small and often; push only when the user asks.
- **Stop at each phase boundary.** Finish the phase, update the logs and `LOGS/HANDOFF.md`, then wait for the user.
- **Evidence or it didn't happen.** "Done" means a file in `evidence/` plus a row in `docs/EVIDENCE.md`. No mocks presented as results, no timestamps or schedules in plans.
- **Bitrefill credits note is mandatory.** `docs/BITREFILL_CREDITS.md` must say, for every phase, whether its gate needs a funded Bitrefill balance and the exact funded steps to pass it. When you build a phase or change its gate commands, update its section and the summary table in the same commit. A phase that needs credits stays unmerged until its funded steps have run with evidence.
- **Never spend without consent.** Real purchases need `LIVE=1` and the user's go-ahead; budget is 5 top-ups per day (ADR 011). Never retry `buy-products` (ADR 014).
- **Never print or commit** the API key, `INTENT_SECRET`, the full phone number (mask to last 2 digits) or redemption codes.
