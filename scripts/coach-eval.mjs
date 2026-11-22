#!/usr/bin/env node
// The coach's tool eval (DESIGN C3b, TOOLS 3.5; leg c3b1a).
//
//   node scripts/coach-eval.mjs rules    --out DIR [--lang L,...]
//   node scripts/coach-eval.mjs requests --out DIR [--lang L,...] [--limit N] [--grammar situation|full|none] [--prompt notes|names] [--deadline-ms MS]
//   node scripts/coach-eval.mjs model    --out DIR --bin PATH --gguf FILE [--lang L,...] [--limit N] [--grammar ...] [--prompt ...] [--deadline-ms MS]
//   node scripts/coach-eval.mjs score    --out DIR --outcomes FILE [--lang L,...] [--limit N] [--grammar ...] [--prompt ...]
//   node scripts/coach-eval.mjs chain    --out DIR --outcomes FILE [--order rules-first|model-first] [--label TEXT] [--lang L,...] [--limit N]
//   node scripts/coach-eval.mjs titles   --out FILE --lang L
//   node scripts/coach-eval.mjs prompt   --out FILE
//   node scripts/coach-eval.mjs check    [--lang L,...]   (each expected call judged by the runner)
//   node scripts/coach-eval.mjs try      --file LINES.txt [--lang L] [--view V] [--quiet]   (typed lines through the rules; see cmdTry)
//   node scripts/coach-eval.mjs prose    --out DIR (--bin PATH --gguf FILE | --outcomes FILE) [--deadline-ms MS]   (leg c3c)
//   node scripts/coach-eval.mjs prose-try --file FILE   (one candidate answer a line: shown / refused and why; leg c3cd)
//
// Every command that reads the set takes `--part 1|2|3|1,2|all` (default all): part 1
// is `tools/<lng>.jsonl`, part 2 `tools/part2/<lng>.jsonl` (leg ho2), part 3
// `tools/part3/<lng>.jsonl` (leg ho3).
//
// `rules` runs the set through the rule chain every device has today (no
// model). `model` writes one `coach::ask` choice request per item, runs the
// Rust bin `coach-eval` (built with `--features coach-llm`) over them, and
// scores what came back; `requests` + `score` are the same in two halves.
// Every result goes to `--out` (results.json, summary.md): there is no
// default folder, so nothing lands in a fixed place.
//
// The set is `evals/coach/tools/<lng>.jsonl` and `tools/part2/<lng>.jsonl` (see evals/coach/README.md): held
// out, never used for training. All of the logic is TypeScript in
// src/coach/ask (evalEntry.ts) and pure; this file bundles it with esbuild,
// reads the files and runs the process.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const setDir = path.join(root, "evals/coach/tools");
const packsDir = path.join(root, "src/paths/packs");

// ---------------------------------------------------------------------------
// Bundling: Vite's `import.meta.glob` written out for esbuild
// ---------------------------------------------------------------------------

