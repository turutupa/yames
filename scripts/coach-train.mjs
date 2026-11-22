#!/usr/bin/env node
// The router's training data (leg c3d1, TOOLS 3.4; plans/tasks/coach/c3d-small-router.md).
//
//   node scripts/coach-train.mjs generate [--out DIR] [--size N] [--seed S] [--lang L,...]
//   node scripts/coach-train.mjs render   --in FILE --out FILE [--check] [--with-grammar]
//   node scripts/coach-train.mjs sample   --lang L --n 50 --out FILE [--seed S]
//
// `generate` writes DIR/train.jsonl, DIR/validation.jsonl and DIR/stats.json
// (DIR defaults to evals/coach/train): records, not prompts. It refuses to run
// when a held-out file does not match its hash in evals/coach/README.md, and
// drops (and counts) every text too close to a held-out item.
//
// `render` turns records into the training pairs, `{id, prompt, completion}`,
// with the app's own prompt code AS IT IS IN THIS CHECKOUT (the prefix, the
// context, the ChatML of coach::ask_prompt_head / _tail); the completion is
// the answer JSON followed by <|im_end|>. `--check` also holds every
// completion to the record's grammar and to the runner's checkCall.
//
// `sample` picks records for a reviewer to re-read.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const heldOutDir = path.join(root, "evals/coach/tools");
const trainDir = path.join(root, "evals/coach/train");
const packsDir = path.join(root, "src/paths/packs");

