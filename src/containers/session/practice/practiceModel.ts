/**
 * The practice screens' instruction, as data (the panel's redesign,
 * 2026-11-17): every view carries WHERE, WHEN and WHAT NEXT on its own.
 *
 * Pure, so the arithmetic is tested without a browser. `NeckInstruction.tsx`
 * draws it; `useTimedPosition.ts` gives a warm-up the position a Take gets from
 * the engine.
 *
 * The neck as the instruction:
 * - a number on a dot is always a FINGER, as in a chord or scale diagram
 *   (1 index to 4 little finger, 0 an open string), never the order: the owner
 *   read the old order numbers as fingers (2026-11-18). Where the fingering is
 *   not certain the dot carries no number rather than a guess (`fingering`);
 * - the order is shown in time, never drawn: the Watch preview before the
 *   start, and NOW and NEXT once it runs: the note to play NOW is solid
 *   amber, the NEXT one an amber outline;
 * - the notes just played keep the colour of their verdict for a moment,
 *   where there is one (a Take); with none (a warm-up) they go quiet;
 * - the rest of the shape stays on the neck, quiet (`box`), so the hand still sees
 *   where it is. Letters only on a theory Exercise, where the note's name is
 *   the lesson.
 */
import type { NeckKind, NeckNote, NeckView } from "../../../stage3d/api";
import type { HandPosition } from "../../../paths/format";
import { fingerPlan, fingersByPlace, shiftPlaces, type FingerNote } from "../../../paths/fingering";
import type { BeatPosition } from "../../../songs/position";
import type { TakePlan } from "../../../session/take";
import { TICKS_PER_QUARTER } from "../../../songs/types";
import type { RunwayModel } from "../highway/runwayModel";
import { isStrum } from "../tabstrip/tabStripModel";

type Place = { string: number; fret: number };
type Onsets = RunwayModel["onsets"];

const key = (p: Place) => `${p.string}:${p.fret}`;

/**
 * The fingers by place (`fingering`), and the places the hand shifts on with
 * the finger the place shows (`shifts`): the quiet shape marks those
 * (`NeckNote.shift`, acceptance 5, P2-4).
 */
export type PlaceFingers = Map<string, string> & { shifts?: ReadonlySet<string> };

/** Whether a quiet dot carries the shift mark: only under the finger it shows. */
const shiftAt = (fingers: ReadonlyMap<string, string> | null, k: string) =>
  !!(fingers as PlaceFingers | null)?.shifts?.has(k) && fingers?.has(k) === true;

/** How many notes behind NOW keep their verdict's colour. */
export const PLAYED_SHOWN = 2;

/**
 * The neck while the pattern runs.
 *
 * `index` is the onset to play now (`nextOnsetIndex`). `verdicts` maps an
 * onset id to the colour its verdict earned; a warm-up passes none. What is
 * NOW wins a place, then NEXT, then a verdict, then the quiet shape.
 */
