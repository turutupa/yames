/**
 * What the coach says, from what was measured.
 *
 * Templates and nothing else (`BRIEF.md` rule 3): each sentence picks a key and
 * quotes values `grade.ts` and `planner.ts` computed. It returns a key and values
 * rather than a string, so the words live in the locale files, and so a test can
 * say exactly which sentence a Take earns.
 *
 * Never a claim about pick direction, the hands, tone or feel. `honesty` in the
 * test walks every English sentence under `session.coach` and `session.why` for
 * that, the same way `src/paths/honesty.ts` walks a pack.
 */
import type { Exercise, Subdivision } from "../paths/format";
import type { BarCheck, TakeGrade } from "./grade";
import type { Reason } from "./planner";
import type { TakeMeasures } from "./takeMeasures";

export type Line = { key: string; values: Record<string, string | number> };

/** The sentence for why a step is in today's Session. */
export function reasonLine(reason: Reason): Line {
  const { code, values } = reason;
  // A reason quotes a value only when one was measured, so these have a plain
  // sentence for a Take with nothing on record, and a metric of their own.
  if ((code === "belowBar" || code === "easing") && typeof values.value === "number") {
    return { key: `session.why.${code}.${metricKey(String(values.metric))}`, values };
  }
  if (code === "belowBar" || code === "easing") {
    return { key: `session.why.${code}.plain`, values };
  }
  if (code === "backEased" && values.clean === undefined) {
    return { key: "session.why.backEasedNoClean", values };
  }
  // A clean tempo is quoted only when the planner's ceiling is the one the app
  // shows (`quotableCleanTempoOf`, nf1c); without one, words with no number.
  if (code === "newFromSibling" && values.clean === undefined) {
    return { key: "session.why.newFromSiblingNoClean", values };
  }
  if (code === "passedKeepGoing" && values.bpm === undefined) {
    return { key: "session.why.passedKeepGoingNoClean", values };
  }
  // Rotation reasons: a variant per what was measured, never a guessed number.
  if (code === "focusTurn" && typeof values.days === "number") {
    return { key: "session.why.focusTurnAway", values };
  }
  if (code === "keepWarm" || code === "skippedToday") {
    const days = values.days;
    const suffix =
      typeof days !== "number" ? (code === "keepWarm" ? "New" : "Never") : days === 0 ? "Today" : days === 1 ? "Yesterday" : "";
    return { key: `session.why.${code}${suffix}`, values };
  }
  if (code === "reviewDue" && values.left !== undefined) return { key: "session.why.reviewDueLeft", values };
  if (code === "reviewDue" && values.slipped !== undefined) {
    return { key: "session.why.reviewDueSlipped", values };
  }
  if (code === "reviewDue" && values.bpm === undefined) return { key: "session.why.reviewDueNoClean", values };
  return { key: `session.why.${code}`, values };
}

/** The words for a metric, in `session.metric.*`. */
export function metricKey(metric: string): "even" | "heard" | "extras" | "accents" | "notes" {
  switch (metric) {
    case "notesHeard":
      return "heard";
    case "noteIdentity":
      return "notes";
    case "extraNotes":
      return "extras";
    case "accentPlacement":
      return "accents";
    default:
      return "even";
  }
}

/** A bar's value as the player reads it: a percentage, or a count. */
export function displayValue(check: Pick<BarCheck, "metric" | "value">): number | null {
  if (check.value === null) return null;
  return check.metric === "extraNotes" ? Math.round(check.value) : Math.round(check.value * 100);
}

/**
 * The number a result screen prints for a check (e2e finding 2). On every
 * metric but one this is `displayValue`. Extra notes are judged per four bars
 * of the scorer's window (`score/pass.rs`), a rate, while the coach's note and
 * the fact line count the Take's own extra notes: the big number printed the
 * rate ("0 extra notes") beside "1 extra note" under it. Every place that
 * prints a count of extra notes reads the Take's count, `measures.extras`, and
 * the pass mark beside it says it is per four bars.
 *
 * When the scorer judged a stretch of the Take rather than all of it, the
 * count is that stretch's (e2e finding 28): the big "10 extra notes" (the
 * whole Take) sat under "4 extra notes in bars 1 to 4" and over a pass mark
 * it was not judged against. The number is the window's, named with its bars
 * as the rates are (`numberWindow`), and the whole Take's count is the fact
 * line's, labelled "in the whole Take". When the window is the whole Take the
 * Take's own count, so there is one number.
 */
