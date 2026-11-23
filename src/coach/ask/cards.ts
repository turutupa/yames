/**
 * Fact cards: the answers the app writes itself, from what it measured
 * (DESIGN 5.3 engine 2, 5.4; leg c2b1a).
 *
 * Pure code from a `CoachContext` to a `FactCard`: the sentences as `Line`s
 * (a locale key and the measured values that fill it) and where they come
 * from. Nothing here words a sentence or reaches into React; `cardAnswer`
 * turns a card into the existing blocks (`src/coach/blocks`) once a caller
 * hands it a way to word a line.
 *
 * The rules every card keeps (guardrails 1 to 3):
 *
 * - **Only measured facts.** A number in a card is a number the app measured
 *   (`TakeOutcome`, the Take's review, the stored Take). The note's own reading
 *   of the Take (`takeNote`) is reused, so a card never says something the
 *   note under it contradicts.
 * - **The app attaches the source**, never the text: "Measured · Take 2" for a
 *   card read off a Take, "Worked out by the app" for a rule ("I didn't measure
 *   that"). `cardAnswer` hands the source to `resolveCoachAnswer`, and Ask
 *   draws no text block that came out without one (`askCardBlocks`).
 * - **A premise that contradicts a measurement is answered first** (mock 15):
 *   asked about rushing, a Take that landed late says so before anything else.
 * - **Uncertainty by rule**: "I didn't measure that" for a Take not caught, a
 *   Take not graded, a metric the Exercise does not grade. Never a guess, and
 *   never a dead end: the line says why, and the chips stay.
 * - No cause claimed, no praise, and the threshold is "the pass mark".
 */
import { resolveCoachAnswer, type BlockSource, type ResolvedBlock } from "../blocks/resolve";
import { MAX_SENTENCE } from "../blocks/spec";
import type { CoachBlock } from "../blocks/types";
import type { CoachContext } from "../context";
import { takeLean } from "../rounds";
import { biasThresholdMs, heldStretchUncrossed, noteForTake, type TakeNote, type TakeReview } from "../takeNote";
import type { Line, ToolCall } from "../tools/types";
import { VARIATION_DIMENSIONS, type Exercise, type VariationDimension } from "../../paths/format";
import { NOT_GRADED } from "../../paths/metrics";
import { displayBar, displayValue, judgedBars, metricKey, numberWindow, shownValue } from "../../session/coachWords";
import { CLEAN_TEMPO_MIN_BARS } from "../../session/grade";
import type { PlanStep } from "../../session/planner";
import { factsOf, isMarkedNotFair, leanOf, takesOf } from "../../session/progress";
import type { TakeOutcome, UngradedWhy } from "../../session/runner";
import { variantIndexOf, withVariant } from "../../session/take";
import type { PathTakeRow } from "../../ipc";

/** The question shapes the cards answer: a name here, a function below, an entry in `intents.ts`. */
export type CardShape =
  | "where_slipped"
  | "early_or_late"
  | "why_not_counted"
  | "what_changed"
  | "improving"
  | "score_made_of"
  | "pass_mark_distance"
  | PathCardShape
  // Leg c4b3: `coach/pathSuggest.ts`.
  | "suggest_path"
  | AnswerShape;

/**
 * Not cards, and never in `FACT_CARDS` or the tools' registry: Ask's other
 * rule-made answers drawn in a card's shape (leg c2cb). `help` is a help-set
 * entry or the tuning line (`help.ts`), `search` a passage of the player's
 * Paths (`search.ts`).
 */
export type AnswerShape = "help" | "search";

/** The Path, plan, theory and term cards (leg c2b2a, `pathCards.ts`). */
export type PathCardShape =
  | "exercise_purpose"
  | "exercise_how"
  | "exercise_try"
  | "plan_why"
  | "plan_tempo"
  | "plan_next"
  | "plan_skip"
  | "plan_minutes"
  | "plan_return"
  | "scale_fits"
  | "chord_notes"
  | "pass_mark_ms"
  | "clean_tempo";

/** The way a player's question assumed the Take leaned ("am I rushing": early). */
export type Lean = "early" | "late";

/**
 * Things a player may ask "why didn't that count" about that are not a Take:
 * what an Exercise could grade, and what no Exercise grades (`NOT_GRADED`).
 * `pitch` is graded where the Exercise's pass marks check the notes.
 */
export const ASKABLE_METRICS = [
  "pitch",
  "pickDirection",
  "muting",
  "posture",
  "tension",
  "handAttribution",
  "fingering",
  "tone",
  "feel",
] as const;
export type AskableMetric = (typeof ASKABLE_METRICS)[number];

/** The answer to one question: its sentences, in order, and where they come from. */
export type FactCard = {
  shape: CardShape;
  /** The sentences, in order; the first answers the premise when there is one. */
  lines: readonly Line[];
  /** Attached by the app. A card the app read off a Take is `measured`; a rule's answer is `app`. */
  source: BlockSource;
  /** It says "I didn't measure that" (guardrail 3). */
  uncertain?: true;
  /** Its first line answers a premise the measurement contradicts (mock 15). */
  premise?: true;
  /**
   * A tool call the card ends in (leg c2b2a): a drawing (`show_scale`,
   * `show_chord`) or an action's proposal (`test_out`, `set_minutes`). Ask
   * issues it through the runner after the card; building the card changes
   * nothing.
   */
  then?: ToolCall;
  /**
   * The question the card answers, drawn as its heading above the lines (adv8:
   * an authored advice entry's `title`, so a near match reads as the answer to
   * another question). Only `adviceCard` sets it; every other card has none.
   */
  title?: Line;
  /**
   * adv13: the instrument caveat, drawn under the heading and above the lines, in the blocks' secondary text
   * (an advice entry shown for a question that may be the instrument's fault). Only `adviceCard` sets it.
   */
  caveat?: Line;
};

/** Why there is no card here: said as one line, never as silence. */
export type NoCard = { line: Line };

function line(key: string, values: Record<string, string | number> = {}): Line {
  return { key, values };
}

// ---------------------------------------------------------------------------
// What the cards read
// ---------------------------------------------------------------------------

/** The player chose to play without grading (or the Session is ungraded): no card about quality. */
export function ungradedPlayer(ctx: CoachContext): boolean {
  return ctx.grading === "off" || (ctx.run?.ungraded ?? null) !== null;
}

/** The last Take, when it is a Take of the Exercise on screen (its note can be read again). */
export function lastTakeHere(ctx: CoachContext): { outcome: TakeOutcome; exercise: Exercise } | null {
  const outcome = ctx.lastTake;
  const exercise = ctx.exercise;
  if (!outcome || !exercise || outcome.exerciseId !== exercise.id) return null;
  if (!variantKnown(ctx, outcome, exercise)) return null;
  return { outcome, exercise: withVariant(exercise, seedOfTake(ctx, outcome)) };
}

