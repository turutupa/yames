/**
 * The time each Session counted, recorded as it ended (w3-attempt-recap).
 *
 * Progress reads a Session's time from the Takes it saved, and much of a
 * Session saves none: a warm-up or a timed block (metronome, jam, drill), a
 * practice try (a Take stopped before its end, w3-attempt design §1), the
 * time after the last Take. So the Session writes what it counted
 * (`countedSessionMs`, the number its recap shows) here, keyed like
 * `sessionKeyOf` ("s<startedAt>"), and Progress takes the larger of that and
 * its Takes-derived number (`sessionSecondsWithRecorded`), and counts a
 * recorded Session that saved no Take at all.
 *
 * A small map in `localStorage`, modelled on `chosenTempo.ts`: read leniently,
 * the newest `MAX_RECORDED_SESSIONS` kept, a missing or refused storage
 * losing the record and never the Session. No Rust, no SQLite.
 */
import type { PathTakeRow } from "../ipc";
import type { PathDoc } from "../paths/format";
import { sessionKeyOf } from "./progress";
import { SESSION_CAP_MS } from "./sessionSpan";

export const SESSION_TIMES_KEY = "session.countedTimes";
/** Sessions kept: a year and more of daily practice. */
export const MAX_RECORDED_SESSIONS = 500;

export type RecordedSession = {
  /** `sessionKeyOf`'s key: "s" and the Session's `startedAt`. */
  key: string;
  start: number;
  end: number;
  countedMs: number;
};

/** The key a Session started at `startedAt` is known by: the same as `sessionKeyOf`'s. */
export function sessionKeyAt(startedAt: number): string {
  return `s${startedAt}`;
}

/** A stored list, read leniently: anything that is not a whole entry is left out. */
export function readRecordedSessions(saved: unknown): RecordedSession[] {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return [];
  const out: RecordedSession[] = [];
  for (const [key, entry] of Object.entries(saved as Record<string, unknown>)) {
    if (!entry || typeof entry !== "object") continue;
    const { start, end, countedMs } = entry as Record<string, unknown>;
    if (typeof start !== "number" || !Number.isFinite(start) || key !== sessionKeyAt(start)) continue;
    if (typeof end !== "number" || !Number.isFinite(end)) continue;
    if (typeof countedMs !== "number" || !Number.isFinite(countedMs) || countedMs < 0) continue;
    out.push({ key, start, end, countedMs: Math.min(SESSION_CAP_MS, countedMs) });
  }
  return out.sort((a, b) => a.start - b.start);
}

export type SessionLogStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): SessionLogStorage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

/** Every recorded Session, oldest first. */
export function loadRecordedSessions(storage: SessionLogStorage | null = defaultStorage()): RecordedSession[] {
  if (!storage) return [];
  try {
    const text = storage.getItem(SESSION_TIMES_KEY);
    return text ? readRecordedSessions(JSON.parse(text)) : [];
  } catch {
    return [];
  }
}

/** Record (or update) one Session; the newest `MAX_RECORDED_SESSIONS` are kept. */
export function saveRecordedSession(
  record: Omit<RecordedSession, "key">,
  storage: SessionLogStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  const key = sessionKeyAt(record.start);
  const kept = loadRecordedSessions(storage).filter((r) => r.key !== key);
  kept.push({ key, ...record });
  kept.sort((a, b) => a.start - b.start);
  const out: Record<string, Omit<RecordedSession, "key">> = {};
  for (const r of kept.slice(-MAX_RECORDED_SESSIONS)) out[r.key] = { start: r.start, end: r.end, countedMs: r.countedMs };
  try {
    storage.setItem(SESSION_TIMES_KEY, JSON.stringify(out));
  } catch {
    // A full or refused storage loses the record, never the Session.
  }
}

/** Seconds the Session `key` recorded, or null when it recorded none. */
export function recordedSessionSeconds(
  key: string,
  storage: SessionLogStorage | null = defaultStorage(),
): number | null {
  const found = loadRecordedSessions(storage).find((r) => r.key === key);
  return found ? found.countedMs / 1000 : null;
}

/** The recorded Sessions that started in [from, to), oldest first. */
export function recordedSessionsBetween(
  from: number,
  to: number,
  storage: SessionLogStorage | null = defaultStorage(),
): RecordedSession[] {
  return loadRecordedSessions(storage).filter((r) => r.start >= from && r.start < to);
}

/**
 * Time in Sessions with the recorded Sessions in it (Progress, after w3-sizes).
 * `derive` is w3-sizes' `sessionSecondsFrom`: per Session of `takes`, the
 * larger of what it recorded and what its Takes derive, capped; a Session
 * that recorded nothing, its Takes' number as before; and every recorded
 * Session in `recorded` that saved no Take, what it recorded. `recorded` is
 * the range's (`recordedSessionsBetween`), so a week counts its own.
 */
export function sessionSecondsWithRecorded(
  takes: readonly PathTakeRow[],
  paths: readonly PathDoc[],
  recorded: readonly RecordedSession[],
  derive: (takes: readonly PathTakeRow[], paths: readonly PathDoc[]) => number,
): number {
  const bySession = new Map<string, PathTakeRow[]>();
  for (const take of takes) {
    const key = sessionKeyOf(take);
    const list = bySession.get(key);
    if (list) list.push(take);
    else bySession.set(key, [take]);
  }
  const byKey = new Map(recorded.map((r) => [r.key, r.countedMs / 1000]));
  const capS = SESSION_CAP_MS / 1000;
  let total = 0;
  for (const [key, list] of bySession) {
    const derived = derive(list, paths);
    const rec = byKey.get(key);
    total += rec === undefined ? derived : Math.min(capS, Math.max(rec, derived));
  }
  for (const [key, seconds] of byKey) if (!bySession.has(key)) total += Math.min(capS, seconds);
  return total;
}

/** The Sessions counted: those with a Take, and the recorded ones without. */
export function sessionCountWithRecorded(takes: readonly PathTakeRow[], recorded: readonly RecordedSession[]): number {
  const keys = new Set(takes.map(sessionKeyOf));
  for (const r of recorded) keys.add(r.key);
  return keys.size;
}