export function nowNextNeck(
  shape: readonly NeckNote[],
  onsets: Onsets,
  index: number,
  verdicts: ReadonlyMap<number, NeckKind> | null = null,
  theory = false,
  fingers: ReadonlyMap<string, string> | null = null,
  /** The fingers an onset is played with, where they differ from the place's usual one (`onsetFingers`). */
  byOnset: readonly (ReadonlyMap<string, string> | undefined)[] | null = null,
  /** The next onset's own fingers where it is another chord (its bar's shape): a finger that stays but changes gets "→n". */
  nextFingers: ReadonlyMap<string, string> | null = null,
): NeckNote[] {
  const kinds = new Map<string, { kind: NeckKind; label?: string; badge?: string }>();
  const put = (places: readonly Place[] | undefined, kind: NeckKind, label?: (p: Place) => string | undefined) => {
    for (const p of places ?? []) {
      const k = key(p);
      if (!kinds.has(k)) kinds.set(k, { kind, label: label?.(p) });
    }
  };
  // The finger used at that moment: on a one-string run one fret can take two fingers.
  const fingerAt = (i: number) => (p: Place) => byOnset?.[i]?.get(key(p)) ?? fingers?.get(key(p));
  put(onsets[index]?.places, "now", fingerAt(index));
  // NEXT is drawn only where something changes (w3-neck mocks, item 1): a
  // place NOW already holds stays NOW, and where the next chord holds it with
  // another finger, NOW carries that finger as "→n".
  const nextFinger = (p: Place) => byOnset?.[index + 1]?.get(key(p)) ?? nextFingers?.get(key(p)) ?? fingers?.get(key(p));
  for (const p of onsets[index + 1]?.places ?? []) {
    const k = key(p);
    const held = kinds.get(k);
    if (!held) {
      kinds.set(k, { kind: "next", label: nextFinger(p) });
      continue;
    }
    const f = nextFinger(p);
    if (held.kind === "now" && f && held.label && f !== held.label && f !== "0") held.badge = f;
  }
  if (verdicts) {
    for (let i = index - 1; i >= Math.max(0, index - PLAYED_SHOWN); i--) {
      const kind = verdicts.get(onsets[i].id);
      // A played note keeps its finger: the colour is the verdict, the number the hand.
      if (kind) put(onsets[i].places, kind, fingerAt(i));
    }
  }
  const out: NeckNote[] = shape.map((n) => {
    const hit = kinds.get(key(n));
    if (hit) return { ...n, kind: hit.kind, label: hit.label, ...(hit.badge ? { badge: hit.badge } : {}) };
    const label = fingers?.get(key(n)) ?? (theory ? n.label : undefined);
    return { ...n, kind: "box", label, ...(shiftAt(fingers, key(n)) ? { shift: true } : {}) };
  });
  // NOW and NEXT are on the neck even when the shape somehow lacks them.
  const seen = new Set(shape.map(key));
  for (const [k, v] of kinds) {
    if (seen.has(k) || (v.kind !== "now" && v.kind !== "next")) continue;
    const [s, f] = k.split(":").map(Number);
    if (s >= 1 && s <= 6) out.push({ string: s as NeckNote["string"], fret: f, kind: v.kind, label: v.label, ...(v.badge ? { badge: v.badge } : {}) });
  }
  // A muted string whose open token is already drawn (NEXT's open string: the next chord rings it) keeps the token.
  const drawnAt = new Set(out.filter((n) => n.kind === "now" || n.kind === "next").map((n) => `${n.string}:${n.fret}`));
  return [...out, ...mutesFor(onsets[index]?.places).filter((m) => !drawnAt.has(`${m.string}:0`))];
}

/**
 * A strummed NOW's muted strings (`isStrum`): each string it does not play,
 * a quiet cross where its open token would be (w3-neck mocks, item 14).
 */
export function mutesFor(places: readonly Place[] | undefined): NeckNote[] {
  if (!isStrum(places)) return [];
  const played = new Set((places ?? []).map((p) => p.string));
  const out: NeckNote[] = [];
  for (let s = 1; s <= 6; s++) if (!played.has(s)) out.push({ string: s as NeckNote["string"], fret: 0, kind: "mute" });
  return out;
}

/**
 * Before the start: the pattern with its fingers. The first note is NOW
 * ("start here"); the rest of the pattern is the quiet outline, each dot with
 * its finger where it is known. The order is not on the dots, and not drawn:
 * the Watch preview plays it (`watchIndex`).
 */
export function readyNeck(
  shape: readonly NeckNote[],
  onsets: Onsets,
  fingers: ReadonlyMap<string, string>,
  theory = false,
): NeckNote[] {
  // A strum starts on all of its strings: the whole first chord is NOW, as
  // it is once the pattern runs. A single note or a double stop: its first place.
  const firstPlaces = onsets[0]?.places ?? [];
  const first = new Set((isStrum(firstPlaces) ? firstPlaces : firstPlaces.slice(0, 1)).map(key));
  const played = new Set<string>();
  for (const o of onsets) for (const p of o.places) played.add(key(p));
  return [...shape.map((note): NeckNote => {
    const k = key(note);
    if (!played.has(k)) return { ...note, kind: "dim", label: theory ? note.label : undefined };
    const kind: NeckKind = first.has(k) ? "now" : "box";
    return {
      ...note,
      kind,
      label: fingers.get(k) ?? (theory ? note.label : undefined),
      ...(kind === "box" && shiftAt(fingers, k) ? { shift: true } : {}),
    };
  }), ...mutesFor(firstPlaces)];
}