/**
 * The notes the Take was played on can be known (review c2b1a F8, c2b1c): its
 * stored row keeps its variant; an Exercise with no variants has one set of
 * notes; and on the Take's own result screen the step's variant is still the
 * Take's (it is changed only from the ready screen, `runner.ts` `setVariant`).
 * Otherwise (a Take not yet saved, read from the ready screen after it) the
 * variant may have changed since: no card, rather than a card about other notes.
 */
function variantKnown(ctx: CoachContext, outcome: TakeOutcome, exercise: Exercise): boolean {
  if (storedRow(ctx, outcome)) return true;
  if (!exercise.variation?.variants?.length) return true;
  return ctx.run?.phase === "result";
}

/**
 * The plan the Session is running (`run.plan`, as `currentStep` reads it), not
 * Today's (review c2b2a H1: a Session begun from a Step's page, Test out, a
 * step inserted, Today rebuilt after a saved Take). A context that does not
 * carry the run's plan falls back to `ctx.plan`, which the host sets to the
 * run's plan in a Session.
 */
export function runningPlan(ctx: CoachContext) {
  if (!ctx.run) return null;
  const plan = ctx.run.plan !== undefined ? ctx.run.plan : ctx.plan;
  return plan ?? null;
}

/** The plan step a running Session is on. */
export function planStepHere(ctx: CoachContext): PlanStep | null {
  const plan = runningPlan(ctx);
  if (!plan || !ctx.run) return null;
  return plan.steps[ctx.run.stepIndex] ?? null;
}

/**
 * The Path the Exercise on screen is from: the context's, else the running
 * plan step's (the player's own exercises are not in the host's list of
 * Paths, review c2b2a L7).
 */
export function pathIdHere(ctx: CoachContext): string | null {
  if (ctx.path?.id) return ctx.path.id;
  const step = planStepHere(ctx);
  if (step?.kind === "exercise" && ctx.exercise && step.exerciseId === ctx.exercise.id) return step.pathId;
  return null;
}

function storedRow(ctx: CoachContext, outcome: TakeOutcome): PathTakeRow | null {
  if (!outcome.takeId) return null;
  return ctx.progress.takes.find((row) => row.id === outcome.takeId) ?? null;
}

/**
 * The variant the Take was played on: its stored row's, when it is stored
 * (the step's variant may have changed on the ready screen since, review
 * c2b1a F8), else the step's now (the outcome carries no seed).
 */
function seedOfTake(ctx: CoachContext, outcome: TakeOutcome): number | null {
  const row = storedRow(ctx, outcome);
  if (row) return row.variantSeed ?? null;
  return ctx.variantSeed ?? null;
}

/** The variant the last Take of the Exercise on screen played, or undefined when there is none. */
export function takeSeedHere(ctx: CoachContext): number | null | undefined {
  const here = lastTakeHere(ctx);
  return here ? seedOfTake(ctx, here.outcome) : undefined;
}

/**
 * The note the result screen drew for this Take, computed again by the same
 * function (`noteForTake`) from the same inputs: this Exercise's earlier
 * Takes, and the Session's start, so the repeat count is this Session's as on
 * the screen (review c2b2a M3).
 */
export function noteOf(ctx: CoachContext): TakeNote | null {
  const here = lastTakeHere(ctx);
  if (!here) return null;
  const { outcome, exercise } = here;
  const row = storedRow(ctx, outcome);
  // The running step's Path when there is no stored row yet (review c2b2ab L5).
  const pathId = ctx.path?.id ?? row?.pathId ?? pathIdHere(ctx);
  const review = (ctx.review ?? null) as TakeReview | null;
  const session = ctx.run?.startedAt;
  return noteForTake(outcome, review, ctx.progress, pathId, exercise, {
    variantSeed: seedOfTake(ctx, outcome),
    ...(session ? { session } : {}),
  });
}

/** The lean of each pattern bar, ms (positive late), from the stored Take or else its review. */
function leanOfTake(ctx: CoachContext, outcome: TakeOutcome, exercise: Exercise): Array<number | null> | null {
  const row = storedRow(ctx, outcome);
  const stored = row ? leanOf(row) : null;
  if (stored) return stored;
  return takeLean((ctx.review ?? null) as TakeReview | null, Math.max(1, exercise.bars));
}

const PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/** A note line's values, with the pitch name the direction lines say ("The open Bs"). */
function withNoteName(l: Line): Line {
  const midi = l.values.midi;
  if (typeof midi !== "number") return l;
  const pc = ((Math.round(midi) % 12) + 12) % 12;
  return { key: l.key, values: { ...l.values, note: PITCH_NAMES[pc] } };
}

/** Where, as the note says it: every bar of the tune on the same rounds is "the whole tune". */
function placeOf(note: TakeNote): Line | null {
  const { place, placeLine } = note;
  if (!place || !placeLine) return null;
  const tuneBars = note.strip?.patternBars ?? 0;
  if (place.shape === "bars" && tuneBars > 1 && place.patternBars.length >= tuneBars) {
    return note.verdict === "passed"
      ? line("session.note.place.caught.all", { count: place.slipped, of: place.of })
      : line("session.note.place.slipped.all", { count: place.slipped, of: place.of });
  }
  return placeLine;
}

function measured(outcome: TakeOutcome): BlockSource {
  return { kind: "measured", take: outcome.takeNumber };
}

const APP: BlockSource = { kind: "app" };

/** The Take was not heard, not long enough or not graded: there is nothing measured to read. */
function unmeasuredTake(ctx: CoachContext, shape: CardShape, outcome: TakeOutcome, note: TakeNote, exercise: Exercise): FactCard | null {
  const take = outcome.takeNumber;
  if (note.kind === "ungraded") {
    return { shape, lines: [ungradedLine(ctx, outcome, exercise)], source: APP, uncertain: true };
  }
  if (note.kind === "notCaught") {
    // The scorer's own reason, each said as only that (review c2b1c H1). The
    // note's hint is not reused: it hedges a cause or advises (L2), and the
    // reason sentence already says what was measured.
    return { shape, lines: [notCaughtLine(outcome)], source: APP, uncertain: true };
  }
  if (note.kind === "tooShort") {
    const bars = outcome.measures.barsPlayed;
    return {
      shape,
      // `count` picks the plural ("after 1 bar", review c2b1a F9).
      lines: [
        shape === "why_not_counted"
          ? line("ask.card.count.tooShort", { take, bars, count: bars })
          : line("ask.card.tooShort", { take, bars, count: bars }),
      ],
      source: measured(outcome),
    };
  }
  return null;
}

/**
 * Why the scorer did not grade a Take (`score.rs` `didnt_catch_enough`), as
 * one literal key per reason. A reason this table does not know, or none:
 * "I couldn't grade Take N." and nothing more.
 */
function notCaughtLine(outcome: TakeOutcome): Line {
  const take = outcome.takeNumber;
  const { heard, expected } = outcome.measures;
  switch (outcome.measures.noCatchReason) {
    case "nothingHeard":
      return line("ask.card.count.notCaught.nothingHeard", { take });
    case "tooFewHeard":
      return line("ask.card.count.notCaught.tooFewHeard", { take, heard, expected });
    case "tooManyExtras":
      return line("ask.card.count.notCaught.tooManyExtras", { take });
    case "lowConfidence":
      return line("ask.card.count.notCaught.lowConfidence", { take });
    default:
      return line("ask.card.count.notCaught.unknown", { take });
  }
}

