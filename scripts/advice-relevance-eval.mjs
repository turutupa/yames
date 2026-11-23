#!/usr/bin/env node
// The advice relevance check's eval (leg adv9b).
//
//   node scripts/advice-relevance-eval.mjs items --out DIR --sets en,en-2 [--forced en-4,en-6]
//   node scripts/advice-relevance-eval.mjs run   --out DIR --bin PATH --gguf FILE --sets ... [--forced ...]
//                                                [--with-answer] [--deadline-ms MS] [--cache-rounds N]
//                                                [--variants [--triage-title T]]   (adv15a: see `prepare`)
//   node scripts/advice-relevance-eval.mjs score --out DIR [--deadline-ms MS]
//
// `items` runs every question of the named fixtures
// (src/coach/ask/advice/fixtures/<set>.json) through the lookup at this head
// with the switch forced on, and writes items.json and requests.jsonl (one
// relevance request per question that got an entry). `run` does that, then runs
// the Rust bin `coach-eval` (built with an LLM feature) over the requests and
// scores what came back: summary.md and results.json. `--cache-rounds N` adds
// N rounds of choice and relevance requests interleaved (cache-summary.json):
// what a choice turn costs right after a relevance turn, and the reverse.
// `--forced` sets (development near misses only) add each near miss paired
// with the entry the ranking puts first with no floor, gate or guard.
// Every file goes to `--out`; there is no default folder.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixturesDir = path.join(root, "src/coach/ask/advice/fixtures");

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