export function shownValue(
  check: Pick<BarCheck, "metric" | "value">,
  measures: Partial<Pick<TakeMeasures, "extras" | "pass">> | null | undefined,
): number | null {
  if (check.metric === "extraNotes" && measures) {
    const inWindow = judgedBars(measures) ? windowExtras(check, measures) : null;
    if (inWindow !== null) return inWindow;
    if (typeof measures.extras === "number") return measures.extras;
  }
  return displayValue(check);
}

/** The bar itself, on the same scale. */
export function displayBar(check: Pick<BarCheck, "metric" | "min" | "max">): number | null {
  if (check.metric === "extraNotes") return check.max ?? null;
  return check.min === undefined ? null : Math.round(check.min * 100);
}

/**
 * The bars, from 1, the scorer's checks were measured over, when that is not
 * the whole Take (e2e finding 19). `score/pass.rs` judges every window of
 * `windowBars` and reports the checks of one: on a pass the first window of
 * the stretch that held, on a miss the one that met the most marks. A rate the
 * result prints from a check ("100% of the notes heard") is that window's,
 * while the fact line counts the whole Take ("30 of 36 notes heard"): without
 * the window named, the screen gave one Take two numbers. Null when the window
 * is the whole Take, or with no scorer's result (the checks were then read
 * over the whole Take, `grade.ts`).
 */
export function judgedBars(
  measures: Partial<Pick<TakeMeasures, "pass">> | null | undefined,
): { from: number; to: number } | null {
  const pass = measures?.pass;
  if (!pass || pass.windowFromBar === undefined || pass.windowBars < 1) return null;
  if (pass.windowFromBar === 0 && pass.windowBars >= pass.finishedBars) return null;
  const from = pass.windowFromBar + 1;
  return { from, to: from + pass.windowBars - 1 };
}

/**
 * The window the result's big number was measured on, when the result names
 * one: the number is from the scorer's checks (a rate, or the extra notes
 * counted in the window, `shownValue`) and the window is not the whole Take.
 * The words over the number name it, and the fact line then says it counts
 * the whole Take.
 */
export function shownWindow(
  grade: TakeGrade,
  measures: Pick<TakeMeasures, "pass" | "extras" | "barsPlayed"> | null | undefined,
): { from: number; to: number } | null {
  const check = decidingCheck(grade, measures);
  if (!check) return null;
  return numberWindow(check, measures);
}

/**
 * The bars one check's figure was measured on, when they are not the whole
 * Take. Every check reads the scorer's window, except `evennessHold`, which
 * `score/pass.rs` reads over the LAST `overBars` bars of that window (e2fd
 * third read, M2): "70% even" held to the end of bars 13 to 16, not 1 to 16.
 */
export function checkBars(
  metric: string,
  measures: Pick<TakeMeasures, "pass"> | null | undefined,
): { from: number; to: number } | null {
  const pass = measures?.pass;
  if (metric !== "evennessHold" || !pass || pass.windowFromBar === undefined || pass.windowBars < 1) return judgedBars(measures);
  const over = pass.checks?.find((c) => c.metric === "evennessHold")?.overBars;
  if (!over || over < 1) return judgedBars(measures);
  const to = pass.windowFromBar + pass.windowBars;
  const from = to - Math.min(over, pass.windowBars) + 1;
  if (from === 1 && to >= pass.finishedBars) return null;
  return { from, to };
}