/**
 * The fingers, by place ("string:fret" to "1".."4", or "0" for an open
 * string), as a chord or scale diagram writes them. The rules are a
 * teacher's, written out in `paths/fingering.ts`: one finger per fret from the
 * hand's position, the little finger's stretch, 1-2-4 on a stretched string,
 * the fewest shifts for a hand that moves (never inside a hammer or pull, a
 * slide keeping its finger), bends on the ring finger, and the content's own
 * finger (`PathNote.finger`) over all of them. A tapped note is the picking
 * hand's and gets no number; a note a still hand cannot reach gets none.
 */
export function fingering(
  notes: readonly FingerNote[],
  position: HandPosition | undefined,
): PlaceFingers {
  const out: PlaceFingers = fingersByPlace(notes, position);
  const shifts = new Set<string>();
  for (const [k, f] of shiftPlaces(notes, position)) if (out.get(k) === f) shifts.add(k);
  if (shifts.size) out.shifts = shifts;
  return out;
}

/**
 * Which onset is sounding at `tick`: the last one at or before it, -1 before
 * the first (a count-in). The listen demo's NOW, from the engine's position.
 */
export function soundingIndex(onsets: readonly { tick: number }[], tick: number): number {
  let index = -1;
  for (let i = 0; i < onsets.length; i++) {
    if (onsets[i].tick <= tick) index = i;
    else break;
  }
  return index;
}

/**
 * The finger each onset of a Take is played with, place by place: the Exercise's
 * own fingering note by note (`fingerPlan`), found again in the Take by the
 * onset's tick within the pattern. The quiet shape shows a place's usual finger
 * (`fingering`); NOW, NEXT and the notes just played show this one, so a fret
 * played by two fingers in a one-string run lights the right one at its moment
 * (fingering audit 2).
 */
export function onsetFingers(
  notes: readonly FingerNote[],
  position: HandPosition | undefined,
  onsets: Onsets,
  startTick: number,
  passTicks: number,
): (Map<string, string> | undefined)[] {
  const plan = fingerPlan(notes, position);
  const perNote = new Map<string, string>();
  notes.forEach((n, i) => {
    const f = plan[i].finger;
    if (f !== null) perNote.set(`${n.tick ?? 0}|${key(n)}`, String(f));
  });
  const span = Math.max(1, passTicks);
  return onsets.map((o) => {
    const rel = (((o.tick - startTick) % span) + span) % span;
    const out = new Map<string, string>();
    for (const p of o.places) {
      const f = perNote.get(`${rel}|${key(p)}`);
      if (f !== undefined) out.set(key(p), f);
    }
    return out.size ? out : undefined;
  });
}

/**
 * A chord Exercise, bar by bar (card #74): the notes of each bar of one pass,
 * and which bar an onset is in.
 *
 * "E minor, A minor, C" drew all three shapes on the neck at once, one over
 * another: the neck's quiet shape was every place the Exercise ever plays.
 * That is right for a scale or a lick, where the shape is one hand position,
 * and wrong for strummed chords, where each bar is a different grip. So for
 * an Exercise with strums in it (an onset of three strings or more) whose
 * bars do not all hold the same places, the shape is the bar's own.
 *
 * Null for everything else: a single-note pattern, or one chord throughout.
 */
export type BarShapes<N> = {
  /** The notes of each bar of one pass, in bar order. */
  bars: N[][];
  /** The bar of the pass an onset falls in (the Take's later passes wrap). */
  barOf: (onsetIndex: number) => number;
};

export function barShapes<N extends { string: number; fret: number; tick?: number }>(
  notes: readonly N[],
  onsets: Onsets,
  startTick: number,
  barLength: number,
  barCount: number,
): BarShapes<N> | null {
  const count = Math.max(1, Math.floor(barCount));
  if (!(barLength > 0) || count < 2) return null;
  if (!onsets.some((o) => o.places.length >= 3)) return null;
  const bars: N[][] = Array.from({ length: count }, () => []);
  for (const n of notes) {
    const b = Math.floor((n.tick ?? 0) / barLength);
    if (b >= 0 && b < count) bars[b].push(n);
  }
  const places = (bar: readonly N[]) => [...new Set(bar.map(key))].sort().join(" ");
  const first = places(bars[0]);
  if (bars.every((bar) => places(bar) === first)) return null;
  const span = count * barLength;
  return {
    bars,
    barOf: (i) => {
      const tick = onsets[Math.max(0, Math.min(i, onsets.length - 1))]?.tick ?? startTick;
      const rel = (((tick - startTick) % span) + span) % span;
      return Math.min(count - 1, Math.floor(rel / barLength));
    },
  };
}

