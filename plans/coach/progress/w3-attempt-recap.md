# w3-attempt-recap: the recap's minutes are the minutes Progress counts

Branch `w3-attempt-recap` (off `w3-attempt`). No Rust, no SQLite.

## The rule (one calculation, `src/session/sessionSpan.ts`)

A Session counts its stretches of playing (every Take with its count-in and
scoring, every practice try, every timed step from Start to pause or end,
loops; never a demo, which is not practice (P2-11), though it may sit in a
counted gap like any pause), plus the gaps between them of up to 15 min, the
lead-in from Start of up to 15 min, and the tail from the last stretch to the
Session's end (recap shown, or Exit) of up to 15 min. Each of those is all or
nothing: a 40-minute idle before Exit adds nothing. Never less than the
stretches themselves, never more than 3 h. No stretch at all: 0.
`SESSION_GAP_MS`, `SESSION_LEAD_MS`, `SESSION_CAP_MS` have w3-sizes' names
and values; `SESSION_TAIL_MS` is new (15 min).

The file is `sessionSpan.ts`, not `sessionTime.ts`: w3-sizes already adds a
`src/session/sessionTime.ts` (the "86 min" formatter), and the same name
would be an add/add conflict at the merge.

## Recorded (`src/session/sessionLog.ts`)

