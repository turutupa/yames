/**
 * The relevance check's eval (leg adv9b), pure: what the lookup finds at this
 * head for every question of the advice fixtures, the check's request for
 * each entry found, and the score once the model has answered. Bundled and run
 * by `scripts/advice-relevance-eval.mjs`; nothing in the app imports it.
 *
 * "forced" items (development near-miss sets only) pair a near miss with the
 * entry the ranking puts first with no floor, no gate and no guard: the
 * hardest heading the lookup could have shown, so the prompt is developed on
 * more than the four dev near misses the lookup lets through.
 */
import type { CoachAskRequest } from "../../../ipc";
import { loadAdvice, type AdviceFile } from "./advice";
import { adviceFor, buildAdviceIndex, rankAdvice } from "./lookup";
import { COACH_TOOLS, toolCatalogue } from "../../tools/registry";
import { EVAL_CARDS } from "../evalCards";
import { choiceContext, choicePrefix } from "../choicePrompt";
import { choiceGrammar } from "../grammar";
import { readRelevanceText, relevanceRequest, RELEVANCE_DEADLINE_MS, RELEVANCE_GRAMMAR, RELEVANCE_PREFIX } from "./relevance";

export { routerCatalogueVersion } from "../routerModel";

export type FixtureFile ={ questions?: { q: string; expect: string[] }[]; none?: string[] };

export type EvalItem = {
  id: string;
  set: string;
  kind: "right" | "near" | "forced";
  q: string;
  expect: string[];
  found: string | null;
  title: string | null;
  /** adv13: the entry is shown under the instrument caveat. */
  caveat?: true;
};

/** The English words. The caller (the eval script, through its own bundle) turns the switch on first. */
export async function loadEnglish(): Promise<AdviceFile> {
  const file = await loadAdvice("en");
  if (!file) throw new Error("no English advice file");
  return file;
}

/** Every question of `sets` through the lookup at this head (the switch forced on). */
export function relevanceItems(sets: { name: string; fixture: FixtureFile; forced?: boolean }[], file: AdviceFile): EvalItem[] {
  const items: EvalItem[] = [];
  const index = buildAdviceIndex(file, "en");
  for (const { name, fixture, forced } of sets) {
    (fixture.questions ?? []).forEach((x, i) => {
      const hit = adviceFor(x.q, "en");
      items.push({ id: `${name}:q${i}`, set: name, kind: "right", q: x.q, expect: x.expect, found: hit?.id ?? null, title: hit?.title ?? null, ...(hit?.caveat ? { caveat: true as const } : {}) });
    });
    (fixture.none ?? []).forEach((q, i) => {
      const hit = adviceFor(q, "en");
      items.push({ id: `${name}:n${i}`, set: name, kind: "near", q, expect: [], found: hit?.id ?? null, title: hit?.title ?? null, ...(hit?.caveat ? { caveat: true as const } : {}) });
      if (forced) {
        const top = rankAdvice(q, index, null)[0];
        if (top) items.push({ id: `${name}:f${i}`, set: name, kind: "forced", q, expect: [], found: top.id, title: file.entries[top.id]?.title ?? null });
      }
    });
  }
  return items;
}

export type RequestJson = CoachAskRequest & { id: string };

/** One request per item that has an entry. */
export function relevanceRequests(items: EvalItem[], file: AdviceFile, opts: { deadlineMs?: number; withAnswer?: boolean } = {}): RequestJson[] {
  const out: RequestJson[] = [];
  let gen = 1;
  for (const item of items) {
    if (!item.found) continue;
    const entry = file.entries[item.found as keyof AdviceFile["entries"]];
    if (!entry) continue;
    out.push({ id: item.id, ...relevanceRequest(item.q, { title: entry.title, answer: entry.answer }, gen++, opts.deadlineMs ?? RELEVANCE_DEADLINE_MS, opts.withAnswer) });
  }
  return out;
}

/**
 * Choice and relevance requests interleaved, for what a choice turn costs
 * right after a relevance turn (the worker keeps one decoded prefix).
 * `choice` is a full choice request as the app builds it.
 */