/**
 * The Watch preview's position: which onset sounds at `ms` into the preview,
 * looping over the pattern from its first bar to its end at `bpm`. -1 before
 * the first note of a pass.
 */
export function watchIndex(
  model: Pick<RunwayModel, "onsets" | "barTicks" | "endTick">,
  ms: number,
  bpm: number,
  perQuarter: number,
): { index: number; tick: number } {
  const start = model.barTicks[0] ?? model.onsets[0]?.tick ?? 0;
  const span = Math.max(1, model.endTick - start);
  const ticks = (ms / 60_000) * Math.max(1, bpm) * perQuarter;
  const tick = start + (ticks % span);
  let index = -1;
  for (let i = 0; i < model.onsets.length; i++) {
    if (model.onsets[i].tick <= tick) index = i;
    else break;
  }
  return { index, tick };
}

/**
 * The finger for a fret, when the Exercise says where the hand sits and that
 * it does not shift: one finger per fret from the index at `position.fret`.
 * Null for an open string, a shifting hand, or a fret outside the four.
 */
export function fingerFor(position: HandPosition | undefined, fret: number): number | null {
  if (!position || position.shifts !== "none" || fret <= 0) return null;
  const base = Math.max(1, position.fret);
  const finger = fret - base + 1;
  return finger >= 1 && finger <= 4 ? finger : null;
}

/** How many frets the camera keeps in view while a pattern runs. */
export const WINDOW_FRETS = 7;

/**
 * The fewest frets a still picture of a pattern shows: the pattern's own
 * frets with one either side, widened to this. The ready neck, and the camera
 * all through a pattern that fits, so it never moves or zooms out at Start.
 */
export const SPAN_FRETS = 5;

/** A window of about `width` frets holding `lo`..`hi`, with a fret of air either side where it fits. */
export function windowOver(lo: number, hi: number, width = WINDOW_FRETS): { from: number; to: number } {
  let from = Math.max(0, lo - 1);
  let to = Math.min(24, Math.max(hi + 1, from + width));
  if (to - from < width) from = Math.max(0, to - width);
  return { from, to };
}

/**
 * Where the camera sits for each bar: about seven frets around the action,
 * moved only on a bar line and only when the bar's notes would not fit where
 * it already is. So it pans at most once a bar, and not at all when the whole
 * pattern fits.
 *
 * Index 0 is the count-in and the first bar; one entry per bar after that.
 */
export function cameraPlan(model: Pick<RunwayModel, "onsets" | "barTicks">, width = WINDOW_FRETS): { from: number; to: number }[] {
  const bars = Math.max(1, model.barTicks.length - 1);
  const fretsIn = (b: number) => {
    const start = model.barTicks[b] ?? 0;
    const end = model.barTicks[b + 1] ?? Number.POSITIVE_INFINITY;
    const out: number[] = [];
    for (const o of model.onsets) {
      if (o.tick < start || o.tick >= end) continue;
      // Open strings count: a ring at the nut must be in the picture (SES-7).
      for (const p of o.places) if (p.fret >= 0) out.push(p.fret);
    }
    return out;
  };
  // The whole pattern in one window when it nearly fits: the camera then never
  // moves while it runs, and never zooms out under the player (SES-7).
  const all: number[] = [];
  for (const o of model.onsets) for (const p of o.places) if (p.fret >= 0) all.push(p.fret);
  // Framed as the ready screen frames it (the pattern's frets and one either
  // side), so Start neither moves the camera nor zooms out on a narrow window.
  if (all.length > 0 && Math.max(...all) - Math.min(...all) <= width) {
    const one = windowOver(Math.min(...all), Math.max(...all), Math.min(width, SPAN_FRETS));
    return Array.from({ length: bars }, () => one);
  }
  const plan: { from: number; to: number }[] = [];
  let current: { from: number; to: number } | null = null;
  for (let b = 0; b < bars; b++) {
    const frets = fretsIn(b);
    if (frets.length > 0) {
      const lo = Math.min(...frets);
      const hi = Math.max(...frets);
      if (!current || lo < current.from || hi > current.to) current = windowOver(lo, hi, width);
    }
    plan.push(current ?? windowOver(0, 4, width));
  }
  return plan;
}