/**
 * What decided a Take below the pass mark, said as the measurement and the
 * pass mark only. The note's own sentence (`takeLine`) is not reused: some of
 * its forms advise ("watch the frets", "keep the idle strings quiet") or read
 * a cause into the number (review c2b1c L2). No deciding check that was
 * missed: the plain "below the pass mark", never a made-up figure.
 */
function belowLine(outcome: TakeOutcome, note: TakeNote): Line {
  const take = outcome.takeNumber;
  const { heard, expected } = outcome.measures;
  const check = note.deciding;
  const value = check ? displayValue(check) : null;
  const mark = check ? displayBar(check) : null;
  if (!check || check.met !== false || value === null || mark === null) {
    return line("ask.card.below.plain", { take, bpm: outcome.bpm });
  }
  switch (metricKey(check.metric)) {
    case "heard":
      return line("ask.card.below.heard", { take, heard, expected, bar: mark });
    case "extras":
      return line("ask.card.below.extras", { take, bar: mark });
    case "accents":
      return line("ask.card.below.accents", { take, value, bar: mark });
    case "notes":
      return line("ask.card.below.notes", { take, value, bar: mark });
    default:
      return heard < expected
        ? line("ask.card.below.evenSome", { take, value, bar: mark, heard, expected })
        : line("ask.card.below.even", { take, value, bar: mark });
  }
}

/** Which way the notes at the place leaned, relative to the rest of the Take (the note's own line says "landed"). */
function directionCardLine(note: TakeNote): Line | null {
  const d = note.directionLine;
  if (!d) return null;
  const suffix = d.key.slice("session.note.direction.".length);
  const named = withNoteName(d);
  return { key: `ask.card.direction.${suffix}`, values: named.values };
}

/**
 * Why a Take was not graded. The player's own reason when they gave one
 * (`outcome.ungraded`); grading switched off only when it is; otherwise the
 * grade itself said "ungraded", which is the Exercise (or this tempo of it)
 * being one the player checks themselves (`gradeTake`): never "grading is
 * off" while it is on (review c2b1a F1).
 */
function ungradedLine(ctx: CoachContext, outcome: TakeOutcome, exercise: Exercise): Line {
  const take = outcome.takeNumber;
  const why: UngradedWhy | undefined = outcome.ungraded;
  switch (why) {
    case "eyes":
      return line("ask.card.count.ungraded.eyes", { take });
    case "chosen":
      return line("ask.card.count.ungraded.chosen", { take });
    case "inputOff":
      return line("ask.card.count.ungraded.inputOff", { take });
    default:
      if (ctx.grading === "off") return line("ask.card.count.ungraded.gradingOff", { take });
      // One sentence per grading mode, in the words the Exercise's card uses
      // for it (`badges.ts` `exerciseGradingKey`; review c2b1c M2).
      switch (exercise.grading) {
        case "graded":
          return line("ask.card.count.ungraded.selfCheckedTempo", { take, bpm: outcome.bpm });
        case "practiceOnly":
          return line("ask.card.count.ungraded.practiceOnly", { take });
        case "landings":
          return line("ask.card.count.ungraded.landings", { take });
        default:
          return line("ask.card.count.ungraded.selfChecked", { take });
      }
  }
}

// ---------------------------------------------------------------------------
// The three cards
// ---------------------------------------------------------------------------

/** "Where did it slip?": the place the note named, last Take's count there, and which way it leaned. */
export function whereSlipped(ctx: CoachContext): FactCard | NoCard {
  const here = lastTakeHere(ctx);
  const note = noteOf(ctx);
  if (!here || !note) return noTake();
  const { outcome, exercise } = here;
  const shape: CardShape = "where_slipped";
  const unmeasured = unmeasuredTake(ctx, shape, outcome, note, exercise);
  if (unmeasured) return unmeasured;
  const take = outcome.takeNumber;
  const where = placeOf(note);
  if (where) {
    const lines: Line[] = [where];
    if (note.lastTakeLine) lines.push(note.lastTakeLine);
    const direction = directionCardLine(note);
    if (direction) lines.push(direction);
    return { shape, lines, source: measured(outcome) };
  }
  // No bar-by-bar reading of this Take at all: say so, never guess; below the
  // pass mark, say that too, with what decided it (review c2b1c L3).
  if (!note.strip) {
    const noBars = line("ask.card.slip.noBars", { take });
    const lines: Line[] = note.verdict === "belowBar" ? [belowLine(outcome, note), noBars] : [noBars];
    return { shape, lines, source: note.verdict === "belowBar" ? measured(outcome) : APP, uncertain: true };
  }
  const lines: Line[] = [line("ask.card.slip.none", { take })];
  // Below the pass mark with every bar held (extra notes, the right notes: not
  // judged bar by bar): what decided it, or the card reads as a clean Take (F4).
  if (note.verdict === "belowBar") lines.push(belowLine(outcome, note));
  return { shape, lines, source: measured(outcome) };
}

/** At most this many bars are named one by one. */
export const MAX_LEAN_BARS = 4;

/**
 * "Was I early or late?" (the lean, by bars). `premise` is the way the
 * question assumed; when the Take says otherwise, that is the first line.
 */