// Vite's `import.meta.glob` written out for esbuild: eager globs as static imports, lazy ones as
// dynamic imports (the advice words are a lazy glob, and the lookup needs them loaded).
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
        const importDefault = /import:\s*"default"/.test(opts);
        const patterns = JSON.parse(pats.startsWith("[") ? pats : `[${pats}]`);
        const keep = new Set();
        for (const p of patterns.filter((p) => !p.startsWith("!"))) for (const f of expandGlob(dir, p)) keep.add(f);
        for (const p of patterns.filter((p) => p.startsWith("!"))) for (const f of expandGlob(dir, p.slice(1))) keep.delete(f);
        const entries = [...keep].sort().map((file) => {
          if (!eager) return `${JSON.stringify(file)}: () => import(${JSON.stringify(file)})${importDefault ? ".then((m) => m.default)" : ""}`;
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
  const dir = mkdtempSync(path.join(tmpdir(), "yames-advice-relevance-"));
  const outfile = path.join(dir, "eval.mjs");
  await build({
    // The eval and the switch's test seam in one bundle (one module instance): the script turns the
    // switch on itself, so nothing under src/ but tests and the shot harness names the seam.
    stdin: {
      contents: 'export * from "./src/coach/ask/advice/relevanceEval.ts";\nexport { __setAdviceOfferedForTests } from "./src/coach/ask/advice/advice.ts";\nexport { __setSymptomRouteForTests, __setSymptomGateForTests } from "./src/coach/ask/advice/lookup.ts";\n',
      resolveDir: root,
      sourcefile: "advice-relevance-entry.ts",
      loader: "ts",
    },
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
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith("--")) {
      out._.push(a);
      continue;
    }
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function fail(message) {
  console.error(`advice-relevance-eval: ${message}`);
  process.exit(2);
}

const list = (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
const readJsonl = (file) => readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const writeJsonl = (file, rows) => writeFileSync(file, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");

async function prepare(ev, opt) {
  if (typeof opt.out !== "string") fail("--out DIR is required");
  mkdirSync(opt.out, { recursive: true });
  const forced = new Set(list(opt.forced));
  const names = [...new Set([...list(opt.sets), ...forced])];
  if (names.length === 0) fail("--sets is required");
  const sets = names.map((name) => ({ name, fixture: JSON.parse(readFileSync(path.join(fixturesDir, `${name}.json`), "utf8")), forced: forced.has(name) }));
  ev.__setAdviceOfferedForTests(true);
  // adv12: `--symptom-route off` measures the lookup as it was before the triage route.
  if (opt["symptom-route"] === "off" || opt["symptom-route"] === "triage") ev.__setSymptomRouteForTests(opt["symptom-route"]);
  else if (opt["symptom-route"] !== undefined) fail("--symptom-route is triage or off");
  // adv13: `--symptom-gate replace` measures adv12's gate (the triage entry instead of the caveat).
  if (opt["symptom-gate"] === "replace" || opt["symptom-gate"] === "caveat") ev.__setSymptomGateForTests(opt["symptom-gate"]);
  else if (opt["symptom-gate"] !== undefined) fail("--symptom-gate is caveat or replace");
  const file = await ev.loadEnglish();
  const items = ev.relevanceItems(sets, file);
  const deadlineMs = opt["deadline-ms"] !== undefined ? Number(opt["deadline-ms"]) : undefined;
  const requests = ev.relevanceRequests(items, file, { deadlineMs, withAnswer: opt["with-answer"] === true });
  writeFileSync(path.join(opt.out, "items.json"), JSON.stringify(items, null, 1));
  writeJsonl(path.join(opt.out, "requests.jsonl"), requests);
  // adv15a: the triage entry's candidates, as extra request files beside the app's own (requests.jsonl):
  // the triage items under the main prefix (the baseline), under the main prefix with another heading
  // (`--triage-title`, candidate (i)), and the fallback's triage check for every caveated item under
  // either prefix (candidate (iii)). Only the triage entry's requests differ between them.
  if (opt.variants === true) {
    const triageOnly = (rows) => rows.filter((r) => items.find((x) => x.id === r.id)?.found === "fretting.handsOrInstrument");
    writeJsonl(path.join(opt.out, "variant-main.jsonl"), triageOnly(ev.relevanceRequests(items, file, { deadlineMs, triage: "main" })));
    if (typeof opt["triage-title"] === "string") {
      writeJsonl(path.join(opt.out, "variant-title.jsonl"), triageOnly(ev.relevanceRequests(items, file, { deadlineMs, triage: "main", triageTitle: opt["triage-title"] })));
    }
    writeJsonl(path.join(opt.out, "fallback-own.jsonl"), ev.fallbackRequests(items, file, { deadlineMs }));
    writeJsonl(path.join(opt.out, "fallback-main.jsonl"), ev.fallbackRequests(items, file, { deadlineMs, triage: "main" }));
  }
  writeFileSync(path.join(opt.out, "run.json"), JSON.stringify({ routerCatalogueVersion: ev.routerCatalogueVersion(), sets: names, forced: [...forced], deadlineMs: requests[0]?.deadlineMs ?? null, withAnswer: opt["with-answer"] === true, prefix: requests[0]?.prefix ?? null, prefixes: [...new Set(requests.map((r) => r.prefix))] }, null, 1));
  console.error(`[relevance] ${items.length} items, ${requests.length} with an entry`);
  return { items, requests, file };
}

function runBin(opt, requestsFile, outcomesFile) {
  if (typeof opt.bin !== "string" || typeof opt.gguf !== "string") fail("--bin (the coach-eval binary) and --gguf are required");
  const run = spawnSync(opt.bin, ["--gguf", opt.gguf, "--requests", requestsFile, "--outcomes", outcomesFile], { stdio: ["ignore", "inherit", "inherit"] });
  if (run.status !== 0) fail(`the bin exited ${run.status}`);
}

function score(ev, opt) {
  const items = JSON.parse(readFileSync(path.join(opt.out, "items.json"), "utf8"));
  const meta = JSON.parse(readFileSync(path.join(opt.out, "run.json"), "utf8"));
  const outcomes = readJsonl(path.join(opt.out, "outcomes.jsonl"));
  const deadlineMs = opt["deadline-ms"] !== undefined ? Number(opt["deadline-ms"]) : meta.deadlineMs;
  const result = ev.scoreRelevance(items, outcomes, deadlineMs);
  writeFileSync(path.join(opt.out, "results.json"), JSON.stringify(result, null, 1));
  writeFileSync(path.join(opt.out, "summary.md"), ev.scoreMarkdown(`relevance check: ${meta.sets.join(", ")}${meta.withAnswer ? " (heading and first sentence)" : ""}`, result));
  console.error(`[relevance] summary: ${path.join(opt.out, "summary.md")}`);
}

const commands = {
  async items(ev, opt) {
    await prepare(ev, opt);
  },
  async run(ev, opt) {
    await prepare(ev, opt);
    runBin(opt, path.join(opt.out, "requests.jsonl"), path.join(opt.out, "outcomes.jsonl"));
    score(ev, opt);
    const rounds = Number(opt["cache-rounds"] ?? 0);
    if (rounds > 0) {
      const cache = ev.cacheRequests(ev.appChoiceRequest(), rounds);
      writeJsonl(path.join(opt.out, "cache-requests.jsonl"), cache);
      runBin(opt, path.join(opt.out, "cache-requests.jsonl"), path.join(opt.out, "cache-outcomes.jsonl"));
      writeFileSync(path.join(opt.out, "cache-summary.json"), JSON.stringify(ev.scoreCache(readJsonl(path.join(opt.out, "cache-outcomes.jsonl"))), null, 1));
    }
  },
  async score(ev, opt) {
    if (typeof opt.out !== "string") fail("--out DIR is required");
    score(ev, opt);
  },
};

const opt = args(process.argv.slice(2));
const command = opt._[0];
if (!commands[command]) fail(`usage: advice-relevance-eval.mjs <${Object.keys(commands).join("|")}> --out DIR ...`);
const ev = await loadEval();
await commands[command](ev, opt);
