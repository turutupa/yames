import { describe, expect, it } from "vitest";
import type { PathTakeRow } from "../ipc";
import { SESSION_CAP_MS } from "./sessionSpan";
import {
  MAX_RECORDED_SESSIONS,
  SESSION_TIMES_KEY,
  loadRecordedSessions,
  readRecordedSessions,
  recordedSessionSeconds,
  recordedSessionsBetween,
  saveRecordedSession,
  sessionCountWithRecorded,
  sessionKeyAt,
  sessionSecondsWithRecorded,
} from "./sessionLog";
import { sessionKeyOf } from "./progress";
import { ALT, take } from "./testKit";

function memory() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

const EX = ALT.steps[0].exercises[0].id;
const S1 = 1_760_000_000_000;
const S2 = S1 + 86_400_000;

describe("the Session time store", () => {
  it("is keyed as sessionKeyOf keys a Take of the same Session", () => {
    const row = take(EX, { startedAt: S1 + 5000, facts: { session: S1 } });
    expect(sessionKeyAt(S1)).toBe(sessionKeyOf(row));
  });

  it("records, updates in place and reads back", () => {
    const s = memory();
    saveRecordedSession({ start: S1, end: S1 + 60_000, countedMs: 60_000 }, s);
    saveRecordedSession({ start: S1, end: S1 + 120_000, countedMs: 120_000 }, s);
    expect(loadRecordedSessions(s)).toEqual([{ key: `s${S1}`, start: S1, end: S1 + 120_000, countedMs: 120_000 }]);
    expect(recordedSessionSeconds(`s${S1}`, s)).toBe(120);
    expect(recordedSessionSeconds(`s${S2}`, s)).toBeNull();
  });

  it("keeps the newest 500 Sessions", () => {
    const s = memory();
    for (let i = 0; i < MAX_RECORDED_SESSIONS + 3; i++) saveRecordedSession({ start: S1 + i, end: S1 + i + 1, countedMs: 1 }, s);
    const all = loadRecordedSessions(s);
    expect(all).toHaveLength(MAX_RECORDED_SESSIONS);
    expect(all[0].start).toBe(S1 + 3);
  });

  it("survives no storage, a refused one and junk", () => {
    expect(loadRecordedSessions(null)).toEqual([]);
    expect(() => saveRecordedSession({ start: S1, end: S1, countedMs: 1 }, null)).not.toThrow();
    const refusing = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
    expect(() => saveRecordedSession({ start: S1, end: S1, countedMs: 1 }, refusing)).not.toThrow();
    const s = memory();
    s.map.set(SESSION_TIMES_KEY, "{not json");
    expect(loadRecordedSessions(s)).toEqual([]);
    expect(readRecordedSessions({ x: { start: 1, end: 2, countedMs: 3 }, [`s${S1}`]: { start: S1, end: S1, countedMs: -1 } })).toEqual([]);
    expect(readRecordedSessions({ [`s${S1}`]: { start: S1, end: S1, countedMs: 9 * SESSION_CAP_MS } })[0].countedMs).toBe(SESSION_CAP_MS);
  });

  it("lists the Sessions that started in a range", () => {
    const s = memory();
    saveRecordedSession({ start: S1, end: S1 + 1, countedMs: 1 }, s);
    saveRecordedSession({ start: S2, end: S2 + 1, countedMs: 1 }, s);
    expect(recordedSessionsBetween(S1, S2, s).map((r) => r.start)).toEqual([S1]);
  });
});

describe("sessionSecondsWithRecorded: Progress with the recorded Sessions", () => {
  // A stand-in for w3-sizes' `sessionSecondsFrom`: one minute a Take.
  const derive = (takes: readonly PathTakeRow[]) => takes.length * 60;
  const t1 = take(EX, { startedAt: S1 + 60_000, facts: { session: S1 } });
  const t2 = take(EX, { startedAt: S1 + 120_000, facts: { session: S1 } });
  const rec = (start: number, countedMs: number) => ({ key: `s${start}`, start, end: start + countedMs, countedMs });

  it("a Session without a record counts its Takes, as before", () => {
    expect(sessionSecondsWithRecorded([t1, t2], [], [], derive)).toBe(120);
  });

  it("a recorded Session counts the larger of the two, capped", () => {
    expect(sessionSecondsWithRecorded([t1, t2], [], [rec(S1, 600_000)], derive)).toBe(600);
    expect(sessionSecondsWithRecorded([t1, t2], [], [rec(S1, 30_000)], derive)).toBe(120);
  });

  it("a recorded Session with no saved Take (warm-up and practice tries) counts", () => {
    expect(sessionSecondsWithRecorded([t1, t2], [], [rec(S1, 600_000), rec(S2, 360_000)], derive)).toBe(960);
    expect(sessionCountWithRecorded([t1, t2], [rec(S1, 600_000), rec(S2, 360_000)])).toBe(2);
  });
});