export function cacheRequests(choice: CoachAskRequest, rounds: number): RequestJson[] {
  const check = (gen: number): CoachAskRequest => ({
    generationId: gen,
    mode: "choice",
    prefix: RELEVANCE_PREFIX,
    context: "Entry: How to practise chord changes",
    question: "how do i switch chords faster",
    grammar: RELEVANCE_GRAMMAR,
    deadlineMs: 8_000,
    catalogueVersion: null,
  });
  const out: RequestJson[] = [];
  let gen = 1;
  const add = (label: string, req: CoachAskRequest) => out.push({ ...req, generationId: gen, id: `${label}#${gen++}` });
  for (let r = 0; r < rounds; r += 1) {
    // choice → choice (cached), relevance (after a choice), relevance (cached), choice (after a relevance)
    add("choice-after-choice", choice);
    add("choice-after-choice", choice);
    add("check-after-choice", check(gen));
    add("check-after-check", check(gen));
    add("choice-after-check", choice);
  }
  // The first is cold whatever came before.
  out[0] = { ...out[0], id: `cold#${out[0].generationId}` };
  return out;
}

/** A choice request as the app builds it (`askChoicePrefix`'s prefix, every player tool possible), for the cache run. */
export function appChoiceRequest(question = "how do i switch chords faster"): CoachAskRequest {
  const catalogue = toolCatalogue(COACH_TOOLS);
  const names = catalogue.tools.map((t) => t.name);
  const possible: Record<string, boolean> = {};
  for (const name of names) possible[name] = true;
  return {
    generationId: 0,
    mode: "choice",
    prefix: choicePrefix(catalogue, EVAL_CARDS),
    context: choiceContext({ screen: "metronome", session: "none", grading: "on", possible: names }),
    question,
    grammar: choiceGrammar(catalogue, EVAL_CARDS, { possible }),
    deadlineMs: 8_000,
    catalogueVersion: null,
  };
}

type Outcome = { id: string; status: string; text?: string; totalMs?: number; promptMs?: number; prefixCached?: boolean; error?: string };

function quantile(sorted: number[], q: number): number | null {
  if (sorted.length === 0) return null;
  const at = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[at];
}

export type SetScore = {
  set: string;
  right: number;
  first: number;
  wrong: number;
  noEntry: number;
  firstLost: string[];
  wrongStopped: string[];
  wrongKept: string[];
  near: number;
  through: number;
  stopped: string[];
  left: string[];
  forced: number;
  forcedStopped: number;
  forcedLeft: string[];
};

export type Score = {
  sets: SetScore[];
  times: { n: number; median: number | null; p90: number | null; max: number | null; cached: number };
  statuses: Record<string, number>;
  unparsed: number;
  overDeadline: Record<string, number>;
  deadlineMs: number;
};

/** The table: per set, what the check keeps and stops; the time; the statuses. `deadlineMs` is the one the run used. */
export function scoreRelevance(items: EvalItem[], outcomes: Outcome[], deadlineMs: number): Score {
  const byId = new Map(outcomes.map((o) => [o.id, o]));
  const yes = (id: string) => {
    const o = byId.get(id);
    return !!o && o.status === "answered" && readRelevanceText(o.text) === "yes";
  };
  const sets = new Map<string, SetScore>();
  const of = (set: string): SetScore => {
    let s = sets.get(set);
    if (!s) {
      s = { set, right: 0, first: 0, wrong: 0, noEntry: 0, firstLost: [], wrongStopped: [], wrongKept: [], near: 0, through: 0, stopped: [], left: [], forced: 0, forcedStopped: 0, forcedLeft: [] };
      sets.set(set, s);
    }
    return s;
  };
  for (const item of items) {
    const s = of(item.set);
    const label = `"${item.q}" → ${item.title ?? item.found}`;
    if (item.kind === "right") {
      s.right += 1;
      if (!item.found) s.noEntry += 1;
      else if (item.expect.includes(item.found)) {
        s.first += 1;
        if (!yes(item.id)) s.firstLost.push(`${label} [${byId.get(item.id)?.status ?? "missing"}${byId.get(item.id)?.text ? ` ${byId.get(item.id)?.text}` : ""}]`);
      } else {
        s.wrong += 1;
        (yes(item.id) ? s.wrongKept : s.wrongStopped).push(label);
      }
    } else if (item.kind === "near") {
      s.near += 1;
      if (item.found) {
        s.through += 1;
        (yes(item.id) ? s.left : s.stopped).push(label);
      }
    } else {
      s.forced += 1;
      if (yes(item.id)) s.forcedLeft.push(label);
      else s.forcedStopped += 1;
    }
  }
  const answered = outcomes.filter((o) => typeof o.totalMs === "number");
  const ms = answered.map((o) => o.totalMs as number).sort((a, b) => a - b);
  const statuses: Record<string, number> = {};
  let unparsed = 0;
  for (const o of outcomes) {
    statuses[o.status] = (statuses[o.status] ?? 0) + 1;
    if (o.status === "answered" && readRelevanceText(o.text) === "none") unparsed += 1;
  }
  const overDeadline: Record<string, number> = {};
  for (const d of [500, 1000, 1500, 2000, 3000]) overDeadline[String(d)] = ms.filter((x) => x > d).length;
  return {
    sets: [...sets.values()],
    times: { n: ms.length, median: quantile(ms, 0.5), p90: quantile(ms, 0.9), max: ms.length ? ms[ms.length - 1] : null, cached: answered.filter((o) => o.prefixCached).length },
    statuses,
    unparsed,
    overDeadline,
    deadlineMs,
  };
}