/** How many extra notes fell in the scorer's window: its rate per four bars, back to a count. */
export function windowExtras(check: Pick<BarCheck, "metric" | "value">, measures: Partial<Pick<TakeMeasures, "pass">> | null | undefined): number | null {
  const bars = measures?.pass?.windowBars;
  if (check.metric !== "extraNotes" || check.value === null || !bars) return null;
  return Math.round((check.value * bars) / EXTRAS_PER_BARS);
}

/**
 * The bars a check's printed number is about, when they are not the whole
 * Take: every figure the scorer reports is its window's, the extra notes'
 * count included (`shownValue`, e2e finding 28). For the result and for a
 * line that quotes the number away from it (the ready line, the recap, Ask).
 */
export function numberWindow(
  check: Pick<BarCheck, "metric">,
  measures: Pick<TakeMeasures, "pass"> | Partial<Pick<TakeMeasures, "pass">> | null | undefined,
): { from: number; to: number } | null {
  return checkBars(check.metric, measures as Pick<TakeMeasures, "pass"> | null | undefined);
}

/** `score/pass.rs` EXTRAS_PER_BARS: the extra-notes mark is per four bars. */
const EXTRAS_PER_BARS = 4;

/**
 * The whole Take's own figure for a pass mark, on the mark's scale, or null
 * when the Take has none: notes heard as a share of the notes due, extra notes
 * as a rate per four bars (the mark's own unit). What the fact line counts, so
 * its tick is decided by its own number (e2e finding 19: "✓ 30 of 36 notes
 * heard" under a 95% mark, ticked because a four-bar window held).
 */
export function wholeTakeValue(
  metric: string,
  measures: Pick<TakeMeasures, "heard" | "expected" | "extras" | "barsPlayed"> & Partial<Pick<TakeMeasures, "pass">>,
): number | null {
  if (metric === "notesHeard") return measures.expected > 0 ? measures.heard / measures.expected : null;
  if (metric === "extraNotes") return measures.barsPlayed > 0 ? (measures.extras * EXTRAS_PER_BARS) / measures.barsPlayed : null;
  if (metric === "noteIdentity") {
    // `score/pass.rs`: right notes over the pitched ones (right, wrong, an
    // octave out); `pass.notes` sums them over every finished bar.
    const notes = measures.pass?.notes;
    if (!notes || notes.status !== "measured") return null;
    const pitched = notes.right + notes.wrong + notes.octave;
    return pitched > 0 ? notes.right / pitched : null;
  }
  return null;
}

/**
 * The check that decided a Take (UX audit SES-3): on a miss, the first bar not
 * met; on a pass, the one that came closest to its bar. The result leads with
 * it whichever way the Take went, so the big number always means "this is what
 * the verdict turned on", never "% even" on one screen and "% heard" on the next.
 */
export function decidingCheck(
  grade: TakeGrade,
  measures?: Pick<TakeMeasures, "extras" | "barsPlayed"> | null,
): BarCheck | null {
  const measured = grade.checks.filter((c) => c.met !== null && c.value !== null);
  const failed = measured.find((c) => c.met === false);
  if (failed) return failed;
  let best: BarCheck | null = null;
  let bestMargin = Number.POSITIVE_INFINITY;
  for (const c of measured) {
    // A pass never leads with a count of the Take's extra notes that is over
    // the pass mark for the Take's length: "Passed · Needs 2 or fewer in four
    // bars" over "8 extra notes" (all in bars the verdict did not judge) read
    // as a breach (e2fa review, item 3). Shown values are now the judged
    // window's count when it is a stretch (finding 28), which on a pass is
    // within the mark; the rule stays, unchanged, for which check leads.
    if (c.metric === "extraNotes" && measures && c.max !== undefined && measures.extras > (c.max * measures.barsPlayed) / 4) {
      continue;
    }
    const value = displayValue(c);
    const bar = displayBar(c);
    if (value === null || bar === null) continue;
    const margin = c.metric === "extraNotes" ? bar - value : value - bar;
    if (margin < bestMargin) {
      best = c;
      bestMargin = margin;
    }
  }
  return best ?? grade.headline;
}

