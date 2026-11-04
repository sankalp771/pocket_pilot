// Offline tests for the pure parts of scripts/check-submission.mjs (Phase 8).
import { test } from "node:test";
import assert from "node:assert/strict";
import { privacyNoteBody, placeholders, evidencePaths, PRIVACY_NOTE_LIMIT } from "../../scripts/check-submission.mjs";

test("privacy note body starts at the first question, skipping the status line", () => {
  assert.equal(privacyNoteBody("# Title\n\nStatus: x\n\n**1. Q?**\nA\n"), "**1. Q?**\nA");
  assert.equal(PRIVACY_NOTE_LIMIT, 3000);
});

test("placeholders finds <…> fields but not URLs; evidence paths are deduplicated and skip elided ones", () => {
  assert.deepEqual(placeholders("- **Video:** `<URL>` and <https://x.y> and <name>"), ["<URL>", "<name>"]);
  assert.deepEqual(evidencePaths("see evidence/4-e2e.txt, evidence/4-e2e.txt and evidence/receipts/699d…8d8f.json"), ["evidence/4-e2e.txt"]);
});
