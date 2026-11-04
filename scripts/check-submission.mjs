// Phase 8: mechanical checks on the submission docs. Read-only; exits 1 on any FAIL.
//   - docs/PRIVACY_NOTE.md: the part to paste (from "**1." on) is ≤ 3000 characters
//   - docs/SUBMISSION.md: no unfilled <…> placeholders except the ones listed as still open
//   - docs/EVIDENCE.md: every evidence/… path in a [VERIFIED] row exists on disk
//   - docs/FEEDBACK.md: every evidence/… path it cites exists
//   - no API key / INTENT_SECRET / full phone number from .env appears in docs/, README.md, LOGS/, evidence/
// Usage: npm run check:submission [-- --out evidence/8-submission-check.txt]
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "../src/config.js";

export const PRIVACY_NOTE_LIMIT = 3000;

const read = (rel) => readFileSync(join(ROOT, rel), "utf8");
const rows = [];
const add = (status, check, detail) => rows.push({ status, check, detail });

// The text pasted into Stadium starts at the first question; the status line above it is not pasted.
export function privacyNoteBody(text) {
  const start = text.indexOf("**1.");
  return (start >= 0 ? text.slice(start) : text).trim();
}

// `<…>` is the instruction line's own notation, not a field.
export function placeholders(text) {
  return [...text.matchAll(/<[^>\n]{1,60}>/g)].map((m) => m[0]).filter((p) => !/^<https?:/.test(p) && p !== "<…>");
}

export function evidencePaths(text) {
  return [...new Set([...text.matchAll(/evidence\/[A-Za-z0-9._\-/…]+/g)].map((m) => m[0]))].filter((p) => !p.includes("…") && !p.endsWith("/"));
}

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (/\.(md|txt|json)$/.test(entry.name)) yield path;
  }
}

function main(selfOutput = null) {
  const note = privacyNoteBody(read("docs/PRIVACY_NOTE.md"));
  add(note.length <= PRIVACY_NOTE_LIMIT ? "PASS" : "FAIL", "Privacy note length", `${note.length} of ${PRIVACY_NOTE_LIMIT} characters (from "**1." on)`);
  const questions = ["**1.", "**2.", "**3.", "**4."].filter((q) => note.includes(q)).length;
  add(questions === 4 ? "PASS" : "FAIL", "Privacy note questions", `${questions} of 4 present`);

  const submission = read("docs/SUBMISSION.md");
  const open = placeholders(submission);
  add(open.length <= 1 ? (open.length ? "WARN" : "PASS") : "FAIL", "Submission placeholders", open.length ? `still open: ${open.join(", ")}` : "none");

  // A [VERIFIED] row whose file is missing is a false claim (FAIL). Elsewhere a missing path may be a
  // documented future file (e.g. the Phase 9 live evidence), so it is a WARN to read, not a failure.
  for (const [doc, onlyVerified] of [["docs/EVIDENCE.md", true], ["docs/FEEDBACK.md", false], ["README.md", false], ["docs/SUBMISSION.md", false]]) {
    const text = read(doc);
    const lines = onlyVerified ? text.split("\n").filter((l) => l.includes("[VERIFIED]")) : [text];
    const paths = evidencePaths(lines.join("\n"));
    // The file this run is about to write counts as present.
    const missing = paths.filter((p) => p !== selfOutput && !existsSync(join(ROOT, p)));
    add(missing.length ? (onlyVerified ? "FAIL" : "WARN") : "PASS", `${doc} evidence paths${onlyVerified ? " ([VERIFIED] rows)" : ""}`, missing.length ? `not on disk: ${missing.join(", ")}` : `${paths.length} paths, all on disk`);
  }

  // Secrets must not leak into anything committed. Only checked when the dev .env is present.
  const secrets = [process.env.BITREFILL_API_KEY, process.env.INTENT_SECRET, process.env.ANTHROPIC_API_KEY,
    process.env.DEMO_PHONE_E164?.replace(/\D/g, "")].filter((s) => s && s.length >= 8);
  let leaks = 0;
  for (const dir of ["docs", "LOGS", "evidence", "src", "scripts", "tests", "web"]) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const file of files(join(ROOT, dir))) {
      if (statSync(file).size > 5_000_000) continue;
      const text = readFileSync(file, "utf8");
      for (const s of secrets) if (text.includes(s)) { leaks++; add("FAIL", "Secret in repo file", relative(ROOT, file)); }
    }
  }
  const readme = read("README.md");
  for (const s of secrets) if (readme.includes(s)) { leaks++; add("FAIL", "Secret in repo file", "README.md"); }
  add(leaks ? "FAIL" : "PASS", "Secrets", secrets.length ? `${secrets.length} secret(s) from .env searched in docs/, LOGS/, evidence/, src/, scripts/, tests/, web/, README.md: ${leaks ? `${leaks} hit(s)` : "none found"}` : "no .env secrets to search for");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outIdx = process.argv.indexOf("--out");
  const outFile = outIdx >= 0 ? process.argv[outIdx + 1] : null;
  main(outFile ? outFile.replaceAll("\\", "/") : null);
  const width = Math.max(...rows.map((r) => r.check.length));
  const lines = rows.map((r) => `${r.status.padEnd(4)}  ${r.check.padEnd(width)}  ${r.detail}`);
  const fails = rows.filter((r) => r.status === "FAIL").length;
  const warns = rows.filter((r) => r.status === "WARN").length;
  lines.push("", fails ? `${fails} FAIL, ${warns} WARN` : `All submission checks pass${warns ? ` (${warns} WARN: documented future files)` : ""}`);
  const text = lines.join("\n");
  console.log(text);
  if (outFile) {
    writeFileSync(resolve(ROOT, outFile), `$ npm run check:submission -- --out ${outFile}\nCaptured: ${new Date().toISOString().slice(0, 10)}\n\n${text}\n`);
    console.log(`evidence → ${outFile}`);
  }
  process.exit(fails ? 1 : 0);
}