/** One bar of a Take as the result's strip draws it. */
export type BarCell = {
  /** From 1, as the player counts. */
  n: number;
  /** Held its bars; slipped; or too few notes in it to say. */
  state: "met" | "missed" | "thin";
};

/**
 * Bar by bar (UX audit SES-3): each finished bar against the Exercise's
 * evenness and notes-heard floors, from the scorer's own per-bar figures, and
 * the stretch the scorer judged as held. Null when the Take has no per-bar data.
 */
export function barStrip(
  exercise: Pick<Exercise, "passBars">,
  measures: Pick<TakeMeasures, "perBar" | "pass">,
): { cells: BarCell[]; held: { from: number; count: number } | null } | null {
  const bars = measures.perBar;
  if (!bars || bars.length === 0) return null;
  const even = exercise.passBars.find((b) => b.metric === "timingEvenness")?.min;
  const heard = exercise.passBars.find((b) => b.metric === "notesHeard")?.min;
  const pass = measures.pass;
  const held =
    pass && pass.heldBars > 0 && pass.heldFromBar !== undefined
      ? { from: pass.heldFromBar + 1, count: pass.heldBars }
      : null;
  // A bar with too few notes to judge alone that lies inside the stretch the
  // scorer held was judged, pooled with its neighbours, and held (e2e finding
  // 3): drawn as "too few notes to judge" under "10 bars in a row held", the
  // strip argued with its own label. One source: the scorer's held stretch.
  const inHeld = (n: number) => held !== null && n >= held.from && n < held.from + held.count;
  const thin = (n: number): BarCell => ({ n, state: inHeld(n) ? "met" : "thin" });
  const cells: BarCell[] = bars.map((bar, i) => {
    if (bar.due === 0) return thin(i + 1);
    const heardOk = heard === undefined || bar.heard / bar.due >= heard;
    if (bar.evenness === null) {
      // Too few notes due to read evenness from: judged on the notes alone.
      if (bar.due < 3) return heardOk ? thin(i + 1) : { n: i + 1, state: "missed" };
      return { n: i + 1, state: "missed" };
    }
    const evenOk = even === undefined || bar.evenness >= even;
    return { n: i + 1, state: heardOk && evenOk ? "met" : "missed" };
  });
  return { cells, held };
}

/**
 * One sentence after a Take: why it went the way it went, in words.
 *
 * Honest about what was checked (UX audit SES-2): when the pitches could not
 * be checked, the same sentence says so, rather than "heard 160 of 160" beside
 * a second paragraph that says the notes could not be heard.
 */
