#!/usr/bin/env node
// The build drops the dark advice relevance check's prompt and the authored advice text while
// `ADVICE_OFFERED` is false (review adv9b L2). Rollup folds the switch only because its test seam's
// setter is tree-shaken; nothing else guards it, so this greps the built `dist/` for:
//   - a phrase of `RELEVANCE_PREFIX` (its task line),
//   - one of its example questions,
//   - one advice title and the start of one answer (`src/coach/ask/advice/text/en.json`).
// Exit 0: none found. Exit 1: a hit (named). Exit 2: no `dist/` or a phrase could not be read.
//
// With `ADVICE_OFFERED` true (`src/coach/ask/advice/advice.ts`) the advice ships on purpose: the
// script says so and exits 0 without a grep (leg adv10: the switch's commit needs no edit here).
//
//   npm run build && npm run check:dist-advice [-- distDir]
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// [distDir] [--advice-ts FILE] (the second only to try the script against the other state of the switch)
const argv = process.argv.slice(2);
const at = argv.indexOf("--advice-ts");
const adviceTsPath = at >= 0 ? resolve(argv[at + 1] ?? "") : join(root, "src/coach/ask/advice/advice.ts");
const positional = argv.filter((_, i) => i !== at && i !== at + 1 || at < 0);
const dist = resolve(positional[0] ?? join(root, "dist"));

function fail(message) {
  console.error(`check-dist-advice: ${message}`);
  process.exit(2);
}

if (!existsSync(adviceTsPath)) fail(`no ${adviceTsPath}`);
const adviceTs = readFileSync(adviceTsPath, "utf8");
const offered = adviceTs.match(/^export const ADVICE_OFFERED(?:: boolean)? = (true|false);/m)?.[1];
if (!offered) fail("ADVICE_OFFERED not found in advice.ts: update this script");
if (offered === "true") {
  console.log("check-dist-advice: ADVICE_OFFERED is true: the advice text and the relevance prompt ship on purpose; nothing to check");
  process.exit(0);
}

if (!existsSync(dist)) fail(`no ${dist}: build first`);

const relevance = readFileSync(join(root, "src/coach/ask/advice/relevance.ts"), "utf8");
const prefix = relevance.match(/RELEVANCE_PREFIX = `([^`]*)`/)?.[1];
if (!prefix) fail("RELEVANCE_PREFIX not found in relevance.ts");
const task = prefix.match(/Decide whether that entry answers the question/)?.[0];
if (!task) fail("the task line's phrase is no longer in RELEVANCE_PREFIX: update this script");
const examples = [...prefix.matchAll(/^Question: (.+)$/gm)].map((m) => m[1].trim());
if (examples.length === 0) fail("no example question in RELEVANCE_PREFIX");

const advice = JSON.parse(readFileSync(join(root, "src/coach/ask/advice/text/en.json"), "utf8"));
const entries = Object.values(advice.entries ?? {});
// The longest title (least likely to appear by chance elsewhere) and the start of the first answer.
const title = entries.map((e) => e.title ?? "").sort((a, b) => b.length - a.length)[0];
const answer = (entries.find((e) => typeof e.answer === "string")?.answer ?? "").slice(0, 60);
if (!title || !answer) fail("no advice title or answer in en.json");
// adv13: the instrument caveat shown above a prone entry.
const caveat = typeof advice.caveat === "string" ? advice.caveat.trim() : "";
if (!caveat) fail("no instrument caveat in en.json: update this script");

const needles = [
  ["the relevance prompt's task line", task],
  ["an example question", examples[examples.length - 1]],
  ["an advice title", title],
  ["an advice answer", answer],
  ["the instrument caveat", caveat],
  // adv15a: the triage entry's own check prompt (relevanceTriage.ts) is the relevance check's second prompt.
  ["the triage prompt's task line", readFileSync(join(root, "src/coach/ask/advice/relevanceTriage.ts"), "utf8").match(/Decide whether the player describes the kind of sound that entry is about/)?.[0] ?? fail("the triage prompt's task line is not in relevanceTriage.ts: update this script")],
];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(js|mjs|cjs|html|css|json|txt|map)$/.test(name)) yield path;
  }
}

// JSON strings in a bundle escape quotes and apostrophes; compare on a plain form of both sides.
const plain = (s) => s.replace(/\\(["'`])/g, "$1").replace(/\\u0027/g, "'");
let hits = 0;
let scanned = 0;
for (const path of files(dist)) {
  scanned += 1;
  const text = plain(readFileSync(path, "utf8"));
  for (const [what, needle] of needles) {
    if (text.includes(needle)) {
      hits += 1;
      console.error(`HIT ${what}: "${needle}" in ${path.slice(dist.length + 1)}`);
    }
  }
}
if (scanned === 0) fail(`no text files under ${dist}`);
if (hits > 0) {
  console.error(`check-dist-advice: ${hits} hit(s): the build carries the dark advice check's prompt or the advice text`);
  process.exit(1);
}
console.log(`check-dist-advice: ${scanned} files, none holds the relevance prompt, an example, a title or an answer`);
for (const [what, needle] of needles) console.log(`  ${what}: "${needle}"`);