`localStorage["session.countedTimes"]`: `{ "s<startedAt>": { start, end, countedMs } }`,
the newest 500, read leniently, a missing or refusing storage loses the
record and never the Session. `useSessionRun` keeps the stretches in a ref
(edges of `run.phase` / `paused` / `ended`; nothing per
beat, nothing in the audio path) and writes the record: at the recap (end =
the recap's clock), on Exit or walking away mid-Session (end = now), after
every stretch that ends (so a crash loses only the tail) and on `pagehide`.
"5 more minutes" starts a new Session (new `startedAt`, new key), so it gets
its own record; the first one is final at its recap.

The recap's "Played N min" is now `session.countedMs` (= the record), rounded
as w3-sizes' `shownMinutes` rounds (`Math.round`; "<1" for a few seconds).
It used to be the wall clock since Start less demo time, `Math.max(1, …)`.

## Which stretches save no Take row (why Progress needs the record)

- Practice try (a Take the player stops): `useSessionRun.ts` falling edge,
  "A practice try: nothing scored, saved or counted" (`takeAbandoned`, l.1500).
- Timed steps (warm-up = `kind: "metronome"`, `planner.ts:775`; jam; drill):
  `runner.ts:634` `timedStart`; no `savePathTake` anywhere on the timed path
  (the only Take saves are `useSessionRun.ts` ungraded Take l.1624 and graded l.1777).
- Loops and demos: no row.
- An ungraded Take played to its end DOES save a row (verdict "ungraded").

## The Progress side (applied on w3-attempt after the w3-sizes merge)

`sessionSecondsWithRecorded(takes, paths, recorded, sessionSecondsFrom)`:
per Session of the Takes, max(recorded, Takes-derived) capped at 3 h, the
Takes' number when nothing was recorded, plus every recorded Session with no
Take. `sessionCountWithRecorded` counts those Sessions too. Tested in
`src/session/sessionLog.test.ts` with a stand-in `derive`.

Apply on top of the w3-sizes merge with `git apply -p1` (paths `src/...`):

```diff
--- a/src/containers/session/ProgressView.tsx
+++ b/src/containers/session/ProgressView.tsx
@@ -17,6 +17,7 @@
 import { bestRunShownOf, cleanTempoNeedOf, playedNoCleanLine } from "./playedLine";
 import { findExercise } from "../../session/packs";
 import { totalsFrom } from "../../session/totals";
+import { loadRecordedSessions } from "../../session/sessionLog";
 import { formatSessionTime, readsInHours, sessionTimeParts } from "../../session/sessionTime";
 import type { SessionRun } from "./hooks/useSessionRun";
 import { useNeck3d } from "./hooks/useNeck";
@@ -328,7 +329,8 @@
   const neck3d = useNeck3d();
   const takes = session.progress.takes;
   const groups = useMemo(() => groupsFrom(takes, session.paths), [takes, session.paths]);
-  const totals = useMemo(() => totalsFrom(takes, session.paths), [takes, session.paths]);
+  // Read again when the Takes change (a Session ending saves its record first).
+  const totals = useMemo(() => totalsFrom(takes, session.paths, loadRecordedSessions()), [takes, session.paths]);
 
   return (
     <div className="session-page session-progress-page" data-testid="progress" data-neck3d={neck3d}>
--- a/src/session/totals.ts
+++ b/src/session/totals.ts
@@ -10,6 +10,11 @@
 import { barLengthTicks } from "../paths/format";
 import { sessionKeyOf } from "./progress";
 import { findExercise } from "./packs";
+import { SESSION_CAP_MS, SESSION_GAP_MS, SESSION_LEAD_MS } from "./sessionSpan";
+import type { RecordedSession } from "./sessionLog";
+import { sessionCountWithRecorded, sessionSecondsWithRecorded } from "./sessionLog";
+
+export { SESSION_CAP_MS, SESSION_GAP_MS, SESSION_LEAD_MS };
 
 /** A Take's own length in seconds, from its bars, its meter and its tempo (0 without a tempo). */
 export function takeSeconds(take: PathTakeRow, paths: readonly PathDoc[]): number {
@@ -36,11 +41,10 @@
  * Session counts at least its Takes' own length and at most `SESSION_CAP_MS`.
  * Older rows without a Session tag are grouped by day, with no lead-in. It
  * undercounts rather than overcounts: the time after the last Take (a jam
- * finisher, a drill block) leaves no row.
+ * finisher, a drill block) leaves no row. A Session that recorded its time
+ * as it ended (`sessionLog.ts`, w3-attempt-recap) counts the larger of the
+ * two (`totalsFrom`'s `recorded`). The constants are `sessionSpan.ts`'s.
  */
-export const SESSION_GAP_MS = 15 * 60_000;
-export const SESSION_LEAD_MS = 15 * 60_000;
-export const SESSION_CAP_MS = 3 * 3_600_000;
 /** The count-in a Take's `startedAt` is taken before (`TAKE_COUNT_IN_BARS` in take.ts). */
 export const COUNT_IN_BARS = 1;
 
@@ -88,11 +92,16 @@
  * so a warm-up or a pause is not counted: played, not "spent in the app".
  * Session minutes (`sessionSecondsFrom`) are the time spent in Sessions.
  */
-export function totalsFrom(takes: readonly PathTakeRow[], paths: readonly PathDoc[]) {
+export function totalsFrom(
+  takes: readonly PathTakeRow[],
+  paths: readonly PathDoc[],
+  /** The recorded Sessions in the same range (`recordedSessionsBetween`): a Session with no Take row counts too. */
+  recorded: readonly RecordedSession[] = [],
+) {
   let seconds = 0;
   for (const take of takes) seconds += takeSeconds(take, paths);
-  const sessions = new Set(takes.map(sessionKeyOf)).size;
-  const sessionSeconds = sessionSecondsFrom(takes, paths);
+  const sessions = sessionCountWithRecorded(takes, recorded);
+  const sessionSeconds = sessionSecondsWithRecorded(takes, paths, recorded, sessionSecondsFrom);
   // No count of days in a row (DESIGN; e2e finding 7, owner 2026-11-22): a
   // number that a missed day resets punishes the day, not the playing. The row
   // says what was played: minutes, Sessions and Takes.
@@ -175,9 +184,11 @@
   takes: readonly PathTakeRow[],
   paths: readonly PathDoc[],
   span: { start: number; end: number },
+  recorded: readonly RecordedSession[],
 ): WeekTotals {
   const inside = takes.filter((t) => t.startedAt >= span.start && t.startedAt < span.end);
-  const { minutes, seconds, sessionMinutes, sessionSeconds, sessions } = totalsFrom(inside, paths);
+  const recordedIn = recorded.filter((r) => r.start >= span.start && r.start < span.end);
+  const { minutes, seconds, sessionMinutes, sessionSeconds, sessions } = totalsFrom(inside, paths, recordedIn);
   return { ...span, sessions, minutes, seconds, sessionMinutes, sessionSeconds, takes: inside.length };
 }
 
@@ -192,6 +203,8 @@
   paths: readonly PathDoc[],
   now: number,
   weekStart: Weekday,
+  /** Every recorded Session (`loadRecordedSessions()`); each week takes those that started in it. */
+  recorded: readonly RecordedSession[] = [],
 ): { thisWeek: WeekTotals; lastWeek: WeekTotals } {
   const span = weekAround(now, weekStart);
   const d = new Date(span.start);
@@ -199,5 +212,5 @@
     start: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7).getTime(),
     end: span.start,
   };
-  return { thisWeek: totalsIn(takes, paths, span), lastWeek: totalsIn(takes, paths, before) };
+  return { thisWeek: totalsIn(takes, paths, span, recorded), lastWeek: totalsIn(takes, paths, before, recorded) };
 }
```

Notes for the relay:
- `totals.ts` then re-exports the constants from `sessionSpan.ts` (one source).
- `weekly.ts` `lookBack` calls `weekTotals(takes, paths, now, weekStart)`
  without `recorded`: the look-back's minutes and its 3-Session threshold
  stay Takes-only. Passing `loadRecordedSessions()` there is one argument
  (and `LookBackInput` would need it, as `lookBack` is pure); an owner call,
  since recorded-only Sessions would then count toward the threshold.
- `ProgressView`'s memo re-reads the record when `takes` change; a
  recorded-only Session shows on the next mount of Progress (it is a fresh
  mount after a Session ends).
