/**
 * "Hear bar N: yours, then the demo" (DESIGN 4.2 "Hear it back", leg c5b2):
 * which bar, whether the chip is there, and what it says. Pure, so each is a
 * table test; the sequence itself is `containers/session/hooks/useHearBack.ts`.
 *
 * "Bar N" is a PLAYED bar (c5b1b, L6): the bar of the Take as the note's strip
 * numbers it, counted from the first downbeat after the count-in, which is
 * how the engine holds the Take's bars. The demo half plays the PATTERN bar
 * that played bar is a round of, at the Take's tempo.
 */
import type { HeldTake } from "../ipc";
import type { RunPhase } from "../session/runner";
import type { Line } from "../session/coachWords";
import type { TakeNote } from "./takeNote";

export type HearBar = {
  /** The bar of the Take, from 1, as the strip numbers it: what `hearTake` is asked for. */
  played: number;
  /** The tune's own bar it is a round of, from 1: what the demo plays. */
  pattern: number;
  /**
   * Which round of the tune the played bar is, from 1, as the strip's cell
   * and the note's sentence count rounds: for the label only ("bar 1 of the
   * tune, round 3"), never for what is played.
   */
  round: number;
};

/**
 * The bar the note's place points to: the first bar of the Take where the
 * compared pattern bar slipped (its first crossed cell on the strip). With no
 * strip (no per-bar figures), the first round of that pattern bar. Null when
 * the note names no place in the tune (none, or "from round N on").
 */
export function hearBarOf(note: TakeNote | null): HearBar | null {
  if (!note || note.kind !== "result") return null;
  const place = note.place;
  if (!place || place.shape === "fromRound" || place.patternBars.length === 0) return null;
  const pattern = place.patternBars[0];
  if (!Number.isInteger(pattern) || pattern < 1) return null;
  const cells = note.strip?.cells ?? [];
  const slipped = cells.find((cell) => cell.spot && cell.patternBar === pattern);
  if (slipped) return { played: slipped.n, pattern, round: slipped.round };
  const any = cells.find((cell) => cell.patternBar === pattern);
  return any ? { played: any.n, pattern, round: any.round } : { played: pattern, pattern, round: 1 };
}

export type HearBackFacts = {
  phase: RunPhase;
  /** The Take was played without grading. */
  ungraded: boolean;
  /** `hearBarOf` the result's note. */
  bar: HearBar | null;
  /** `heardTake` for THIS Take's serial; null until it has answered, or with no serial at all. */
  held: HeldTake | null;
  /** "Hear it first" has the engine. */
  demo: boolean;
  /** A loop runs (or has not let the engine go yet). */
  loop: boolean;
};

/**
 * The chip is there, and for this bar, or it is absent: never greyed out with
 * an apology. Only on a graded result whose note names a place, whose Take's
 * audio the engine holds (not an ungraded Take, input off, MIDI, a gap, an
 * older Take) up to that bar; never during a Take, a count-in, a loop or a demo.
 */
export function hearBackOffer(facts: HearBackFacts): HearBar | null {
  if (facts.phase !== "result" || facts.ungraded || facts.demo || facts.loop) return null;
  const { bar, held } = facts;
  if (!bar || !held?.held) return null;
  if (bar.played < 1 || bar.played > held.bars) return null;
  return bar;
}

/** Where the hear-back is: idle, the player's bar, or the demo of it. */
export type HearStage = "off" | "yours" | "demo" | "stopped";

/**
 * The chip's words in each stage (`session.note.chip.*`). Nothing in them
 * praises or judges. Each names the bar it plays (c5b2 review L1): the
 * player's half a played bar, the demo half the tune's own bar. When the two
 * are one number (the first round) the short words stand; when they differ,
 * the chip counts as the note's sentence does, in bars of the tune and rounds
 * ("Hear bar 1 of the tune, round 3: yours, then the demo"), never a bar of
 * the Take beside a bar of the tune in one label (e2e run 2026-11-22, item 3:
 * "Hear your bar 9, then the demo of bar 1").
 */
export function hearBackLabel(stage: HearStage, bar: HearBar): Line {
  const same = bar.played === bar.pattern;
  if (stage === "yours") {
    return same
      ? { key: "session.note.chip.hearYours", values: { bar: bar.played } }
      : { key: "session.note.chip.hearYoursTune", values: { tune: bar.pattern, round: bar.round } };
  }
  if (stage === "demo") {
    return same
      ? { key: "session.note.chip.hearDemo", values: { bar: bar.pattern } }
      : { key: "session.note.chip.hearDemoTune", values: { tune: bar.pattern } };
  }
  return same
    ? { key: "session.note.chip.hearBack", values: { bar: bar.played } }
    : { key: "session.note.chip.hearBackTune", values: { tune: bar.pattern, round: bar.round } };
}