export function takeLine(grade: TakeGrade, measures: TakeMeasures, bpm: number): Line {
  const values = {
    bpm,
    heard: measures.heard,
    expected: measures.expected,
    missed: Math.max(0, measures.expected - measures.heard),
    bars: measures.barsPlayed,
    extras: measures.extras,
  };
  const pitchUnchecked = grade.unmeasured.includes("noteIdentity");
  switch (grade.verdict) {
    case "notCaught":
      return {
        key: measures.heard === 0 ? "session.coach.heardNothing" : "session.coach.heardLittle",
        values,
      };
    case "tooShort":
      return { key: "session.coach.tooShort", values };
    case "ungraded":
      return { key: "session.coach.ungraded", values };
    case "passed": {
      // "Even across" is the stretch that held, which with a Take's slack bars
      // (`grade.ts` `TAKE_SLACK_BARS`) can be shorter than the Take.
      const held = { ...values, bars: measures.pass?.heldBars || measures.barsPlayed };
      if (pitchUnchecked) {
        return {
          key: measures.heard >= measures.expected ? "session.coach.passedTiming" : "session.coach.passedTimingSome",
          values: held,
        };
      }
      // "with 1 extra note", "with 2 extra notes": the plural forms count the
      // Take's extra notes, the same count the fact line gives (e2e finding 2).
      // When the result's number is a stretch's (`shownWindow`), this count
      // is not that stretch's, so it says it is the whole Take's, as the fact
      // line does (e2e finding 28).
      if (measures.extras > 0) {
        const whole = shownWindow(grade, measures) !== null;
        return { key: whole ? "session.coach.passedExtrasWhole" : "session.coach.passedExtras", values: { ...held, count: measures.extras } };
      }
      return {
        key: measures.heard >= measures.expected ? "session.coach.passed" : "session.coach.passedSome",
        values: held,
      };
    }
    case "belowBar": {
      const check = decidingCheck(grade);
      const metric = check ? metricKey(check.metric) : "even";
      // Notes heard measured on a stretch of the Take: the lead names that
      // stretch and its own share, never the whole Take's count, which can
      // meet the mark (e2fd second review, item 3).
      // Right notes the same: the fact under it says the whole Take's share (e2fd third read, M3).
      const bars = check?.metric === "notesHeard" || check?.metric === "noteIdentity" ? judgedBars(measures) : null;
      if (check && bars) {
        return {
          key: check.metric === "notesHeard" ? "session.coach.below.heardBars" : "session.coach.below.notesBars",
          values: { ...values, value: displayValue(check) ?? 0, bar: displayBar(check) ?? 0, from: bars.from, to: bars.to },
        };
      }
      // Extra notes decided on a stretch: that stretch's count, named, the
      // number the result prints over it; the whole Take's is the fact line's
      // (e2e finding 28: "10 notes I wasn't expecting" under "4 in bars 1 to 4").
      const extrasBars = check?.metric === "extraNotes" ? numberWindow(check, measures) : null;
      const inWindow = check && extrasBars ? shownValue(check, measures) : null;
      if (extrasBars && inWindow !== null) {
        return { key: "session.coach.below.extrasBars", values: { ...values, count: inWindow, from: extrasBars.from, to: extrasBars.to } };
      }
      const key =
        metric === "even" && measures.heard < measures.expected
          ? "session.coach.below.evenSome"
          : `session.coach.below.${metric}`;
      return {
        key,
        values: {
          ...values,
          value: (check && displayValue(check)) ?? 0,
          bar: (check && displayBar(check)) ?? 0,
        },
      };
    }
  }
}

/** Why a Take was not graded, for "I didn't catch enough". */
export function notCaughtHint(measures: TakeMeasures): Line {
  // The scorer's own reason when it gave one; otherwise what the counts say.
  switch (measures.noCatchReason) {
    case "nothingHeard":
      return { key: "session.noCatch.hintNothing", values: {} };
    case "tooFewHeard":
      return { key: "session.noCatch.hintQuiet", values: {} };
    case "tooManyExtras":
      return { key: "session.noCatch.hintExtras", values: {} };
    case "lowConfidence":
      return { key: "session.noCatch.hintUnsure", values: {} };
  }
  return {
    key: measures.heard === 0 ? "session.noCatch.hintNothing" : "session.noCatch.hintQuiet",
    values: {},
  };
}

/**
 * What an Exercise card says about its tempo: what the tempo counts (when the
 * pack says) and where the ladder starts and where it passes, "16ths · 60→110
 * BPM" (QA 2026-11-17 #14). `to` is null when nothing passes it.
 */
export function tempoRange(exercise: Exercise): { subdivision: Subdivision | null; from: number; to: number | null } | null {
  const from = exercise.tempo.rungs[0]?.bpm;
  if (from === undefined) return null;
  const to = exercise.tempo.passAtBpm;
  return { subdivision: exercise.subdivision ?? null, from, to: to !== null && to !== from ? to : null };
}

/** What a Step's bar reads like, for the Step page and the running screen. */
export function barLine(exercise: Exercise, bpm: number | null): Line | null {
  const even = exercise.passBars.find((b) => b.metric === "timingEvenness");
  const heard = exercise.passBars.find((b) => b.metric === "notesHeard");
  if (!even || even.min === undefined) return null;
  return {
    key: "session.bar.summary",
    values: {
      even: Math.round(even.min * 100),
      heard: Math.round((heard?.min ?? 0) * 100),
      bpm: bpm ?? exercise.tempo.passAtBpm ?? 0,
    },
  };
}
