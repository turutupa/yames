// Leg c3d2bt: the held-out set's three parts, per model, from `measure.sh`'s folders.
//
//   node tabulate-parts.mjs <out.md> <runs root> <label> [<label> ...]
//
// Reads <root>/<label>/{alone,chain}-{p1,p2,p3,p12}/results.json and chain-all, alone-all
// (written by `coach-eval.mjs score|chain --part N` over one model run's outcomes). Writes:
// pooled per part (alone and chain rules-first), per language on parts 1+2 (every language has
// at least 60 items there, so the gate is read per language), and part 3's answers by kind.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const GATE = (x) => x.calls > 0 && x.rightTool / x.calls >= 0.9 && x.wrongActions / x.n < 0.02;
const pct = (a, b) => (b === 0 ? "-" : `${((100 * a) / b).toFixed(1)}%`);
const sec = (ms) => (typeof ms === "number" ? `${(ms / 1000).toFixed(2)} s` : "-");

const [out, root, ...labels] = process.argv.slice(2);
if (!out || !root || labels.length === 0) {
  console.error("usage: node tabulate-parts.mjs <out.md> <runs root> <label> [<label> ...]");
  process.exit(2);
}

function rows(label, dir) {
  // measure.sh writes the model's own run as alone-all and the chain over every part as chain-pall.
  let f = path.join(root, label, dir, "results.json");
  if (!existsSync(f)) f = path.join(root, label, dir.replace(/-all$/, "-pall"), "results.json");
  if (!existsSync(f)) return null;
  return JSON.parse(readFileSync(f, "utf8")).rows;
}
const total = (r) => r?.[r.length - 1];

const PARTS = [
  ["p1", "part 1 (447)"],
  ["p2", "part 2 (453)"],
  ["p12", "parts 1+2"],
  ["p3", "part 3 (345)"],
  ["all", "all three"],
];
const MODES = [
  ["alone", "alone"],
  ["chain", "chain, rules first*"],
];

const lines = [];
lines.push("| model | how | part | n | right tool | right args | wrong action | which asked | yours | none | advice | cards right | wrong card | no answer | median | p90 | gate |");
lines.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const label of labels) {
  for (const [mode, modeName] of MODES) {
    for (const [p, pName] of PARTS) {
      const x = total(rows(label, `${mode}-${p}`));
      if (!x) continue;
      lines.push(
        `| ${label} | ${modeName} | ${pName} | ${x.n} | ${x.rightTool}/${x.calls} (${pct(x.rightTool, x.calls)}) | ${x.rightArgs}/${x.calls} (${pct(x.rightArgs, x.calls)}) | ${x.wrongActions} (${pct(x.wrongActions, x.n)}) | ${x.asked}/${x.which} | ${x.yoursRight}/${x.yours} | ${x.noneRight}/${x.none} | ${x.adviceRight ?? 0}/${x.advice ?? 0} | ${x.cardsRight}/${x.cards} | ${x.cardsWrong ?? 0} | ${x.noAnswer} | ${sec(x.medianMs)} | ${sec(x.p90Ms)} | ${GATE(x) ? "yes" : "no"} |`,
      );
    }
  }
}

// Per language, parts 1+2: one column pair per model x mode.
const cols = [];
for (const label of labels) for (const [mode, modeName] of MODES) {
  const r = rows(label, `${mode}-p12`);
  if (r) cols.push({ name: `${label} ${modeName}`, r });
}
const per = [];
if (cols.length > 0) {
  per.push(`| lang | n | ${cols.map((c) => `${c.name}: right tool / wrong action / gate`).join(" | ")} |`);
  per.push(`|---|---|${cols.map(() => "---|").join("")}`);
  for (const r0 of cols[0].r) {
    const cells = cols.map((c) => {
      const x = c.r.find((y) => y.lang === r0.lang);
      return x ? `${x.rightTool}/${x.calls} (${pct(x.rightTool, x.calls)}) / ${x.wrongActions}/${x.n} (${pct(x.wrongActions, x.n)}) / ${GATE(x) ? "**yes**" : "no"}` : "-";
    });
    per.push(`| ${r0.lang} | ${r0.n} | ${cells.join(" | ")} |`);
  }
}

// Part 3 per language (23 items each: too few for a gate; shown for the advice and the cards).
const p3 = [];
const cols3 = [];
for (const label of labels) for (const [mode, modeName] of MODES) {
  const r = rows(label, `${mode}-p3`);
  if (r) cols3.push({ name: `${label} ${modeName}`, r });
}
if (cols3.length > 0) {
  p3.push(`| lang | n | ${cols3.map((c) => `${c.name}: cards / advice / calls / wrong action`).join(" | ")} |`);
  p3.push(`|---|---|${cols3.map(() => "---|").join("")}`);
  for (const r0 of cols3[0].r) {
    const cells = cols3.map((c) => {
      const x = c.r.find((y) => y.lang === r0.lang);
      return x ? `${x.cardsRight}/${x.cards} / ${x.adviceRight ?? 0}/${x.advice ?? 0} / ${x.rightTool}/${x.calls} / ${x.wrongActions}` : "-";
    });
    p3.push(`| ${r0.lang} | ${r0.n} | ${cells.join(" | ")} |`);
  }
}

const md = [
  "## Pooled, per part",
  "",
  ...lines,
  "",
  "## Per language, parts 1+2 (the gate: right tool >= 90% of calls, wrong action < 2% of items)",
  "",
  ...per,
  "",
  "## Part 3 per language (23 items each; cards right / advice right / right tool / wrong actions)",
  "",
  ...p3,
  "",
].join("\n");
writeFileSync(out, md);
console.log(`wrote ${out}`);
