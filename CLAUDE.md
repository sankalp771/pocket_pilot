# PocketPilot: rules for every session

Start with `LOGS/HANDOFF.md` on `main`.

- **Work directly on `main`; no new phase branches** (user, after Phase 5; ADR 019). Phases 1–5 used stacked `phase-N` branches (ADR 013) because their gates waited on Bitrefill funding; all of them passed and are merged. From Phase 6 on, commit straight to `main`, small and often.
- **The agent pushes.** After committing, push `main` to `origin` yourself. Never force-push.
- **Stop at each phase boundary.** Finish the phase, update the logs and `LOGS/HANDOFF.md`, then wait for the user.
- **Evidence or it didn't happen.** "Done" means a file in `evidence/` plus a row in `docs/EVIDENCE.md`. No mocks presented as results, no timestamps or schedules in plans.
- **Bitrefill credits note is mandatory.** `docs/BITREFILL_CREDITS.md` must say, for every phase, whether its gate needs a funded Bitrefill balance and the exact funded steps to pass it. When you build a phase or change its gate commands, update its section and the summary table in the same commit. A phase that needs credits is not marked [VERIFIED] until its funded steps have run with evidence.
- **Never spend without consent.** Real purchases need `LIVE=1` and the user's go-ahead; budget is 5 top-ups per day (ADR 011). Never retry `buy-products` (ADR 014).
- **The Bitrefill balance will not be refilled.** It was funded once (USD 25, 2026-11-04). Spend the minimum: at most one real purchase per gate that needs one (Phases 1, 4, 8, plus the stage demo), always a read-only dry run first, never a second purchase for a gate that already has its evidence file (the live tests refuse unless `FORCE_PURCHASE=1`), and never a purchase for anything a dry run or unit test can prove. Record every purchase in `docs/EVIDENCE.md` and the running count in `LOGS/HANDOFF.md`.
- **Never print or commit** the API key, `INTENT_SECRET`, the full phone number (mask to last 2 digits) or redemption codes.