export function earlyOrLate(ctx: CoachContext, premise: Lean | null = null): FactCard | NoCard {
  const here = lastTakeHere(ctx);
  const note = noteOf(ctx);
  if (!here || !note) return noTake();
  const { outcome, exercise } = here;
  const shape: CardShape = "early_or_late";
  const unmeasured = unmeasuredTake(ctx, shape, outcome, note, exercise);
  if (unmeasured) return unmeasured;
  const take = outcome.takeNumber;
  const threshold = Math.round(biasThresholdMs(outcome.bpm));
  const lean = leanOfTake(ctx, outcome, exercise);
  // Only the bars that were measured: a `null` bar had too few notes to tell,
  // and "no bar leaned" must not cover it (review c2b1c M1).
  const measuredBars = (lean ?? [])
    .map((ms, i) => ({ bar: i + 1, ms }))
    .filter((b): b is { bar: number; ms: number } => b.ms !== null);
  const leaning = measuredBars.filter((b) => Math.abs(b.ms) >= threshold);

  if (!note.direction && measuredBars.length === 0) {
    return { shape, lines: [line("ask.card.lean.notMeasured", { take })], source: APP, uncertain: true };
  }

  // The way the bars that leaned went, as one word, only when every one of
  // them agrees: each leaning bar (the place's own bars included) and the
  // note's direction at the place. One bar the other way and there is no one
  // way to correct a premise with: the bars are listed, each with its own
  // direction (review c2b1c H2). Every one is relative to the rest of the
  // Take: the scorer's lag correction hides a lean the whole Take shares, so
  // the premise lines say only what was measured (review c2b1a F2).
  const ways = new Set<Lean>(leaning.map((b) => (b.ms > 0 ? "late" : "early")));
  if (note.direction) ways.add(note.direction.way);
  const way: Lean | null = ways.size === 1 ? [...ways][0] : null;

  const lines: Line[] = [];
  let contradicted = false;
  if (premise && way && way !== premise) {
    lines.push(way === "late" ? line("ask.card.lean.premise.late", { take }) : line("ask.card.lean.premise.early", { take }));
    contradicted = true;
  } else if (premise && ways.size === 0 && measuredBars.length > 0) {
    // Says what was checked, as `lean.none` does: the measured bars, of how many (c2b1b).
    const checked = { take, ms: threshold, measured: measuredBars.length, bars: (lean ?? []).length };
    lines.push(
      premise === "early" ? line("ask.card.lean.premiseNone.early", checked) : line("ask.card.lean.premiseNone.late", checked),
    );
    contradicted = true;
  }

  const where = note.direction ? placeOf(note) : null;
  // The place's own bars are said once, by the place and its direction (from
  // the rounds that slipped); their mean over every round could point the
  // other way, so it is not said beside them (review c2b1a F7).
  const placeBars = new Set<number>();
  const direction = directionCardLine(note);
  if (where && direction) {
    lines.push(where, direction);
    for (const pb of note.place?.patternBars ?? []) placeBars.add(pb);
  }
  for (const b of leaning.filter((x) => !placeBars.has(x.bar)).slice(0, MAX_LEAN_BARS)) {
    const ms = Math.abs(b.ms);
    lines.push(b.ms > 0 ? line("ask.card.lean.bar.late", { bar: b.bar, ms }) : line("ask.card.lean.bar.early", { bar: b.bar, ms }));
  }
  // Nothing leaned past the threshold, and no premise to answer: say what was
  // checked, and on how many bars (review c2b1c M1).
  if (lines.length === 0) {
    lines.push(line("ask.card.lean.none", { take, ms: threshold, measured: measuredBars.length, bars: (lean ?? []).length }));
  }
  return { shape, lines, source: measured(outcome), ...(contradicted ? { premise: true as const } : {}) };
}

/** Which "not graded" sentence answers a metric, as a literal key each (the locale coverage reads them). */
const NOT_MEASURED: Readonly<Record<AskableMetric, string>> = {
  pitch: "ask.card.notMeasured.pitch",
  pickDirection: "ask.card.notMeasured.pickDirection",
  muting: "ask.card.notMeasured.muting",
  posture: "ask.card.notMeasured.posture",
  tension: "ask.card.notMeasured.tension",
  handAttribution: "ask.card.notMeasured.handAttribution",
  fingering: "ask.card.notMeasured.fingering",
  tone: "ask.card.notMeasured.tone",
  feel: "ask.card.notMeasured.feel",
};

/** The Exercise checks the notes' pitch: one of its pass marks is on the right notes. */
function gradesPitch(exercise: Exercise): boolean {
  return exercise.passBars.some((bar) => bar.metric === "noteIdentity") && !exercise.notGraded.includes("notesWritten");
}

/** What the Take's note measured of the pitches, as a sentence: the share that were the written notes, or that they couldn't be checked. */
function pitchLine(outcome: TakeOutcome, note: TakeNote): Line | null {
  const take = outcome.takeNumber;
  const fact = note.facts.find((f) => f.kind === "rightNotes" || f.kind === "notesUnchecked");
  if (!fact) return null;
  if (fact.kind === "notesUnchecked") return line("ask.card.count.notesUnchecked", { take });
  return line("ask.card.count.rightNotes", { take, value: fact.line.values.value, base: fact.line.values.base });
}

/**
 * "Why didn't that count?": about the last Take (`what` = "take"), or about
 * something the player thought was graded (a metric).
 */
export function whyNotCounted(ctx: CoachContext, what: "take" | AskableMetric = "take"): FactCard | NoCard {
  const shape: CardShape = "why_not_counted";
  if (what !== "take") {
    const exercise = ctx.exercise;
    if (!exercise) return noTake();
    if (what === "pitch") {
      // The pitch can be measured and reported on a Take whose grade does not
      // include it (the note's facts row): "I didn't measure that" would then
      // argue with the screen.
      const here = lastTakeHere(ctx);
      const note = here ? noteOf(ctx) : null;
      const pitched = here && note ? pitchLine(here.outcome, note) : null;
      const graded = gradesPitch(exercise);
      if (graded || pitched) {
        const lines: Line[] = [line(graded ? "ask.card.count.pitchGraded" : "ask.card.count.pitchNotGraded")];
        if (here && pitched) lines.push(pitched);
        return { shape, lines, source: here && pitched ? measured(here.outcome) : APP };
      }
    }
    return { shape, lines: [line(NOT_MEASURED[what])], source: APP, uncertain: true };
  }

  const here = lastTakeHere(ctx);
  const note = noteOf(ctx);
  if (!here || !note) return noTake();
  const { outcome, exercise } = here;
  const unmeasured = unmeasuredTake(ctx, shape, outcome, note, exercise);
  if (unmeasured) return unmeasured;
  const take = outcome.takeNumber;
  const row = storedRow(ctx, outcome);
  const unfair = row ? markedNotFair(row) : false;
  const lines: Line[] = [];
  // It did count: that answers the question's premise first.
  if (note.verdict === "passed") {
    lines.push(line("ask.card.count.passed", { take, bpm: outcome.bpm }));
    // A pass that did not move the clean tempo: the question most likely meant
    // that, so say what a clean tempo takes and how far this Take got (F3).
    if (outcome.grade.cleanBpm === null) {
      // The scorer's longest held stretch when it judged the Take; without it,
      // `gradeTake` withholds the clean tempo only for want of that stretch.
      const held = outcome.measures.pass?.heldBars;
      // "The longest run was N" only when no bar inside that run is crossed on
      // the strip under the note, as the note's own label (review c2b1c L1).
      const strip = note.strip;
      const runArgues = !!strip && !!strip.held && !heldStretchUncrossed(strip.cells, strip.held);
      if (held === undefined || (held < CLEAN_TEMPO_MIN_BARS && runArgues)) {
        lines.push(line("ask.card.count.notCleanPlain", { take, need: CLEAN_TEMPO_MIN_BARS }));
      } else if (held < CLEAN_TEMPO_MIN_BARS) lines.push(line("ask.card.count.notClean", { take, held, need: CLEAN_TEMPO_MIN_BARS }));
    }
  } else {
    lines.push(line("ask.card.count.below", { take, bpm: outcome.bpm }));
    const decided = belowLine(outcome, note);
    // The plain "below the pass mark" would only say the line above again.
    if (decided.key !== "ask.card.below.plain") lines.push(decided);
  }
  if (unfair) lines.push(line("ask.card.count.unfair"));
  return { shape, lines, source: measured(outcome), premise: true };
}

// ---------------------------------------------------------------------------
// The stored Takes the history cards read (leg c2b1b)
// ---------------------------------------------------------------------------

/**
 * The player marked this Take's grade as not fair. The one place the history
 * cards ask: such a Take is left out of every number they quote or count, and
 * the card says how many it left out. The rule is the app's one rule,
 * `isMarkedNotFair` in `session/progress.ts` (int1).
 */