/** The zoom view a camera window asks for. */
export function windowView(w: { from: number; to: number }): NeckView {
  return { kind: "zoom", from: w.from, to: w.to };
}

/** Which bar a tick is in (0 through the count-in), by the model's bar lines. */
export function barAt(barTicks: readonly number[], tick: number): number {
  let bar = 0;
  for (let i = 0; i < barTicks.length - 1; i++) {
    if (tick >= barTicks[i]) bar = i;
    else break;
  }
  return bar;
}

/**
 * The beat of the bar a tick falls on, 0-based. Through the count-in it
 * counts the count-in's own bar, so the dots count the player in.
 */
export function beatInBar(model: Pick<RunwayModel, "barTicks" | "barLength" | "countInTicks">, tick: number, perQuarter: number): number {
  const first = model.barTicks[0] ?? 0;
  const start = tick < first ? model.countInTicks : model.barTicks[barAt(model.barTicks, tick)];
  const beats = Math.max(1, Math.round(model.barLength / perQuarter));
  return Math.max(0, Math.min(beats - 1, Math.floor((tick - start) / perQuarter)));
}

// ─── A warm-up's position, from the click ────────────────────────────────

/**
 * What a warm-up has to work with: the engine plays only the click, so there
 * is no song position. The click's own beats are: each `beat` event says
 * which beat it is (`beat`, counting from the start) and which tick of it
 * (`subdivision`, 0 on the beat). That is enough to give the pattern a
 * position without asking the engine for anything.
 */
export type ClickBeat = { beat: number; subdivision: number; isDownbeat: boolean };

export type WarmupClock = {
  /** The pattern's first tick in the score (its first bar's start). */
  start: number;
  /** One pass of the pattern, in ticks. The position wraps here: a loop seam. */
  passTicks: number;
  /** Ticks to the quarter note: one click beat. */
  perQuarter: number;
  /** Beats of count-in before the first note (one bar of the click). */
  countInBeats: number;
};

/** One pass of a warm-up's pattern, from its Take. */
export function warmupClockOf(take: TakePlan): WarmupClock {
  const score = take.score;
  const perQuarter = score.ticksPerQuarter > 0 ? score.ticksPerQuarter : TICKS_PER_QUARTER;
  const first = score.bars[take.range.startBar] ?? score.bars[0];
  const start = first?.startTick ?? 0;
  const barTicks = first?.lengthTicks || perQuarter * 4;
  const own = Math.max(1, take.exercise.bars);
  const lastBar = score.bars[take.range.endBar] ?? score.bars[score.bars.length - 1];
  const written = lastBar ? lastBar.startTick + lastBar.lengthTicks - start : barTicks * own;
  return {
    start,
    // The pattern repeats every `exercise.bars` bars, whatever the Take wrote
    // out; never longer than what is written.
    passTicks: Math.max(perQuarter, Math.min(written, barTicks * own)),
    perQuarter,
    // The click is set to 4/4 for a warm-up (`setBeatGroups([4])`): one bar of it.
    countInBeats: 4,
  };
}

/** Practice can place the cursor inside a count-in even before the first song tick. */
export type PracticePosition = BeatPosition & { countInTick?: number };

export function practiceReportTick(beat: PracticePosition | null): number | null {
  if (!beat) return null;
  return beat.songCountIn ? beat.countInTick ?? null : beat.songTick;
}

/**
 * The position a click beat puts a warm-up at, in the shape a Take's engine
 * report has, so the neck, the runway and the tab follow it the same way.
 *
 * `beatsIn` is how many beats have sounded since the first one counted (0 on
 * that first beat). The first `countInBeats` are the count-in; then the
 * pattern runs and wraps on every pass, `songPass` counting the passes.
 */
export function warmupPosition(clock: WarmupClock, beatsIn: number): PracticePosition {
  if (beatsIn < clock.countInBeats) {
    return {
      songBar: null, songTick: 0, songPass: 0, songCountIn: true,
      countInTick: clock.start + (beatsIn - clock.countInBeats) * clock.perQuarter,
    };
  }
  const into = (beatsIn - clock.countInBeats) * clock.perQuarter;
  const pass = clock.passTicks > 0 ? Math.floor(into / clock.passTicks) : 0;
  const at = clock.passTicks > 0 ? into - pass * clock.passTicks : into;
  return { songBar: 0, songTick: clock.start + at, songPass: pass, songCountIn: false };
}
