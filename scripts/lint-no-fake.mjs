// PLAN §3 rule 3: no hard-coded txids, invoice ids, unified addresses or phone numbers in src/.
// Real ids belong in evidence/ and tests/fixtures/, never in code that could print them as results.
// Run by `npm test` before the unit tests; exits 1 on any hit.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const RULES = [
  { name: "64-hex literal (txid)", re: /\b[0-9a-f]{64}\b/gi },
  { name: "UUID literal (invoice id)", re: /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi },
  { name: "inv_ literal (invoice id)", re: /\binv_[0-9a-z]+/gi },
  { name: "unified address literal", re: /\butest1[0-9a-z]{20,}/g },
  { name: "Indian mobile number literal", re: /\+?\b91[6-9]\d{9}\b/g },
];

// Returns [{ line, rule, match }] for one file's text.
export function findFakes(text) {
  const hits = [];
  text.split("\n").forEach((lineText, i) => {
    for (const { name, re } of RULES) {
      for (const m of lineText.matchAll(re)) hits.push({ line: i + 1, rule: name, match: m[0] });
    }
  });
  return hits;
}

function* jsFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* jsFiles(path);
    else if (/\.(m?js|cjs)$/.test(entry.name)) yield path;
  }
}

export function lintDir(dir) {
  const hits = [];
  for (const file of jsFiles(dir)) {
    for (const hit of findFakes(readFileSync(file, "utf8"))) hits.push({ file, ...hit });
  }
  return hits;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = join(fileURLToPath(import.meta.url), "..", "..");
  const hits = lintDir(join(root, "src"));
  for (const h of hits) console.error(`lint-no-fake: ${relative(root, h.file)}:${h.line} ${h.rule}: ${h.match.slice(0, 16)}…`);
  if (hits.length) {
    console.error(`lint-no-fake: FAIL, ${hits.length} hard-coded id(s) in src/`);
    process.exit(1);
  }
  console.log("lint-no-fake: PASS, no hard-coded txids, invoice ids, addresses or phone numbers in src/");
}