export function markedNotFair(row: PathTakeRow): boolean {
  return isMarkedNotFair(row);
}

/** A stored Take that was graded and measured: heard, long enough, and not played ungraded. */
function measuredRow(row: PathTakeRow): boolean {
  const f = factsOf(row);
  return row.caught && f.ungraded === undefined && (f.verdict === "passed" || f.verdict === "belowBar");
}

/**
 * The Path the Take belongs to: the context's, else the stored row's. Null: no history can be read.
 * The history cards read `takesOf(progress, pathId, exerciseId)` alone, so a pack Exercise's
 * history never holds a Take of the player's own exercises (`CUSTOM_PATH_ID`), as `tendencies.ts`
 * keeps them out (int1); a Take of an own exercise is compared with that same recipe's Takes only
 * (its id is the recipe's key, `paths/custom.ts` `recipeKey`).
 */
function pathIdOf(ctx: CoachContext, outcome: TakeOutcome): string | null {
  return ctx.path?.id ?? storedRow(ctx, outcome)?.pathId ?? null;
}

/**
 * The stored Takes of the last Take's Exercise that the history cards may read,
 * newest first: on the same variant as it (`variantIndexOf`, `withVariant`'s own
 * rule: `takesOf` keeps one id for every variant, so a Take is compared only
 * with Takes on the same notes, review c2b1b, item 1), with how many of the
 * measured ones were on another variant (each card says it left those out).
 * Null: no Path to read a history from.
 */
function historyOf(ctx: CoachContext, outcome: TakeOutcome): { rows: PathTakeRow[]; otherNotes: PathTakeRow[] } | null {
  const pathId = pathIdOf(ctx, outcome);
  const base = ctx.exercise;
  if (!pathId || !base) return null;
  const mine = variantIndexOf(base, seedOfTake(ctx, outcome));
  const rows: PathTakeRow[] = [];
  const otherNotes: PathTakeRow[] = [];
  for (const row of takesOf(ctx.progress, pathId, outcome.exerciseId)) {
    if (variantIndexOf(base, row.variantSeed) === mine) rows.push(row);
    else otherNotes.push(row);
  }
  return { rows, otherNotes };
}

/**
 * The "I left out N Takes played on another version of this Exercise" line, when there were any.
 * Leg askrest (the relay's finding 23): when every one of them differs from this Take's notes in
 * one and the same way (other strings, another key, another place on the neck...), the line says
 * that way in a player's words; else, or when a Take's notes are not known, "another version".
 */
function otherNotesLine(ctx: CoachContext, outcome: TakeOutcome, others: readonly PathTakeRow[]): Line[] {
  const count = others.length;
  if (count === 0) return [];
  const way = otherWay(ctx, outcome, others);
  return [line(way ? `ask.card.history.otherBy.${way}` : "ask.card.history.otherNotes", { count })];
}

/** The one dimension in which all of `others` differ from this Take's variant; null for none, several or unknown. */
function otherWay(ctx: CoachContext, outcome: TakeOutcome, others: readonly PathTakeRow[]): VariationDimension | null {
  const base = ctx.exercise;
  const variants = base?.variation?.variants;
  if (!base || !variants?.length) return null;
  const mine = variantIndexOf(base, seedOfTake(ctx, outcome));
  if (mine === null) return null;
  let found: VariationDimension | null = null;
  for (const row of others) {
    const at = variantIndexOf(base, row.variantSeed);
    if (at === null) return null;
    const differ = VARIATION_DIMENSIONS.filter((d) => (variants[at].params[d] ?? null) !== (variants[mine].params[d] ?? null));
    if (differ.length !== 1 || (found !== null && found !== differ[0])) return null;
    found = differ[0];
  }
  return found;
}

/** The card's answer when the Take has no Path to read its history from: it is not saved yet. */
function notSavedYet(outcome: TakeOutcome): NoCard {
  return { line: line("ask.card.notNow.notSaved", { take: outcome.takeNumber }) };
}

/** What a check is called in a card, as a literal key suffix; null: a metric the cards have no words for. */
type CheckKind = "even" | "heard" | "extras" | "accents" | "notes" | "hold";

function checkKind(metric: string): CheckKind | null {
  switch (metric) {
    case "timingEvenness":
      return "even";
    case "notesHeard":
      return "heard";
    case "extraNotes":
      return "extras";
    case "accentPlacement":
      return "accents";
    case "noteIdentity":
      return "notes";
    case "evennessHold":
      return "hold";
    default:
      return null;
  }
}

/** One literal key per kind (the locale coverage reads them). */
const CHANGED_KEY: Readonly<Record<CheckKind, string>> = {
  even: "ask.card.changed.metric.even",
  heard: "ask.card.changed.metric.heard",
  extras: "ask.card.changed.metric.extras",
  accents: "ask.card.changed.metric.accents",
  notes: "ask.card.changed.metric.notes",
  hold: "ask.card.changed.metric.hold",
};
const SHORT_KEY: Readonly<Record<CheckKind, string>> = {
  even: "ask.card.distance.short.even",
  heard: "ask.card.distance.short.heard",
  extras: "ask.card.distance.short.extras",
  accents: "ask.card.distance.short.accents",
  notes: "ask.card.distance.short.notes",
  hold: "ask.card.distance.short.hold",
};
/** Short by less than one point, as the rounding shows it (extra notes are whole, so never). */
const UNDER_KEY: Readonly<Record<Exclude<CheckKind, "extras">, string>> = {
  even: "ask.card.distance.under.even",
  heard: "ask.card.distance.under.heard",
  accents: "ask.card.distance.under.accents",
  notes: "ask.card.distance.under.notes",
  hold: "ask.card.distance.under.hold",
};
const MET_KEY: Readonly<Record<CheckKind, string>> = {
  even: "ask.card.distance.met.even",
  heard: "ask.card.distance.met.heard",
  extras: "ask.card.distance.met.extras",
  accents: "ask.card.distance.met.accents",
  notes: "ask.card.distance.met.notes",
  hold: "ask.card.distance.met.hold",
};
const MADE_KEY: Readonly<Record<CheckKind, string>> = {
  even: "ask.card.made.check.even",
  heard: "ask.card.made.check.heard",
  extras: "ask.card.made.check.extras",
  accents: "ask.card.made.check.accents",
  notes: "ask.card.made.check.notes",
  hold: "ask.card.made.check.hold",
};
/** What the Exercise does not grade (`NOT_GRADED` ids), one sentence each. */
const NOT_PART_KEY: Readonly<Record<string, string>> = {
  pickDirection: "ask.card.made.not.pickDirection",
  muting: "ask.card.made.not.muting",
  posture: "ask.card.made.not.posture",
  tension: "ask.card.made.not.tension",
  handAttribution: "ask.card.made.not.handAttribution",
  fingering: "ask.card.made.not.fingering",
  tone: "ask.card.made.not.tone",
  feel: "ask.card.made.not.feel",
  bendPitch: "ask.card.made.not.bendPitch",
  vibrato: "ask.card.made.not.vibrato",
  noteChoice: "ask.card.made.not.noteChoice",
  notesWritten: "ask.card.made.not.notesWritten",
};