// Vite's `import.meta.glob`, written out for esbuild (as in coach-eval.mjs).
function expandGlob(fromDir, pattern) {
  const parts = pattern.split("/");
  const starAt = parts.findIndex((p) => p.includes("*"));
  const base = parts.slice(0, starAt).join("/");
  const toRe = (seg) => new RegExp(`^${seg.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
  let found = [base];
  for (const seg of parts.slice(starAt)) {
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
        if (!/eager:\s*true/.test(opts)) return "({})";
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

async function loadTrain() {
  const dir = mkdtempSync(path.join(tmpdir(), "yames-coach-train-"));
  const outfile = path.join(dir, "train.mjs");
  await build({
    entryPoints: [path.join(root, "src/coach/train/trainEntry.ts")],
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

function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[a.slice(2)] = true;
      else {
        out[a.slice(2)] = next;
        i++;
      }
    } else out._.push(a);
  }
  return out;
}

function fail(message) {
  console.error(`coach-train: ${message}`);
  process.exit(2);
}

function loadPacks(ev, lng) {
  const docs = [];
  for (const file of readdirSync(packsDir).filter((f) => f.endsWith(".json")).sort()) {
    const doc = JSON.parse(readFileSync(path.join(packsDir, file), "utf8"));
    if (doc?.schemaVersion !== ev.PATH_SCHEMA_VERSION || typeof doc.id !== "string" || !Array.isArray(doc.steps)) continue;
    const overlayFile = path.join(packsDir, "i18n", lng, `${doc.id}.json`);
    const overlay = lng !== "en" && existsSync(overlayFile) ? ev.readOverlay(JSON.parse(readFileSync(overlayFile, "utf8"))) : null;
    docs.push(ev.localizePack(doc, overlay));
  }
  return docs;
}

const readJsonl = (file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
const writeJsonl = (file, rows) => writeFileSync(file, rows.length ? `${rows.map((r) => JSON.stringify(r)).join("\n")}\n` : "");

/** The held-out files against their hashes, and their texts as the leak guard. */
function heldOut(ev) {
  const readme = readFileSync(path.join(root, "evals/coach/README.md"), "utf8");
  const guard = new ev.LeakGuard();
  for (const lng of ev.EVAL_LANGUAGES) {
    const file = path.join(heldOutDir, `${lng}.jsonl`);
    if (!existsSync(file)) fail(`no held-out file for ${lng}`);
    const raw = readFileSync(file);
    const sha = createHash("sha256").update(raw).digest("hex");
    if (!readme.includes(`| ${lng}.jsonl | ${sha} |`)) fail(`${lng}.jsonl does not match its hash in evals/coach/README.md`);
    for (const item of ev.parseSetFile(raw.toString("utf8"))) guard.add(lng, item.text);
    // Parts 2 (leg ho2) and 3 (leg ho3), each on its own hash row: their texts guarded the same way.
    for (const part of ["part2", "part3"]) {
      const fileN = path.join(heldOutDir, part, `${lng}.jsonl`);
      if (!existsSync(fileN)) continue;
      const rawN = readFileSync(fileN);
      const shaN = createHash("sha256").update(rawN).digest("hex");
      if (!readme.includes(`| ${part}/${lng}.jsonl | ${shaN} |`)) fail(`${part}/${lng}.jsonl does not match its hash in evals/coach/README.md`);
      for (const item of ev.parseSetFile(rawN.toString("utf8"))) guard.add(lng, item.text);
    }
  }
  return guard;
}

/** Wordings a reviewer rejected: `review/<lng>.json` is `{rejected: [{id, wording, why}]}`. */
function blockedWordings(dir, langs) {
  const blocked = new Set();
  const counts = {};
  for (const lng of langs) {
    const file = path.join(dir, "review", `${lng}.json`);
    if (!existsSync(file)) continue;
    const review = JSON.parse(readFileSync(file, "utf8"));
    counts[lng] = { sampled: review.sampled ?? null, rejected: (review.rejected ?? []).length };
    for (const r of review.rejected ?? []) if (r.wording) blocked.add(`${lng}:${r.wording}`);
  }
  return { blocked, counts };
}

async function cmdGenerate(ev, opt) {
  const dir = typeof opt.out === "string" ? opt.out : trainDir;
  const size = Number(opt.size) || 700;
  const seed = Number(opt.seed) || 1;
  const langs = typeof opt.lang === "string" ? opt.lang.split(",") : [...ev.EVAL_LANGUAGES];
  const guard = heldOut(ev);
  // Wordings and reviews always come from evals/coach/train; only the output may go elsewhere.
  const { blocked, counts: reviewed } = blockedWordings(trainDir, langs);
  const all = [];
  const drops = {};
  for (const lng of langs) {
    const wordings = readWordings(ev, lng);
    const paths = loadPacks(ev, lng);
    const t0 = Date.now();
    const data = ev.languageData(lng, paths, wordings);
    const t1 = Date.now();
    // Leg pg1: c3d2bd's mix (c3da section 5) with a point for "this jam" when none is loaded.
    const res = ev.generateLanguage(data, wordings, { size, seed, guard, blocked, mix: ev.PG1_MIX });
    all.push(...res.records);
    drops[lng] = res.drops;
    console.log(`${lng}: ${res.records.length} records (names ${t1 - t0} ms, records ${Date.now() - t1} ms; names: path ${data.path.unique.length}/${data.path.ambiguous.length}, step ${data.step.unique.length}/${data.step.ambiguous.length}, exercise ${data.exercise.unique.length}/${data.exercise.ambiguous.length})`);
    console.log(`  drops ${JSON.stringify(res.drops)}`);
  }
  const { train, validation } = ev.splitValidation(all);
  mkdirSync(dir, { recursive: true });
  writeJsonl(path.join(dir, "train.jsonl"), train);
  writeJsonl(path.join(dir, "validation.jsonl"), validation);
  const leaks = Object.values(drops).reduce((s, d) => s + (d["leak: too close to a held-out item"] ?? 0), 0);
  const stats = {
    seed,
    size,
    mix: ev.PG1_MIX,
    total: all.length,
    train: train.length,
    validation: validation.length,
    leakDrops: leaks,
    perKind: ev.countBy(all, (r) => r.kind),
    perTool: ev.countBy(all, (r) => (r.expect.kind === "call" ? r.expect.tool : null)),
    perCard: ev.countBy(all, (r) => (r.expect.kind === "card" ? r.expect.card : null)),
    perIntent: ev.countBy(all, (r) => `${r.kind}:${r.intent}`),
    counts: ev.countRecords(all),
    validationCounts: ev.countRecords(validation),
    reviewed,
    drops,
  };
  writeFileSync(path.join(dir, "stats.json"), `${JSON.stringify(stats, null, 1)}\n`);
  console.log(`total ${all.length}: train ${train.length}, validation ${validation.length}; leak guard dropped ${leaks}`);
}

/** A language's wordings: c3d1's file and leg c3d2bd's `wordings2/<lng>.json` (when there), merged. */
function readWordings(ev, lng) {
  const wfile = path.join(trainDir, "wordings", `${lng}.json`);
  if (!existsSync(wfile)) fail(`no wordings for ${lng} (${wfile})`);
  const extraFile = path.join(trainDir, "wordings2", `${lng}.json`);
  const extra = existsSync(extraFile) ? JSON.parse(readFileSync(extraFile, "utf8")) : null;
  return ev.mergeWordings(JSON.parse(readFileSync(wfile, "utf8")), extra);
}

/** `stats --in FILE[,FILE...] --out FILE`: counts per answer kind, tool, card and language (leg c3d2bd's before / after). */
async function cmdStats(ev, opt) {
  if (typeof opt.in !== "string" || typeof opt.out !== "string") fail("--in FILE[,FILE...] and --out FILE are required");
  const all = opt.in.split(",").flatMap((f) => readJsonl(f));
  const out = {
    total: all.length,
    perKind: ev.countBy(all, (r) => r.kind),
    perTool: ev.countBy(all, (r) => (r.expect.kind === "call" ? r.expect.tool : null)),
    perCard: ev.countBy(all, (r) => (r.expect.kind === "card" ? r.expect.card : null)),
    perLanguage: ev.countBy(all, (r) => r.language),
    tempoBpm: all.filter((r) => r.expect.kind === "call" && r.expect.tool === "set_tempo" && r.expect.args.bpm !== undefined).length,
    noneUnmeasured: all.filter((r) => r.intent === "none_unmeasured").length,
    whyNotCountedWhat: ev.countBy(all, (r) => (r.expect.kind === "card" && r.expect.card === "why_not_counted" ? String(r.expect.args?.what ?? "(none)") : null)),
    earlyOrLate: all.filter((r) => r.expect.kind === "card" && r.expect.card === "early_or_late").length,
    withWorld: all.filter((r) => r.world).length,
  };
  writeFileSync(opt.out, `${JSON.stringify(out, null, 1)}\n`);
  console.log(JSON.stringify({ total: out.total, perKind: out.perKind }));
}

/** The answer JSON as one comparable string: kind, tool or card, args with strings folded. */
function answerKey(a) {
  if (!a || typeof a !== "object") return "?";
  const args = Object.entries(a.args ?? {})
    .filter(([k, v]) => k !== "take" && !(k === "what" && v === "take"))
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([k, v]) => `${k}=${typeof v === "string" ? v.toLowerCase().trim() : v}`)
    .join(",");
  if (a.tool) return `tool:${a.tool}(${args})`;
  if (a.card) return `card:${a.card}(${args})`;
  if (a.kind === "call") return `tool:${a.tool}(${args})`;
  return `answer:${a.answer ?? a.kind}`;
}

/** `blind-compare --keys DIR --answers DIR --out FILE` (leg c3d2bd): the blind readers against the records' answers. */
async function cmdBlindCompare(_ev, opt) {
  if (typeof opt.keys !== "string" || typeof opt.answers !== "string" || typeof opt.out !== "string") fail("--keys DIR --answers DIR --out FILE");
  const per = {};
  const disagreements = [];
  for (const f of readdirSync(opt.keys).filter((x) => x.endsWith(".jsonl")).sort()) {
    const lng = f.replace(/\.jsonl$/, "");
    const af = path.join(opt.answers, f);
    if (!existsSync(af)) {
      per[lng] = { missing: true };
      continue;
    }
    const answers = new Map(readJsonl(af).map((r) => [r.id, r]));
    let n = 0;
    let same = 0;
    let kindSame = 0;
    for (const k of readJsonl(path.join(opt.keys, f))) {
      const a = answers.get(k.id);
      n++;
      const want = k.expect.kind === "call" ? answerKey({ tool: k.expect.tool, args: k.expect.args }) : k.expect.kind === "card" ? answerKey({ card: k.expect.card, args: k.expect.args }) : `answer:${k.expect.kind}`;
      const got = answerKey(a?.answer);
      // The kind of answer: "answer:which" etc. whole, a tool or a card by its name.
      const kindOf = (key) => (key.startsWith("answer:") ? key : key.replace(/\(.*$/, ""));
      if (want === got) same++;
      if (kindOf(want) === kindOf(got)) kindSame++;
      if (want !== got) {
        disagreements.push({ id: k.id, lang: lng, text: k.text, where: k.where, want, got, sure: a?.sure ?? null, why: a?.why ?? null, argsOnly: kindOf(want) === kindOf(got) });
      }
    }
    per[lng] = { n, exact: same, sameKind: kindSame };
  }
  const tot = Object.values(per).reduce((s, x) => ({ n: s.n + (x.n ?? 0), exact: s.exact + (x.exact ?? 0), sameKind: s.sameKind + (x.sameKind ?? 0) }), { n: 0, exact: 0, sameKind: 0 });
  writeFileSync(opt.out, `${JSON.stringify({ total: tot, per, disagreements }, null, 1)}\n`);
  console.log(JSON.stringify({ total: tot, per }));
}

/** `check-wordings --lang L[,L...]`: leg c3d2bd's new file for each language, line by line. */
async function cmdCheckWordings(ev, opt) {
  if (typeof opt.lang !== "string") fail("--lang L[,L...] is required");
  let bad = 0;
  for (const lng of opt.lang.split(",")) {
    const file = path.join(trainDir, "wordings2", `${lng}.json`);
    if (!existsSync(file)) {
      console.log(`${lng}: no ${file}`);
      bad++;
      continue;
    }
    let doc;
    try {
      doc = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      console.log(`${lng}: not JSON: ${String(error)}`);
      bad++;
      continue;
    }
    const { rejected, counts } = ev.checkWordings(doc);
    for (const r of rejected) console.log(`${lng}: REJECTED ${r.intent}: ${JSON.stringify(r.text)} (${r.why})`);
    console.log(`${lng}: jams ${doc.world?.jams?.length ?? 0}, presets ${doc.world?.presets?.length ?? 0}; per intent ${JSON.stringify(counts)}`);
    console.log(`${lng}: ${rejected.length} rejected`);
    bad += rejected.length;
  }
  if (bad > 0) process.exit(1);
}

async function cmdRender(ev, opt) {
  if (typeof opt.in !== "string" || typeof opt.out !== "string") fail("--in FILE and --out FILE are required");
  const records = readJsonl(opt.in);
  const packs = new Map();
  const rows = [];
  let bad = 0;
  for (const r of records) {
    if (!packs.has(r.language)) packs.set(r.language, loadPacks(ev, r.language));
    const out = ev.renderRecord(r, packs.get(r.language));
    if (opt.check) {
      const okGrammar = ev.gbnfToRegExp(out.grammar).test(out.answer);
      const parsed = JSON.parse(out.answer);
      const okCall =
        parsed.tool !== undefined
          ? ev.checkCall({ tool: parsed.tool, args: parsed.args }, ev.COACH_TOOLS).ok
          : parsed.card === undefined || ev.checkCall({ tool: parsed.card, args: parsed.args ?? {} }, ev.FACT_CARDS, "player").ok;
      if (!okGrammar || !okCall) {
        bad++;
        console.log(`${r.id}: ${okGrammar ? "" : "grammar "}${okCall ? "" : "checkCall "}${out.answer}`);
      }
    }
    // --with-grammar (leg c3d2): the record's grammar and bare answer ride along, so the
    // validation pass can send the same turn to the eval binary under the same grammar.
    rows.push(opt["with-grammar"] ? { id: out.id, prompt: out.prompt, completion: out.completion, grammar: out.grammar, answer: out.answer } : { id: out.id, prompt: out.prompt, completion: out.completion });
  }
  writeJsonl(opt.out, rows);
  console.log(`rendered ${rows.length}${opt.check ? `, ${bad} failing the grammar or checkCall` : ""}`);
  if (bad > 0) process.exit(1);
}

/**
 * `named-check --in FILE[,FILE...] [--out FILE]` (leg pg1): on every record that names a Path, Step
 * or Exercise (its `call` resolves one), whether the prompt's "… these words name" line for that
 * kind agrees with the runner: two or more titles exactly when the answer is "which". `--paths-old`
 * also scores c3bp's `namedTitles` for the Path line, for comparison.
 */
const NAMED_LINE = {
  play_exercise: ["namedExercises", "exercise"],
  find_edge: ["namedExercises", "exercise"],
  open_step: ["namedSteps", "query"],
  test_out: ["namedSteps", "query"],
  open_path: ["named", "path"],
  set_focus: ["named", "path"],
  follow_path: ["named", "path"],
};
async function cmdNamedCheck(ev, opt) {
  if (typeof opt.in !== "string") fail("--in FILE[,FILE...] is required");
  const records = opt.in.split(",").flatMap((f) => readJsonl(f));
  const packs = new Map();
  const per = {};
  const misses = [];
  for (const r of records) {
    const line = r.call && NAMED_LINE[r.call.tool];
    if (!line || typeof r.call.args[line[1]] !== "string") continue;
    if (r.expect.kind !== "which" && r.expect.kind !== "call") continue;
    if (!packs.has(r.language)) packs.set(r.language, loadPacks(ev, r.language));
    const paths = packs.get(r.language);
    const table = ev.commandTableFor(r.language);
    const named = ev.namedFacts(r.text, paths, table, r.situation.path);
    const n = (named[line[0]] ?? []).length;
    const ok = r.expect.kind === "which" ? n >= 2 : n === 1;
    const key = `${line[0]}:${r.expect.kind}`;
    const row = (per[key] ??= { n: 0, agree: 0, zero: 0, one: 0, many: 0 });
    row.n++;
    if (ok) row.agree++;
    row[n === 0 ? "zero" : n === 1 ? "one" : "many"]++;
    if (opt["paths-old"] && line[0] === "named") {
      const old = ev.namedTitles(r.text, paths.map((p) => p.title), table).length;
      const rowOld = (per[`old-named:${r.expect.kind}`] ??= { n: 0, agree: 0 });
      rowOld.n++;
      if (r.expect.kind === "which" ? old >= 2 : old === 1) rowOld.agree++;
    }
    if (!ok && misses.length < 400) misses.push({ id: r.id, kind: r.expect.kind, tool: r.call.tool, name: r.call.args[line[1]], text: r.text, line: named[line[0]] ?? [] });
  }
  if (typeof opt.out === "string") writeFileSync(opt.out, `${JSON.stringify({ per, misses }, null, 1)}\n`);
  console.log(JSON.stringify(per));
}

/** `prompt-stats --in FILE[,FILE...]` (leg pg1): the prefix's budgets and the rendered contexts' sizes and new lines. */
async function cmdPromptStats(ev, opt) {
  if (typeof opt.in !== "string") fail("--in FILE[,FILE...] is required");
  const prefix = ev.choicePrefix(ev.toolCatalogue(ev.COACH_TOOLS), ev.EVAL_CARDS);
  const [tools, cards = ""] = prefix.split("\n\nCards:");
  console.log(`prefix ${ev.estimateTokens(prefix)} of ${ev.CHOICE_PREFIX_TOKENS} (tools and format ${ev.estimateTokens(tools)} of ${ev.CHOICE_TOOLS_TOKENS}, cards ${ev.estimateTokens(cards)} of ${ev.CHOICE_CARDS_TOKENS})`);
  const records = opt.in.split(",").flatMap((f) => readJsonl(f));
  const packs = new Map();
  const sizes = [];
  const lines = {};
  for (const r of records) {
    if (!packs.has(r.language)) packs.set(r.language, loadPacks(ev, r.language));
    const prompt = ev.renderRecord(r, packs.get(r.language)).prompt;
    const context = prompt.slice(prompt.lastIndexOf("<|im_start|>user\n") + 17, prompt.lastIndexOf("\n\nQuestion: "));
    sizes.push(ev.estimateTokens(context));
    for (const l of context.split("\n")) {
      const head = l.split(":")[0];
      if (/these words name|Jam loaded/.test(head)) lines[head] = (lines[head] ?? 0) + 1;
    }
    if (context.includes("Jam loaded: none")) lines["Jam loaded: none"] = (lines["Jam loaded: none"] ?? 0) + 1;
    // A list cut for room (choiceContext leaves out what does not fit, the last lines first).
    for (const list of ["Followed Paths", "Jams", "Presets"]) {
      if (context.includes(`\n${list}: `)) continue;
      lines[`${list} cut`] = (lines[`${list} cut`] ?? 0) + 1;
      // A record that needs the list it lost cannot be read: named, so the next leg can see it.
      if (/jam|preset|finisher|focus|follow/.test(r.intent)) lines[`${list} cut on ${r.intent}`] = (lines[`${list} cut on ${r.intent}`] ?? 0) + 1;
    }
  }
  sizes.sort((a, b) => a - b);
  const at = (q) => sizes[Math.min(sizes.length - 1, Math.floor(q * sizes.length))];
  console.log(`contexts ${sizes.length}: median ${at(0.5)}, p99 ${at(0.99)}, max ${sizes[sizes.length - 1]} of ${ev.CHOICE_CONTEXT_TOKENS}`);
  console.log(`lines ${JSON.stringify(lines)}`);
}

async function cmdSample(ev, opt) {
  if (typeof opt.lang !== "string" || typeof opt.out !== "string") fail("--lang L[,L...] and --out FILE|DIR are required");
  const langs = opt.lang === "all" ? [...ev.EVAL_LANGUAGES] : opt.lang.split(",");
  if (langs.length > 1) {
    mkdirSync(opt.out, { recursive: true });
    for (const lng of langs) sampleOne(opt, lng, path.join(opt.out, `${lng}.jsonl`), ev);
  } else sampleOne(opt, langs[0], opt.out, ev);
}

function sampleOne(opt, lang, out, ev) {
  const n = Number(opt.n) || 50;
  const records = [...readJsonl(path.join(trainDir, "train.jsonl")), ...readJsonl(path.join(trainDir, "validation.jsonl"))].filter((r) => r.language === lang);
  // Spread over the kinds: an even share of each, the rest at random, seeded.
  let s = Number(opt.seed) || 7;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const byKind = new Map();
  for (const r of records) byKind.set(r.kind, [...(byKind.get(r.kind) ?? []), r]);
  const picked = [];
  const per = Math.ceil(n / byKind.size);
  for (const list of byKind.values()) {
    const copy = [...list];
    for (let i = 0; i < per && copy.length; i++) picked.push(copy.splice(Math.floor(rnd() * copy.length), 1)[0]);
  }
  // --blind (leg c3d2bd): what a second reader needs to answer, without the answer.
  if (opt.blind) {
    // --context (leg pg1): the context lines exactly as the model reads them, instead of the raw situation.
    const paths = opt.context ? loadPacks(ev, lang) : null;
    const contextOf = (r) => {
      const prompt = ev.renderRecord(r, paths).prompt;
      return prompt.slice(prompt.lastIndexOf("<|im_start|>user\n") + 17, prompt.lastIndexOf("\n\nQuestion: "));
    };
    const blind = picked.slice(0, n).map((r) =>
      opt.context
        ? { id: r.id, text: r.text, toolsShown: r.tools, context: contextOf(r) }
        : {
            id: r.id,
            text: r.text,
            situation: r.situation,
            toolsShown: r.tools,
            ...(r.world ? { jams: r.world.jams, presets: r.world.presets, ...(r.world.jamOnScreen ? { jamOpen: r.world.jamOnScreen } : {}) } : {}),
          },
    );
    writeJsonl(out, blind);
    console.log(`${lang}: sampled ${blind.length} of ${records.length} (blind)`);
    return;
  }
  const rows = picked.slice(0, n).map((r) => ({
    id: r.id,
    wording: r.wording,
    text: r.text,
    where: `${r.situation.view}${r.situation.phase ? ` (${r.situation.phase})` : ""}`,
    expect: r.expect,
    ...(r.call ? { call: r.call } : {}),
    tags: r.tags,
  }));
  writeJsonl(out, rows);
  console.log(`${lang}: sampled ${rows.length} of ${records.length}`);
}

const opt = args(process.argv.slice(2));
const commands = { generate: cmdGenerate, render: cmdRender, sample: cmdSample, stats: cmdStats, "blind-compare": cmdBlindCompare, "check-wordings": cmdCheckWordings, "named-check": cmdNamedCheck, "prompt-stats": cmdPromptStats };
if (!commands[opt._[0]]) fail(`usage: coach-train.mjs <${Object.keys(commands).join("|")}> ...`);
const ev = await loadTrain();
await commands[opt._[0]](ev, opt);