/** The files a glob pattern names (`dir/*.ext`, `dir/*\/*.ext`), as the pattern writes them. */
function expandGlob(fromDir, pattern) {
  const parts = pattern.split("/");
  const starAt = parts.findIndex((p) => p.includes("*"));
  const base = parts.slice(0, starAt).join("/");
  const rest = parts.slice(starAt);
  const toRe = (seg) => new RegExp(`^${seg.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
  let found = [base];
  for (const seg of rest) {
    const re = toRe(seg);
    const next = [];
    for (const rel of found) {
      const abs = path.resolve(fromDir, rel);
      if (!existsSync(abs)) continue;
      for (const name of readdirSync(abs).sort()) if (re.test(name)) next.push(`${rel}/${name}`);
    }
    found = next;
  }
  return found;
}

const globPlugin = {
  name: "vite-glob",
  setup(b) {
    b.onLoad({ filter: /src[\\/].*\.tsx?$/ }, (args) => {
      let source = readFileSync(args.path, "utf8");
      if (!source.includes("import.meta.glob")) return undefined;
      const dir = path.dirname(args.path);
      const imports = [];
      let n = 0;
      source = source.replace(/import\.meta\.glob(?:<[^>(]*>)?\(\s*(\[[^\]]*\]|"[^"]*")\s*(?:,\s*(\{[^}]*\}))?\s*\)/g, (_all, pats, opts = "") => {
        const eager = /eager:\s*true/.test(opts);
        if (!eager) return "({})"; // lazy globs (the packs' loaders) are never called by the eval
        const importDefault = /import:\s*"default"/.test(opts);
        const patterns = JSON.parse(pats.startsWith("[") ? pats : `[${pats}]`);
        const keep = new Set();
        for (const p of patterns.filter((p) => !p.startsWith("!"))) for (const f of expandGlob(dir, p)) keep.add(f);
        for (const p of patterns.filter((p) => p.startsWith("!"))) for (const f of expandGlob(dir, p.slice(1))) keep.delete(f);
        const entries = [...keep].sort().map((file) => {
          const name = `__glob_${n++}`;
          imports.push(importDefault ? `import ${name} from ${JSON.stringify(file)};` : `import * as ${name} from ${JSON.stringify(file)};`);
          return `${JSON.stringify(file)}: ${name}`;
        });
        return `({ ${entries.join(", ")} })`;
      });
      return { contents: `${imports.join("\n")}\n${source}`, loader: args.path.endsWith(".tsx") ? "tsx" : "ts" };
    });
  },
};

async function loadEval() {
  const dir = mkdtempSync(path.join(tmpdir(), "yames-coach-eval-"));
  const outfile = path.join(dir, "eval.mjs");
  await build({
    entryPoints: [path.join(root, "src/coach/ask/evalEntry.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile,
    logLevel: "error",
    plugins: [globPlugin],
    define: { "import.meta.env.DEV": "false", "import.meta.env.PROD": "true", "import.meta.env.MODE": '"production"' },
  });
  const module = await import(pathToFileURL(outfile).href);
  rmSync(dir, { recursive: true, force: true });
  return module;
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[key] = true;
      else {
        out[key] = next;
        i++;
      }
    } else out._.push(a);
  }
  return out;
}

function fail(message) {
  console.error(`coach-eval: ${message}`);
  process.exit(2);
}

/** Every pack, in `lng` where it is translated, as `loadAllPacks` builds them. */
function loadPacks(ev, lng) {
  const files = readdirSync(packsDir).filter((f) => f.endsWith(".json")).sort();
  const docs = [];
  for (const file of files) {
    const doc = JSON.parse(readFileSync(path.join(packsDir, file), "utf8"));
    if (doc?.schemaVersion !== ev.PATH_SCHEMA_VERSION || typeof doc.id !== "string" || !Array.isArray(doc.steps)) continue;
    let overlay = null;
    const overlayFile = path.join(packsDir, "i18n", lng, `${doc.id}.json`);
    if (lng !== "en" && existsSync(overlayFile)) overlay = ev.readOverlay(JSON.parse(readFileSync(overlayFile, "utf8")));
    docs.push(ev.localizePack(doc, overlay));
  }
  return docs;
}

/**
 * The held-out files of a language, by part (leg ho2): part 1 is
 * `tools/<lng>.jsonl` (c3b1a, c3b1b), part 2 is `tools/part2/<lng>.jsonl`
 * (ho2: the twelve languages brought to en / es / de's size). Each file has
 * its own hash row in the README, keyed as `key` reads. `--part 1|2|all`
 * (default all); `--part 1` reproduces every number taken before part 2.
 * Part 3 is `tools/part3/<lng>.jsonl` (leg ho3: the fourteen newer cards,
 * `make_finisher`, "advice"); `--part 1,2` reproduces every number before it.
 */
function setFiles(lng, opt = {}) {
  const asked = opt.part === undefined ? "all" : String(opt.part);
  const parts = asked === "all" ? ["1", "2", "3"] : asked.split(",");
  if (!parts.every((p) => ["1", "2", "3"].includes(p))) fail(`--part ${asked}: 1, 2, 3, a list of them (1,2) or all`);
  const files = [];
  if (parts.includes("1")) files.push({ file: path.join(setDir, `${lng}.jsonl`), key: `${lng}.jsonl` });
  if (parts.includes("2")) files.push({ file: path.join(setDir, "part2", `${lng}.jsonl`), key: `part2/${lng}.jsonl` });
  if (parts.includes("3")) files.push({ file: path.join(setDir, "part3", `${lng}.jsonl`), key: `part3/${lng}.jsonl` });
  return files.filter((f) => existsSync(f.file));
}

function loadSet(ev, langs, opt = {}) {
  const sets = [];
  for (const lng of langs) {
    const files = setFiles(lng, opt);
    if (!files.length) continue;
    sets.push({ lng, items: files.flatMap(({ file }) => ev.parseSetFile(readFileSync(file, "utf8"))) });
  }
  return sets;
}

function langsOf(ev, opt) {
  return typeof opt.lang === "string" ? opt.lang.split(",") : [...ev.EVAL_LANGUAGES];
}

/** The first `limit` items across the languages, spread evenly (a smoke run takes some of each). */
function limitItems(sets, limit) {
  if (!limit) return sets;
  const per = Math.max(1, Math.ceil(limit / sets.length));
  let left = limit;
  return sets.map((s) => {
    const take = Math.min(per, left, s.items.length);
    left -= take;
    return { ...s, items: s.items.slice(0, take) };
  });
}

function outDir(opt) {
  if (typeof opt.out !== "string") fail("--out DIR is required (there is no default folder)");
  mkdirSync(opt.out, { recursive: true });
  return opt.out;
}

function writeResults(dir, title, note, ev, scored) {
  const rows = [];
  const all = { items: [], scores: [] };
  for (const { lng, items, scores } of scored) {
    rows.push(ev.summarize(lng, items, scores));
    all.items.push(...items);
    all.scores.push(...scores);
  }
  rows.push(ev.summarize("all", all.items, all.scores));
  const errors = ev.commonErrors(all.items, all.scores, 10, 3);
  writeFileSync(path.join(dir, "results.json"), `${JSON.stringify({ title, note, rows, errors, scores: all.scores }, null, 1)}\n`);
  writeFileSync(path.join(dir, "summary.md"), ev.summaryMarkdown(title, rows, note));
  writeFileSync(path.join(dir, "errors.md"), ev.errorsMarkdown(title, errors));
  const total = rows[rows.length - 1];
  console.log(`${title}: ${total.n} items, right ${total.right}, right tool ${total.rightTool}/${total.calls}, wrong actions ${total.wrongActions}, asked ${total.asked}/${total.which}, cards ${total.cardsRight}/${total.cards} (wrong card ${total.cardsWrong}, uninvited ${total.cardsUninvited}), no answer ${total.noAnswer}`);
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

async function cmdRules(ev, opt) {
  const dir = outDir(opt);
  const scored = [];
  for (const { lng, items } of limitItems(loadSet(ev, langsOf(ev, opt), opt), Number(opt.limit) || 0)) {
    const paths = loadPacks(ev, lng);
    const scores = items.map((item) => ev.scoreItem(item, ev.rulesAnswer(item, paths), paths));
    scored.push({ lng, items, scores });
  }
  writeResults(dir, "Tool eval: the rules (no model)", "Router as `answerTyped` runs it, then the fact cards' English matcher (a last Take = a Session's result screen), then Path search.", ev, scored);
}

/** `--grammar situation|full|none` and `--prompt notes|names` (leg c3b2m): the arm, checked. */
function armsOf(opt) {
  const grammar = opt.grammar === undefined ? "situation" : opt.grammar;
  const prompt = opt.prompt === undefined ? "notes" : opt.prompt;
  if (!["situation", "full", "none"].includes(grammar)) fail(`--grammar ${grammar}: situation, full or none`);
  if (!["notes", "names"].includes(prompt)) fail(`--prompt ${prompt}: notes or names`);
  return { grammar, prompt };
}

function armNote(opt) {
  const { grammar, prompt } = armsOf(opt);
  const g = { situation: "the tools possible in the situation", full: "every player tool", none: "none (the raw answer parsed strictly; anything else is no answer)" }[grammar];
  const p = prompt === "names" ? "tool names and arguments only (no descriptions)" : "each tool's description (as the app sends it)";
  return `Grammar: ${g}. Prompt: ${p}. Only \`answered\` is an answer.`;
}

/** The set's files against the hashes in evals/coach/README.md: a run on an edited set is refused. */
function checkHashes(langs, opt = {}) {
  const readme = readFileSync(path.join(root, "evals/coach/README.md"), "utf8");
  for (const lng of langs) {
    for (const { file, key } of setFiles(lng, opt)) {
      const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
      if (!readme.includes(`| ${key} | ${sha} |`)) fail(`${key} does not match its hash in evals/coach/README.md`);
    }
  }
}

function writeRequests(ev, opt, dir) {
  const { grammar, prompt } = armsOf(opt);
  const deadlineMs = Number(opt["deadline-ms"]) || 8000;
  checkHashes(langsOf(ev, opt), opt);
  const sets = limitItems(loadSet(ev, langsOf(ev, opt), opt), Number(opt.limit) || 0);
  const lines = [];
  let id = 1;
  for (const { lng, items } of sets) {
    const paths = loadPacks(ev, lng);
    for (const item of items) lines.push(JSON.stringify(ev.askRequestFor(item, paths, { generationId: id++, deadlineMs, grammar, prompt })));
  }
  const file = path.join(dir, "requests.jsonl");
  writeFileSync(file, `${lines.join("\n")}\n`);
  return { file, sets };
}

function readOutcomes(outcomesFile) {
  return new Map(
    readFileSync(outcomesFile, "utf8")
      .split("\n")
      .filter((l) => l.trim())
      .map((l) => JSON.parse(l))
      .map((o) => [o.id, o]),
  );
}

const cachedOf = (o) => (typeof o.prefixCached === "boolean" ? o.prefixCached : undefined);
const msOf = (o) => (typeof o.totalMs === "number" ? o.totalMs : undefined);

function scoreOutcomes(ev, sets, outcomesFile, dir, title, note) {
  const outcomes = readOutcomes(outcomesFile);
  const scored = [];
  for (const { lng, items } of sets) {
    const paths = loadPacks(ev, lng);
    const scores = items.map((item) => {
      const o = outcomes.get(item.id) ?? { id: item.id, status: "error", error: "no outcome" };
      return ev.scoreItem(item, ev.modelAnswer(o), paths, msOf(o), cachedOf(o));
    });
    scored.push({ lng, items, scores });
  }
  writeResults(dir, title, note, ev, scored);
}

/**
 * The chain (leg c3b2m): the rules and a model run's outcomes combined in one
 * order. `rules-first` is the app's: a turn the rules answered took no model
 * time (0 ms); `model-first`: the model ran on every turn (its time).
 */
async function cmdChain(ev, opt) {
  const dir = outDir(opt);
  if (typeof opt.outcomes !== "string") fail("--outcomes FILE is required");
  const order = opt.order === undefined ? "rules-first" : opt.order;
  if (!["rules-first", "model-first"].includes(order)) fail(`--order ${order}: rules-first or model-first`);
  const outcomes = readOutcomes(opt.outcomes);
  const sets = limitItems(loadSet(ev, langsOf(ev, opt), opt), Number(opt.limit) || 0);
  const scored = [];
  let reached = 0;
  for (const { lng, items } of sets) {
    const paths = loadPacks(ev, lng);
    const scores = items.map((item) => {
      const o = outcomes.get(item.id) ?? { id: item.id, status: "error", error: "no outcome" };
      const { answer, usedModel } = ev.chainAnswer(order, ev.rulesAnswer(item, paths), ev.modelAnswer(o));
      const modelRan = order === "model-first" || usedModel;
      if (usedModel) reached++;
      return ev.scoreItem(item, answer, paths, modelRan ? msOf(o) : 0, modelRan ? cachedOf(o) : undefined);
    });
    scored.push({ lng, items, scores });
  }
  const label = typeof opt.label === "string" ? opt.label : path.basename(path.dirname(path.resolve(opt.outcomes)));
  const note =
    `Chain ${order}: ${order === "rules-first" ? "the rules (router, then Path search) answer; the model only where they said none" : "the model answers; the rules only where it said none or gave no answer"}. ` +
    `The model's answer used on ${reached} items. Outcomes from ${label}. ${order === "rules-first" ? "A turn the rules answered counts 0 ms." : ""}`;
  writeResults(dir, `Tool eval: chain ${order} (${label})`, note, ev, scored);
}

async function cmdRequests(ev, opt) {
  const dir = outDir(opt);
  const { file } = writeRequests(ev, opt, dir);
  console.log(`wrote ${file}`);
}

async function cmdScore(ev, opt) {
  const dir = outDir(opt);
  if (typeof opt.outcomes !== "string") fail("--outcomes FILE is required");
  const sets = limitItems(loadSet(ev, langsOf(ev, opt), opt), Number(opt.limit) || 0);
  scoreOutcomes(ev, sets, opt.outcomes, dir, "Tool eval: a model", `${armNote(opt)} Outcomes from ${path.basename(opt.outcomes)}.`);
}

async function cmdModel(ev, opt) {
  const dir = outDir(opt);
  if (typeof opt.bin !== "string" || typeof opt.gguf !== "string") fail("--bin (the coach-eval binary) and --gguf are required");
  const { file, sets } = writeRequests(ev, opt, dir);
  const outcomes = path.join(dir, "outcomes.jsonl");
  const run = spawnSync(opt.bin, ["--gguf", opt.gguf, "--requests", file, "--outcomes", outcomes], { stdio: "inherit" });
  if (run.status !== 0) fail(`${opt.bin} exited ${run.status}`);
  const { grammar, prompt } = armsOf(opt);
  scoreOutcomes(ev, sets, outcomes, dir, `Tool eval: ${path.basename(opt.gguf)} (grammar ${grammar}, prompt ${prompt})`, armNote(opt));
}

/**
 * The prose set (leg c3c): `evals/coach/prose/en.jsonl`, one prose request an
 * item, run by the bin (or `--outcomes FILE` from an earlier run), reported per
 * model through the app's own guard (`proseOk`). The set is held out: its hash
 * is checked against evals/coach/prose/README.md first.
 */
async function cmdProse(ev, opt) {
  const dir = outDir(opt);
  const proseDir = path.join(root, "evals/coach/prose");
  const file = path.join(proseDir, "en.jsonl");
  const raw = readFileSync(file);
  const sha = createHash("sha256").update(raw).digest("hex");
  if (!readFileSync(path.join(proseDir, "README.md"), "utf8").includes(`| en.jsonl | ${sha} |`)) fail("prose/en.jsonl does not match its hash in evals/coach/prose/README.md");
  const items = ev.parseProseSet(raw.toString("utf8"));
  const deadlineMs = Number(opt["deadline-ms"]) || 8000;
  let outcomesFile = typeof opt.outcomes === "string" ? opt.outcomes : null;
  if (!outcomesFile) {
    if (typeof opt.bin !== "string" || typeof opt.gguf !== "string") fail("--bin and --gguf (or --outcomes FILE) are required");
    const requests = path.join(dir, "prose-requests.jsonl");
    writeFileSync(requests, `${items.map((item, i) => JSON.stringify(ev.proseRequestFor(item, i + 1, deadlineMs))).join("\n")}\n`);
    outcomesFile = path.join(dir, "prose-outcomes.jsonl");
    const run = spawnSync(opt.bin, ["--gguf", opt.gguf, "--requests", requests, "--outcomes", outcomesFile], { stdio: "inherit" });
    if (run.status !== 0) fail(`${opt.bin} exited ${run.status}`);
  }
  const report = ev.proseReport(items, readOutcomes(outcomesFile));
  const label = typeof opt.gguf === "string" ? path.basename(opt.gguf) : path.basename(outcomesFile);
  writeFileSync(path.join(dir, "prose-results.json"), `${JSON.stringify(report, null, 1)}\n`);
  writeFileSync(path.join(dir, "prose-summary.md"), ev.proseMarkdown(`Prose eval: ${label}`, `Deadline ${deadlineMs} ms a call; ${items.length} items; shown = answered and passed by proseOk.`, report));
  console.log(`prose: ${report.shown}/${report.items} shown, rejected ${JSON.stringify(report.rejected)}, truncated ${report.truncated}, timed out ${report.timedOut}, median ${report.medianMs} ms, p90 ${report.p90Ms} ms, violations ${report.violations}`);
  process.exit(report.violations === 0 ? 0 : 1);
}

/**
 * Leg c3cd, for a fresh reader before prose turns on: each line of `--file`
 * is a candidate answer, run through the app's own guard (`proseOk`); prints
 * SHOWN or REFUSED (reason) per line, the words not on the allow-list, and
 * the totals. No model, no files written. Exit 0 always (it is a probe).
 */
async function cmdProseTry(ev, opt) {
  const vocab = ev.proseVocabularyCheck();
  console.log(`allow-list: ${vocab.size} words; on a deny list: ${vocab.denied.length ? vocab.denied.map(([w, why]) => `${w} (${why})`).join(", ") : "none"}\n`);
  if (typeof opt.file !== "string") fail("--file FILE is required (one candidate answer a line; # starts a comment)");
  const rows = ev.proseTryLines(readFileSync(opt.file, "utf8"));
  for (const r of rows) {
    const off = r.offList.length ? `  [not on the list: ${r.offList.join(", ")}]` : "";
    console.log(`${r.shown ? "SHOWN  " : `REFUSED (${r.why})`}  ${r.line}${off}`);
  }
  const shown = rows.filter((r) => r.shown).length;
  console.log(`\n${shown} shown, ${rows.length - shown} refused, of ${rows.length}`);
}

async function cmdTitles(ev, opt) {
  if (typeof opt.out !== "string" || typeof opt.lang !== "string") fail("--out FILE and --lang L are required");
  const lines = [];
  for (const p of loadPacks(ev, opt.lang)) {
    lines.push(`PATH ${p.id}: ${p.title}`);
    for (const l of p.levels ?? []) lines.push(`  LEVEL ${l.title}`);
    for (const s of p.steps) {
      lines.push(`  STEP ${s.order}: ${s.title}`);
      for (const e of s.exercises) lines.push(`    EXERCISE ${e.title}`);
    }
  }
  writeFileSync(opt.out, `${lines.join("\n")}\n`);
}

/** Every item parses and every expected call is one the runner accepts in its situation (the validator test, fast). */
async function cmdCheck(ev, opt) {
  let bad = 0;
  for (const lng of langsOf(ev, opt)) {
    const files = setFiles(lng, opt);
    if (!files.length) continue;
    const paths = loadPacks(ev, lng);
    const ids = new Set();
    for (const { file, key } of files) {
      let items;
      try {
        items = ev.parseSetFile(readFileSync(file, "utf8"));
      } catch (error) {
        console.log(`${key}: ${error.message}`);
        bad++;
        continue;
      }
      const kinds = {};
      for (const item of items) {
        kinds[item.expect.kind] = (kinds[item.expect.kind] ?? 0) + 1;
        if (ids.has(item.id)) {
          bad++;
          console.log(`${item.id}: duplicate id`);
        }
        ids.add(item.id);
        if (item.lang !== lng) {
          bad++;
          console.log(`${item.id}: lang ${item.lang} in ${key}`);
        }
        const why = ev.judgeExpected(item, paths);
        if (why) {
          bad++;
          console.log(`${item.id}: ${why}  <- ${JSON.stringify(item.expect)} in ${JSON.stringify(item.situation)}`);
        }
      }
      console.log(`${key}: ${items.length} items ${JSON.stringify(kinds)}`);
    }
  }
  process.exit(bad === 0 ? 0 : 1);
}

async function cmdPrompt(ev, opt) {
  if (typeof opt.out !== "string") fail("--out FILE is required");
  const catalogue = ev.toolCatalogue(ev.COACH_TOOLS);
  writeFileSync(
    opt.out,
    `${ev.choicePrefix(catalogue, ev.EVAL_CARDS)}\n\n---- catalogue ----\n${JSON.stringify(catalogue, null, 1)}\n\n---- grammar ----\n${ev.choiceGrammar(catalogue, ev.EVAL_CARDS)}`,
  );
}

/**
 * `try --file F [--lang L] [--view V] [--quiet]` (leg rules1c; `--quiet` prints only the misses): each line of a text file
 * through the typed-command router as Ask's text box calls it, and the rest of
 * the rule chain after it. Prints, per line, what the router answered and what
 * the chain then did. In the file:
 *
 *   # a comment              @lang es     @view beat      (switch language / screen from here on)
 *   ! a line that must be refused ("that one is yours")
 *   = a line that must NOT be refused (a command or passed on are both fine)
 *   any other line           (shown, not judged)
 *
 * Exit 1 when a `!` or `=` line came out the other way, 0 otherwise.
 */
async function cmdTry(ev, opt) {
  if (typeof opt.file !== "string") fail("--file FILE is required (one line per sentence; see the head of cmdTry)");
  let lang = typeof opt.lang === "string" ? opt.lang : "en";
  let view = typeof opt.view === "string" ? opt.view : "today";
  const packs = new Map();
  const pathsOf = (lng) => {
    if (!packs.has(lng)) packs.set(lng, loadPacks(ev, lng));
    return packs.get(lng);
  };
  const callText = (c) => `${c.tool} ${JSON.stringify(c.args)}`;
  let judged = 0;
  const misses = [];
  for (const raw of readFileSync(opt.file, "utf8").split(/\r?\n/)) {
    const lineText = raw.trim();
    if (!lineText || lineText.startsWith("#")) continue;
    const at = /^@(lang|view)\s+(\S+)$/.exec(lineText);
    if (at) {
      if (at[1] === "lang") lang = at[2];
      else view = at[2];
      continue;
    }
    const want = lineText[0] === "!" ? "refused" : lineText[0] === "=" ? "notRefused" : null;
    const text = want ? lineText.slice(1).trim() : lineText;
    // A Session plays the first Step of First Chords, between Takes.
    const situation = view === "session" ? { view, path: "first-chords", step: 1 } : { view };
    const { router, chain } = ev.tryLine(text, lang, situation, pathsOf(lang));
    let said;
    if (router === "noTable") said = "no command table for this language";
    else if (router.kind === "yours") said = `REFUSED (yours: ${router.item})`;
    else if (router.kind === "call") said = `command ${callText(router.call)}`;
    else if (router.kind === "which") said = `which one? ${router.choices.map(callText).join(" | ")}`;
    else if (router.notHere) said = `command, not here: ${callText(router.notHere)}`;
    else said = "passed on";
    const then =
      chain.kind === "card" ? `card ${chain.card}` : chain.kind === "search" ? `search ${chain.step}` : chain.kind === "call" ? `run ${callText(chain.call)}` : chain.kind;
    const refused = router !== "noTable" && router.kind === "yours";
    const miss = want !== null && (want === "refused") !== refused;
    if (want) judged++;
    if (miss) misses.push(`${lang} ${lineText}`);
    if (miss || !opt.quiet) console.log(`${miss ? "MISS " : want ? "ok   " : "     "}[${lang}] ${said}  ->  chain: ${then}  |  ${text}`);
  }
  console.log(`\n${judged} judged, ${misses.length} missed${misses.length ? `:\n  ${misses.join("\n  ")}` : ""}`);
  if (misses.length) process.exit(1);
}

const opt = args(process.argv.slice(2));
const command = opt._[0];
/** The full choice grammar (every player tool, the cards): `src/coach/ask/choice-grammar.gbnf` is this. */
async function cmdGrammar(ev, opt) {
  if (typeof opt.out !== "string") fail("--out FILE is required");
  writeFileSync(opt.out, ev.choiceGrammar(ev.toolCatalogue(ev.COACH_TOOLS), ev.EVAL_CARDS));
}

const commands = { prose: cmdProse, "prose-try": cmdProseTry, grammar: cmdGrammar, rules: cmdRules, requests: cmdRequests, score: cmdScore, model: cmdModel, chain: cmdChain, titles: cmdTitles, prompt: cmdPrompt, check: cmdCheck, try: cmdTry };
if (!commands[command]) fail(`usage: coach-eval.mjs <${Object.keys(commands).join("|")}> --out ...`);
const ev = await loadEval();
await commands[command](ev, opt);