/** A pass-mark check the cards can name: a kind with words, and pitch only where the Exercise grades it. */
function namedCheck(metric: string, exercise: Exercise): CheckKind | null {
  const kind = checkKind(metric);
  if (kind === "notes" && !gradesPitch(exercise)) return null;
  return kind;
}

/** The bars an extra-notes pass mark is counted over (`score/pass.rs`). */
const EXTRAS_PER_BARS = 4;

/** The number of bars a check holds over, from the Exercise's own pass marks. */
function overBarsOf(exercise: Exercise, metric: string, index: number): number | null {
  // Extra notes are counted per four bars whatever stretch the mark holds over
  // (`score/pass.rs` EXTRAS_PER_BARS): "2 or fewer in 4 bars", as the result's
  // chip says (e2e finding 2), never "in 8 bars".
  if (metric === "extraNotes") return EXTRAS_PER_BARS;
  const at = exercise.passBars[index];
  if (at && at.metric === metric) return at.overBars;
  return exercise.passBars.find((b) => b.metric === metric)?.overBars ?? null;
}

/** The "N of them are checks I can't describe yet" line, when there were any. */
function unnamedLine(count: number): Line[] {
  return count > 0 ? [line("ask.card.made.unnamed", { count })] : [];
}

/** The "I left out N Takes you marked not fair" line, when there were any. */
function leftOutLine(count: number): Line[] {
  return count > 0 ? [line("ask.card.history.leftOut", { count })] : [];
}

// ---------------------------------------------------------------------------
// What changed since the last Take
// ---------------------------------------------------------------------------

/**
 * "What changed since the last Take?": this Take beside the last measured Take
 * before it on the same Exercise, each number from its own record (the stored
 * row's headline number, and this Take's check on the same metric and pass
 * mark). The tempo of each is said, so two numbers at two tempos are never
 * read as one change. No earlier measured Take: nothing to compare, said so.
 * Takes marked not fair are skipped, and counted.
 */
export function whatChanged(ctx: CoachContext): FactCard | NoCard {
  const here = lastTakeHere(ctx);
  const note = noteOf(ctx);
  if (!here || !note) return noTake();
  const { outcome, exercise } = here;
  const shape: CardShape = "what_changed";
  const unmeasured = unmeasuredTake(ctx, shape, outcome, note, exercise);
  if (unmeasured) return unmeasured;
  const take = outcome.takeNumber;
  const own = storedRow(ctx, outcome);
  if (own && markedNotFair(own)) {
    return { shape, lines: [line("ask.card.changed.thisUnfair", { take })], source: APP };
  }
  const history = historyOf(ctx, outcome);
  if (!history) return notSavedYet(outcome);
  let leftOut = 0;
  let before: PathTakeRow | null = null;
  for (const row of history.rows) {
    if (row.id === outcome.takeId || !measuredRow(row)) continue;
    if (markedNotFair(row)) {
      leftOut += 1;
      continue;
    }
    before = row;
    break;
  }
  // Takes on another variant passed over on the way to `before` (all of them when there is none).
  const startedAt = before?.startedAt ?? Number.NEGATIVE_INFINITY;
  const otherRows = history.otherNotes.filter((r) => r.id !== outcome.takeId && measuredRow(r) && r.startedAt > startedAt);
  const otherNotes = otherRows.length;
  if (!before) {
    // "No measured Take before it" would be false beside Takes left out as not fair, or
    // played on other notes: say those were all there is.
    // Takes on these notes left out as not fair come first (review askrest-2 M1): "the first measured
    // Take on these notes" would be false beside them; "the only ones on these notes were marked not
    // fair" is true with or without Takes on other notes.
    const first =
      leftOut > 0
        ? line("ask.card.changed.onlyUnfair", { take })
        : otherNotes > 0
          ? line("ask.card.changed.noneAlike", { take })
          : line("ask.card.changed.first", { take });
    return { shape, lines: [first, ...leftOutLine(leftOut), ...otherNotesLine(ctx, outcome, otherRows)], source: APP };
  }
  const lines: Line[] = [
    before.bpm === outcome.bpm
      ? line("ask.card.changed.sameTempo", { take, bpm: outcome.bpm })
      : line("ask.card.changed.tempo", { take, before: before.bpm, bpm: outcome.bpm }),
  ];
  // The number the stored Take kept (its headline), and this Take's check on
  // the same metric and the same pass mark: the only pair measured alike.
  const f = factsOf(before);
  const metric = f.headlineMetric;
  const kind = metric ? checkKind(metric) : null;
  const now = metric
    ? outcome.grade.checks.find((c) => c.metric === metric && c.min === f.headlineMin && c.max === f.headlineMax)
    : undefined;
  // Extra notes: each Take's count as its result printed it (e2e findings 2,
  // 28): the window's when that was a stretch, from the stored headline (the
  // pass mark's rate per four bars over that window), else the Take's own.
  const storedExtras = f.measures?.extras;
  const beforeValue =
    metric === "extraNotes"
      ? judgedBars(f.measures)
        ? typeof f.headlineValue === "number"
          ? shownValue({ metric, value: f.headlineValue }, f.measures)
          : null
        : typeof storedExtras === "number"
          ? storedExtras
          : null
      : metric && typeof f.headlineValue === "number"
        ? displayValue({ metric, value: f.headlineValue })
        : null;
  const nowValue = now ? shownValue(now, outcome.measures) : null;
  if (kind && beforeValue !== null && nowValue !== null) {
    lines.push(line(CHANGED_KEY[kind], { take, before: beforeValue, now: nowValue }));
    // A rate is the scorer's window's: where that is a stretch of the Take,
    // say which, for each (e2fd second review, item 2).
    const beforeBars = numberWindow({ metric: metric! }, f.measures);
    const nowBars = numberWindow({ metric: metric! }, outcome.measures);
    if (beforeBars) lines.push(line("ask.card.changed.barsBefore", { from: beforeBars.from, to: beforeBars.to }));
    if (nowBars) lines.push(line("ask.card.changed.barsNow", { take, from: nowBars.from, to: nowBars.to }));
  } else {
    lines.push(line("ask.card.changed.noPair", { take }));
  }
  const was = f.verdict === "passed";
  const is = outcome.grade.verdict === "passed";
  lines.push(
    line(
      was && is ? "ask.card.changed.verdict.bothPassed" : !was && !is ? "ask.card.changed.verdict.bothBelow" : is ? "ask.card.changed.verdict.nowPassed" : "ask.card.changed.verdict.nowBelow",
      { take },
    ),
  );
  lines.push(...leftOutLine(leftOut), ...otherNotesLine(ctx, outcome, otherRows));
  return { shape, lines, source: measured(outcome) };
}

// ---------------------------------------------------------------------------
// Am I improving
// ---------------------------------------------------------------------------

/** At least this many measured Takes before "am I improving" compares anything. */
export const IMPROVING_MIN_TAKES = 3;