/** The cache run: per label, the median prompt and total time and how many found the prefix cached. */
export function scoreCache(outcomes: Outcome[]): Record<string, { n: number; cached: number; promptMedian: number | null; totalMedian: number | null }> {
  const groups = new Map<string, Outcome[]>();
  for (const o of outcomes) {
    const label = o.id.split("#")[0];
    groups.set(label, [...(groups.get(label) ?? []), o]);
  }
  const out: Record<string, { n: number; cached: number; promptMedian: number | null; totalMedian: number | null }> = {};
  for (const [label, list] of groups) {
    const p = list.map((o) => o.promptMs ?? NaN).filter(Number.isFinite).sort((a, b) => a - b);
    const t = list.map((o) => o.totalMs ?? NaN).filter(Number.isFinite).sort((a, b) => a - b);
    out[label] = { n: list.length, cached: list.filter((o) => o.prefixCached).length, promptMedian: quantile(p, 0.5), totalMedian: quantile(t, 0.5) };
  }
  return out;
}

export function scoreMarkdown(label: string, score: Score): string {
  const lines: string[] = [`# ${label}`, "", `deadline ${score.deadlineMs} ms; statuses ${JSON.stringify(score.statuses)}; answered but neither word ${score.unparsed}`, ""];
  const t = score.times;
  lines.push(`time (answered and truncated): n ${t.n}, median ${t.median} ms, p90 ${t.p90} ms, max ${t.max} ms, prefix cached ${t.cached}`);
  lines.push(`over a deadline of (ms): ${JSON.stringify(score.overDeadline)}`, "");
  lines.push("| set | right: first / wrong / none | firsts lost | wrong stopped / kept | near: through | stopped | left | forced: stopped / n |", "|---|---|---|---|---|---|---|---|");
  for (const s of score.sets) {
    lines.push(
      `| ${s.set} | ${s.right ? `${s.first} / ${s.wrong} / ${s.noEntry} of ${s.right}` : "-"} | ${s.right ? s.firstLost.length : "-"} | ${s.right ? `${s.wrongStopped.length} / ${s.wrongKept.length}` : "-"} | ${s.near ? `${s.through} of ${s.near}` : "-"} | ${s.near ? s.stopped.length : "-"} | ${s.near ? s.left.length : "-"} | ${s.forced ? `${s.forcedStopped} / ${s.forced}` : "-"} |`,
    );
  }
  for (const s of score.sets) {
    const block = (name: string, list: string[]) => {
      if (list.length === 0) return;
      lines.push("", `## ${s.set}: ${name} (${list.length})`, ...list.map((x) => `- ${x}`));
    };
    block("firsts lost", s.firstLost);
    block("wrong stopped", s.wrongStopped);
    block("wrong kept", s.wrongKept);
    block("near misses stopped", s.stopped);
    block("near misses left", s.left);
    block("forced near misses left", s.forcedLeft);
  }
  return `${lines.join("\n")}\n`;
}
