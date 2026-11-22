/**
 * The prose set's run (leg c3c, DESIGN C3c): `evals/coach/prose/en.jsonl`,
 * forty technique and practice questions, each sent as one prose request;
 * the report says, per model, how many were answered and shown, rejected by
 * the guard (by reason), truncated, timed out, and the median and slowest
 * tenth of the times. The gate, zero guard violations in what would be shown,
 * is true by construction (only `proseOk`'s text is shown); the report checks
 * it again on the shown texts, independently of the guard's own code path.
 */
import { deniedWord, proseOk, wordsOffList } from "../proseGuard";
import { PROSE_VOCABULARY } from "../proseVocabulary";

/** c3cd: the allow-list's size and every word on it a deny list refuses (must be none; the vocabulary test holds it). */
export function proseVocabularyCheck(): { size: number; denied: Array<[string, string]> } {
  const denied: Array<[string, string]> = [];
  for (const w of PROSE_VOCABULARY) {
    const why = deniedWord(w);
    if (why) denied.push([w, why]);
  }
  return { size: PROSE_VOCABULARY.size, denied };
}
import { prosePrefix, proseContext } from "./prosePrompt";
import { PROSE_GRAMMAR } from "./proseGrammar";

export type ProseItem = { id: string; lang: string; text: string; tags: string[] };

export function parseProseSet(raw: string): ProseItem[] {
  const out: ProseItem[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const v = JSON.parse(line) as Partial<ProseItem>;
    if (typeof v.id !== "string" || typeof v.text !== "string" || v.lang !== "en") throw new Error(`prose set: bad line ${line.slice(0, 60)}`);
    out.push({ id: v.id, lang: v.lang, text: v.text, tags: Array.isArray(v.tags) ? v.tags : [] });
  }
  return out;
}

/** One request as the Rust `coach-eval` bin reads it (the app's `proseRequest`, with the item's id). */
export function proseRequestFor(item: ProseItem, generationId: number, deadlineMs: number) {
  return { id: item.id, generationId, mode: "prose" as const, prefix: prosePrefix(), context: proseContext(null), question: item.text.trim(), grammar: PROSE_GRAMMAR, deadlineMs };
}

export type ProseOutcome = { id: string; status: string; text?: string; totalMs?: number };

export type ProseRow = { id: string; status: string; shown: string | null; why: string | null; ms: number | null };

export type ProseReport = {
  items: number;
  shown: number;
  rejected: Record<string, number>;
  truncated: number;
  timedOut: number;
  other: Record<string, number>;
  medianMs: number | null;
  p90Ms: number | null;
  /** Shown texts that a second, separate check finds a digit, a lone note letter or "tun" in. Must be 0. */
  violations: number;
  /** c3cd: the words not on the allow-list in the answers it refused, with how many answers had each. */
  offList: Record<string, number>;
  rows: ProseRow[];
};

/** c3cd: per word not on the allow-list, how many of `texts` contain it, most first. */
export function offListCounts(texts: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of texts) for (const w of wordsOffList(t)) counts[w] = (counts[w] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

export type ProseTryRow = { line: string; shown: boolean; why: string | null; offList: string[] };

/**
 * c3cd, for a reader trying the guard: each non-empty line of `raw` is one
 * candidate answer; says shown or refused, the reason, and the words not on
 * the allow-list (listed even when an earlier check refused the line).
 */
export function proseTryLines(raw: string): ProseTryRow[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((line) => {
      const v = proseOk(line);
      return { line, shown: v.ok, why: v.ok ? null : v.why, offList: wordsOffList(line) };
    });
}

const quantile = (sorted: number[], q: number): number | null => (sorted.length === 0 ? null : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]);

/** A separate, cruder check of a shown text: never the guard's own code. */
function crudeViolation(text: string): boolean {
  return /\p{Nd}/u.test(text) || /(?:^|\s)[B-G](?:[#♯♭b]|m)?(?=[\s.,;:!?]|$)/u.test(text) || /tun(e|ing)/i.test(text) || /\bthe bar\b/i.test(text) || /\b(?:you|your|yours|I|me|my|we|us|our)\b/i.test(text) || /\?/.test(text);
}

export function proseReport(items: readonly ProseItem[], outcomes: ReadonlyMap<string, ProseOutcome>): ProseReport {
  const report: ProseReport = { items: items.length, shown: 0, rejected: {}, truncated: 0, timedOut: 0, other: {}, medianMs: null, p90Ms: null, violations: 0, offList: {}, rows: [] };
  const times: number[] = [];
  const refusedForWords: string[] = [];
  for (const item of items) {
    const o = outcomes.get(item.id) ?? { id: item.id, status: "missing" };
    const ms = typeof o.totalMs === "number" ? o.totalMs : null;
    if (ms !== null) times.push(ms);
    let shown: string | null = null;
    let why: string | null = null;
    if (o.status === "answered") {
      const v = proseOk(o.text);
      if (v.ok) {
        shown = v.text;
        report.shown++;
        if (crudeViolation(shown)) report.violations++;
      } else {
        why = v.why;
        report.rejected[v.why] = (report.rejected[v.why] ?? 0) + 1;
        if (v.why === "vocabulary") refusedForWords.push(o.text ?? "");
      }
    } else if (o.status === "truncated") report.truncated++;
    else if (o.status === "timedOut") report.timedOut++;
    else report.other[o.status] = (report.other[o.status] ?? 0) + 1;
    report.rows.push({ id: item.id, status: o.status, shown, why, ms });
  }
  report.offList = offListCounts(refusedForWords);
  times.sort((a, b) => a - b);
  report.medianMs = quantile(times, 0.5);
  report.p90Ms = quantile(times, 0.9);
  return report;
}

export function proseMarkdown(title: string, note: string, r: ProseReport): string {
  const kv = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k} ${v}`).join(", ") || "none";
  return [
    `# ${title}`,
    "",
    note,
    "",
    "| items | shown | rejected by the guard | truncated | timed out | other | median ms | slowest tenth from ms | violations in what is shown |",
    "|---|---|---|---|---|---|---|---|---|",
    `| ${r.items} | ${r.shown} | ${Object.values(r.rejected).reduce((a, b) => a + b, 0)} (${kv(r.rejected)}) | ${r.truncated} | ${r.timedOut} | ${kv(r.other)} | ${r.medianMs ?? "-"} | ${r.p90Ms ?? "-"} | ${r.violations} |`,
    "",
    "Per item (status, the guard's reason; the questions are held out and not quoted, the shown answers are, for reading):",
    "",
    ...r.rows.map((x) => `- ${x.id}: ${x.status}${x.why ? ` (${x.why})` : ""}${x.shown ? ` shown: ${x.shown}` : ""}${x.ms !== null ? `, ${x.ms} ms` : ""}`),
    "",
    `Words not on the allow-list in the answers refused for them (answers per word): ${kv(r.offList)}`,
    "",
  ].join("\n");
}