/** A stored Take's evenness, as the result screen showed it: the scorer's check on the Exercise's first evenness pass mark. */
function evennessOfRow(row: PathTakeRow, exercise: Exercise): number | null {
  const f = factsOf(row);
  const bar = exercise.passBars.find((b) => b.metric === "timingEvenness");
  if (!bar) return null;
  const check = f.measures?.pass?.checks?.find((c) => c.metric === "timingEvenness" && c.overBars === bar.overBars);
  if (check && typeof check.measured === "number") return displayValue({ metric: "timingEvenness", value: check.measured });
  if (f.headlineMetric === "timingEvenness" && f.headlineMin === bar.min && typeof f.headlineValue === "number") {
    return displayValue({ metric: "timingEvenness", value: f.headlineValue });
  }
  return null;
}

/** Whether a stored Take earned a clean tempo: true, false, or null when the row cannot say. */
function earnedClean(row: PathTakeRow): boolean | null {
  const f = factsOf(row);
  if (f.verdict !== "passed") return false;
  if (f.newClean === true) return true;
  const counts = f.measures?.pass?.countsForCleanTempo;
  return typeof counts === "boolean" ? counts : null;
}

/**
 * "Am I improving?": the measured Takes of this Exercise the app keeps (its
 * 500-Take window), named as a window ("in your last N measured Takes"):
 * the tempo of the oldest and the newest, how many earned a clean tempo and
 * the fastest of those, and the evenness of the oldest, the newest and the
 * best. Fewer than three: says so. No verdict on the trend: the numbers.
 * Takes marked not fair are left out, and counted.
 */
export function improving(ctx: CoachContext): FactCard | NoCard {
  const here = lastTakeHere(ctx);
  if (!here) return noTake();
  const { outcome, exercise } = here;
  const shape: CardShape = "improving";
  const history = historyOf(ctx, outcome);
  if (!history) return notSavedYet(outcome);
  // One variant's Takes: another key or position is other notes (review c2b1b, item 1).
  const measuredRows = history.rows.filter(measuredRow);
  const window = measuredRows.filter((r) => !markedNotFair(r));
  const leftOut = measuredRows.length - window.length;
  const leftOutLines = [...leftOutLine(leftOut), ...otherNotesLine(ctx, outcome, history.otherNotes.filter(measuredRow))];
  if (window.length < IMPROVING_MIN_TAKES) {
    return {
      shape,
      lines: [line("ask.card.improving.tooFew", { count: window.length, need: IMPROVING_MIN_TAKES }), ...leftOutLines],
      source: APP,
    };
  }
  // Newest first, as the store keeps them.
  const newest = window[0];
  const oldest = window[window.length - 1];
  const lines: Line[] = [
    oldest.bpm === newest.bpm
      ? line("ask.card.improving.windowSame", { count: window.length, to: newest.bpm })
      : line("ask.card.improving.window", { count: window.length, from: oldest.bpm, to: newest.bpm }),
  ];
  const clean = window.map(earnedClean);
  // A row that cannot say whether it earned one: no count is said rather than a
  // wrong one, and the card says it can't count them (review c2b1b, item 6).
  if (clean.includes(null)) lines.push(line("ask.card.improving.cleanUnknown"));
  else {
    const earned = window.filter((_r, i) => clean[i] === true);
    lines.push(
      earned.length === 0
        ? line("ask.card.improving.cleanNone")
        : line("ask.card.improving.clean", { count: earned.length, bpm: Math.max(...earned.map((r) => r.bpm)) }),
    );
  }
  // Each figure with its own Take's tempo: two numbers at two tempos are never
  // read as one change, and "the oldest of those" is never the window's oldest
  // by mistake (review c2b1b, item 2).
  const even = window
    .map((r) => ({ value: evennessOfRow(r, exercise), bpm: r.bpm }))
    .filter((e): e is { value: number; bpm: number } => e.value !== null);
  if (even.length >= 2) {
    // `even` keeps the window's order: [0] the newest, the last the oldest; the best, the newest of its ties.
    const first = even[even.length - 1];
    const last = even[0];
    const best = even.reduce((b, e) => (e.value > b.value ? e : b), even[0]);
    lines.push(
      line("ask.card.improving.even", {
        count: even.length,
        first: first.value,
        firstBpm: first.bpm,
        last: last.value,
        lastBpm: last.bpm,
        best: best.value,
        bestBpm: best.bpm,
      }),
    );
  } else {
    lines.push(line("ask.card.improving.evenNone"));
  }
  lines.push(...leftOutLines);
  return { shape, lines, source: { kind: "measured" } };
}

// ---------------------------------------------------------------------------
// What the score is made of
// ---------------------------------------------------------------------------

/**
 * "What is the score made of?": the Exercise's pass mark, check by check, in
 * its own numbers; the tempo it is passed at and what a clean tempo takes;
 * then what it does not grade (`Exercise.notGraded`, `NOT_GRADED`). From the
 * Path, needs no Take. An Exercise the app does not grade says that alone.
 */
export function scoreMadeOf(ctx: CoachContext): FactCard | NoCard {
  const exercise = ctx.exercise;
  if (!exercise) return noTake();
  const shape: CardShape = "score_made_of";
  const source: BlockSource = { kind: "path" };
  if (exercise.grading !== "graded") {
    const key =
      exercise.grading === "practiceOnly"
        ? "ask.card.made.ungraded.practiceOnly"
        : exercise.grading === "landings"
          ? "ask.card.made.ungraded.landings"
          : "ask.card.made.ungraded.selfChecked";
    return { shape, lines: [line(key)], source };
  }
  const checks: Line[] = [];
  // A check with no words here (`checkKind` null: rests kept, scale notes, ...) is still a
  // check: counted and said as one, never dropped from the count (review c2b1b, item 5).
  let unnamed = 0;
  exercise.passBars.forEach((bar, i) => {
    const kind = namedCheck(bar.metric, exercise);
    const mark = displayBar(bar);
    if (checkKind(bar.metric) === null || (kind && mark === null)) {
      unnamed += 1;
      return;
    }
    if (!kind || mark === null) return;
    checks.push(line(MADE_KEY[kind], { bar: mark, over: overBarsOf(exercise, bar.metric, i) ?? bar.overBars }));
  });
  const total = checks.length + unnamed;
  const lines: Line[] = total > 0 ? [line("ask.card.made.intro", { count: total }), ...checks, ...unnamedLine(unnamed)] : [];
  lines.push(line("ask.card.made.clean", { need: CLEAN_TEMPO_MIN_BARS }));
  if (exercise.tempo.passAtBpm !== null) lines.push(line("ask.card.made.tempo", { passAt: exercise.tempo.passAtBpm }));
  for (const id of exercise.notGraded) {
    const key = NOT_PART_KEY[id];
    if (key && NOT_GRADED[id] !== undefined) lines.push(line(key));
  }
  return { shape, lines, source };
}

// ---------------------------------------------------------------------------
// How far the pass mark is
// ---------------------------------------------------------------------------

/**
 * "How far is the pass mark?": each check of the last Take against its pass
 * mark, in the Exercise's own numbers (the ones short of it first, with the
 * gap), the checks it could not measure as a count, and the tempo the
 * Exercise is passed at when the Take was slower. "Even" in milliseconds at
 * this tempo is not here (c2b2a's computed terms).
 */
export function passMarkDistance(ctx: CoachContext): FactCard | NoCard {
  const here = lastTakeHere(ctx);
  const note = noteOf(ctx);
  if (!here || !note) return noTake();
  const { outcome, exercise } = here;
  const shape: CardShape = "pass_mark_distance";
  const unmeasured = unmeasuredTake(ctx, shape, outcome, note, exercise);
  if (unmeasured) return unmeasured;
  const take = outcome.takeNumber;
  const short: Line[] = [];
  const met: Line[] = [];
  let notMeasured = 0;
  // A check the cards have no words for: counted and said, never skipped, so
  // no "none measured" line argues with a Take that was measured (review c2b1b, item 5).
  let unnamed = 0;
  // The checks are the scorer's window's. Where that is a stretch of the
  // Take, the card says so first, and the extra notes are that stretch's
  // count, named with it: "6 in Take 2, within the pass mark" was the
  // whole Take's six beside bars 3 to 6's verdict (e2fd second review, item 2).
  const bars = judgedBars(outcome.measures);
  outcome.grade.checks.forEach((c, i) => {
    if (checkKind(c.metric) === null) {
      unnamed += 1;
      return;
    }
    const kind = namedCheck(c.metric, exercise);
    if (!kind) return;
    // The number its result printed: on extra notes the window's count when
    // the window is a stretch, else the Take's (e2e findings 2, 28).
    const value = shownValue(c, outcome.measures);
    const mark = displayBar(c);
    if (c.met === null || value === null || mark === null) {
      notMeasured += 1;
      return;
    }
    const over = overBarsOf(exercise, c.metric, i) ?? 0;
    if (bars && kind === "extras") {
      const values = { take, value, bar: mark, over, from: bars.from, to: bars.to };
      (c.met ? met : short).push(line(c.met ? "ask.card.distance.barsExtras.met" : "ask.card.distance.barsExtras.short", values));
    } else if (c.met) met.push(line(MET_KEY[kind], { take, value, bar: mark, over }));
    else {
      const gap = mark - value;
      // Short of it by less than the rounding shows (84.6% against 85%): "just under",
      // never "85%, < 1 points short of 85%" (review c2b1b, item 6). Extra notes:
      // the Take's count against a mark per four bars, so no "N more" (not a measured difference).
      if (kind !== "extras" && gap < 1) short.push(line(UNDER_KEY[kind], { take, bar: mark }));
      else if (kind === "extras") short.push(line(SHORT_KEY[kind], { take, value, bar: mark, over }));
      else short.push(line(SHORT_KEY[kind], { take, value, bar: mark, over, count: gap }));
    }
  });
  const lines: Line[] = [...(bars && short.length + met.length > 0 ? [line("ask.card.distance.bars", { take, from: bars.from, to: bars.to })] : []), ...short, ...met];
  if (notMeasured > 0) lines.push(line("ask.card.distance.unmeasured", { take, count: notMeasured }));
  if (unnamed > 0) lines.push(line("ask.card.distance.unnamed", { take, count: unnamed }));
  const passAt = exercise.tempo.passAtBpm;
  if (passAt !== null && outcome.bpm < passAt) lines.push(line("ask.card.distance.tempo", { take, bpm: outcome.bpm, passAt }));
  if (lines.length === 0) lines.push(line("ask.card.distance.none", { take }));
  return { shape, lines, source: measured(outcome) };
}

function noTake(): NoCard {
  return { line: line("ask.card.notNow.noTake") };
}

/** The card's answer when the player is ungraded: no card about quality, said as one line. */
export const UNGRADED_LINE: Line = line("ask.card.notNow.ungraded");

export function isCard(x: FactCard | NoCard): x is FactCard {
  return "shape" in x;
}

// ---------------------------------------------------------------------------
// As blocks
// ---------------------------------------------------------------------------

/**
 * The card as the existing blocks: its sentences as a text block (one source
 * line under them, as in mocks 08 and 15), resolved with the source the app
 * attached. `word` puts a line in the player's language. A text block holds
 * at most `MAX_SENTENCE` characters (the catalogue's rule, which the resolver
 * enforces by dropping it), so a long card is cut between sentences into as
 * many blocks as it needs, never inside one.
 */
export function cardAnswer(card: FactCard, word: (l: Line) => string): ResolvedBlock[] {
  const sentences = card.lines.map((l) => word(l).trim()).filter((s) => s.length > 0);
  const texts: string[] = [];
  for (const s of sentences) {
    const last = texts.length - 1;
    if (last >= 0 && texts[last].length + 1 + s.length <= MAX_SENTENCE) texts[last] = `${texts[last]} ${s}`;
    // A sentence longer than a block (a Path's own words, quoted whole, leg
    // c2b2a) goes on in the next block, cut between words: never shortened.
    else texts.push(...pieces(s));
  }
  if (texts.length === 0) return [];
  const blocks: CoachBlock[] = texts.map((text) => ({ type: "text", text }));
  return resolveCoachAnswer({ blocks }, {}, { source: card.source }).blocks;
}

/**
 * A passage in pieces of at most `MAX_SENTENCE` characters: cut after the
 * last sentence end that fits (pol2 extras A1: a German Path passage was cut
 * mid-sentence, "…an die du denken musst," / "das Timing."), else at a space,
 * else (a word longer than a block) at the limit.
 */
function pieces(s: string): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > MAX_SENTENCE) {
    const end = lastSentenceEnd(rest, MAX_SENTENCE);
    const space = rest.lastIndexOf(" ", MAX_SENTENCE);
    const cut = end > 0 ? end : space > 0 ? space : MAX_SENTENCE;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

/**
 * Where the last whole sentence of `text` that ends within `limit` characters
 * ends (the index after its mark and any closing quote), or 0. A mark counts
 * when a space follows it (".", "!", "?", "…"), or always for the full-width
 * marks of Chinese and Japanese ("。", "！", "？").
 */
function lastSentenceEnd(text: string, limit: number): number {
  for (let i = Math.min(limit, text.length) - 1; i > 0; i--) {
    const ch = text[i];
    let j = i + 1;
    const fullWidth = "。！？".includes(ch);
    if (!fullWidth && !".!?…".includes(ch)) continue;
    // A closing quote after the mark stays with its sentence (German closes with “).
    while (j < text.length && "\"”’“»」』)".includes(text[j])) j++;
    if (j > limit) continue;
    if (fullWidth || text[j] === " ") return j;
  }
  return 0;
}

/**
 * What Ask draws of an answer: a text block with no source is not rendered
 * (guardrail 2). Other blocks (a drawing, a button) carry no source line of
 * their own and pass.
 */
export function askCardBlocks(blocks: readonly ResolvedBlock[]): ResolvedBlock[] {
  return blocks.filter((b) => b.type !== "text" || b.source !== undefined);
}
