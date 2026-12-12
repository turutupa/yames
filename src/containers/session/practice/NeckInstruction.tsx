/**
 * The neck as the instruction (the panel's redesign, 2026-11-17): WHERE, WHEN
 * and WHAT NEXT on the neck alone, for a warm-up and for a Take.
 *
 * - A number on a dot is a FINGER, never the order (the owner, 2026-11-18):
 *   1 to 4 index to little finger, 0 an open string, nothing where it is not
 *   certain (`fingering`).
 * - Before the start, a static diagram: the pattern with its fingers and a
 *   "start here" pill on the first note, nothing else drawn (the owner,
 *   2026-11-18: an order line was confusing). The order is shown in time:
 *   the Watch preview lights the notes in order at the tempo, looping.
 *   With Sound on (card #28, the default) Watch plays them too: one pass on
 *   the engine after a bar of count-in, the neck lit from the engine's song
 *   position rather than a timer, then it stops and offers "Watch again".
 * - While it runs, the note to play NOW is solid amber; an approach ring
 *   closes on it as its beat arrives. NEXT is an amber outline marked "next"
 *   (no fret numbers after it: a number on the neck is a finger). The notes
 *   just played keep their verdict's colour and their finger (a Take); four
 *   beat dots count the bar under the neck.
 * - The camera holds about seven frets around the action and moves only on a
 *   bar line, and only when the bar would not fit (`cameraPlan`).
 *
 * Cheap on purpose: the position runs on `requestAnimationFrame` as
 * arithmetic, and the neck is told something only when it changes, once per
 * note (`setNotes`) and at most once per bar (`setView`). The stage stays
 * on-demand, at the Take's rate for the run (`useNeckTake`, `stage3d/takeRate.ts`:
 * the display's, or 30 where the machine should not be asked). The overlay is
 * DOM hung on `project()`, so the SVG fallback gets exactly the same states.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNeck } from "../../../stage3d/api";
import { stripHeight } from "../../../stage3d/controller";
import { REST_D, markerExtent } from "../../../stage3d/neckTheme";
import type { NeckKind, NeckView } from "../../../stage3d/api";
import { TICKS_PER_QUARTER } from "../../../songs/types";
import type { TakePlan } from "../../../session/take";
import { TAKE_COUNT_IN_BARS } from "../../../session/take";
import type { TimingMark } from "../../songs/review/marks";
import { kindOfMark, neckNotesOf, useNeckTake } from "../hooks/useNeck";
import { chordOfOnset, nextOnsetIndex, runwayModel } from "../highway/runwayModel";
import {
  barAt,
  barShapes,
  beatInBar,
  cameraPlan,
  fingering,
  nowNextNeck,
  onsetFingers,
  type PracticePosition,
  readyNeck,
  SPAN_FRETS,
  soundingIndex,
  windowOver,
  windowView,
} from "./practiceModel";
import { usePracticeCursor } from "./usePracticeCursor";
import { StrumGlyph } from "../tabstrip/TabStrip";
import { isStrum } from "../tabstrip/tabStripModel";
import { LegendMarker } from "./LegendMarker";
import { WatchControls } from "./WatchControls";
import type { WatchControl } from "./useWatch";

/** The row under the neck for the beat counter and the key, kept out of the neck's frame. */
const FOOT_PX = 34;

/**
 * The approach ring (w3-neck mocks, item 15): a solid thin accent line that
 * starts at 0.57 string spacings and closes on NOW's 0.43, so it never reaches
 * a 0.78 neighbour one string away (which begins at 0.61).
 */
const RING_START_SP = 0.57;

const NO_LIGHTS: ReadonlyMap<number, TimingMark> = new Map();

function sameView(a: NeckView | null, b: NeckView): boolean {
  return !!a && a.kind === "zoom" && b.kind === "zoom" && a.from === b.from && a.to === b.to;
}

function reducedMotion(): boolean {
  try {
    return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export type NeckInstructionProps = {
  take: TakePlan;
  /** The pattern is running (a warm-up after Start, a Take after Start). */
  running: boolean;
  /** Where it is: the engine's report for a Take, the click's for a warm-up. */
  beat: PracticePosition | null;
  /** The engine is playing it. */
  playing: boolean;
  paused?: boolean;
  /** Verdicts so far, by onset id: a Take's lights. A warm-up has none. */
  lights?: ReadonlyMap<number, TimingMark>;
  /** Pluck each heard note (a Take, the neck view): the stage's own feedback. */
  pluck?: boolean;
  /** A theory Exercise: the quiet shape keeps its letters. */
  theory?: boolean;
  /** Extra class on the wrapper (flex sizing per screen). */
  className?: string;
  /**
   * Watch (the screen's, `useWatch`): the demo on the engine with Sound on,
   * the silent preview with it off; either way a position this neck follows.
   * Absent, there is no Watch.
   */
  watch?: WatchControl;
};

export function NeckInstruction({
  take,
  running,
  beat,
  playing,
  paused,
  lights = NO_LIGHTS,
  pluck = false,
  theory = false,
  className,
  watch,
}: NeckInstructionProps) {
  const { t } = useTranslation();
  const neck = useNeck();
  const wrap = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLElement>(null);
  const nowTag = useRef<HTMLSpanElement>(null);
  /** The chord being played, by name, in the foot (w3-neck2 C1): written when NOW moves, never per frame. */
  const chordNow = useRef<HTMLSpanElement>(null);
  const nextTag = useRef<HTMLSpanElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const strumNow = useRef<HTMLSpanElement>(null);

  const notes = take.exercise.notes;
  const shape = useMemo(() => neckNotesOf(notes, "aim"), [notes]);
  const model = useMemo(() => runwayModel(take, TAKE_COUNT_IN_BARS), [take]);
  const plan = useMemo(() => cameraPlan(model), [model]);
  const perQuarter = take.score.ticksPerQuarter > 0 ? take.score.ticksPerQuarter : TICKS_PER_QUARTER;
  const beats = Math.max(1, Math.round(model.barLength / perQuarter));
  const position = take.exercise.position;
  const fingers = useMemo(() => fingering(notes, position), [notes, position]);
  // The finger at each onset, where a place is played by more than one (a one-string run).
  const byOnset = useMemo(
    () => onsetFingers(notes, position, model.onsets, model.barTicks[0] ?? 0, Math.max(1, take.exercise.bars) * model.barLength),
    [notes, position, model, take.exercise.bars],
  );
  // Which way NOW's strum goes, in the foot (card #78): a chord Exercise only.
  const strumKinds = useMemo(
    () => [...new Set(model.onsets.flatMap((o) => (o.strum ? [o.strum] : [])))].sort(),
    [model],
  );
  const hasFingers = useMemo(() => [...fingers.values()].some((f) => f !== "0"), [fingers]);
  // Strummed chords that change (card #74): the shape and its fingers are the
  // bar's own, never every chord of the Exercise at once. NOW is the strum,
  // NEXT the next one, which on the last strum of a bar is the next chord's
  // outline: where the fingers go, shown as the change comes.
  const chords = useMemo(() => {
    const by = barShapes(notes, model.onsets, model.barTicks[0] ?? 0, model.barLength, take.exercise.bars);
    if (!by) return null;
    return {
      barOf: by.barOf,
      shapes: by.bars.map((bar) => neckNotesOf(bar, "aim")),
      fingers: by.bars.map((bar) => fingering(bar, position)),
    };
  }, [notes, model, take.exercise.bars, position]);
  /** The chord a strum at onset `index` belongs to, by name, where the Exercise names its chords (one per bar). */
  const chordNames = take.exercise.chords;
  // The Runway's own reading (`chordOfOnset`), so the two views always name
  // the same chord, a one-bar Exercise included (final panel T5).
  const chordAt = useCallback(
    (index: number): string | null => chordOfOnset(model, chordNames, take.exercise.bars, index),
    [model, chordNames, take.exercise.bars],
  );
  /** The quiet shape and its fingers while onset `index` is NOW. */
  const shapeAt = useCallback(
    (index: number) => {
      if (!chords) return { sh: shape, fg: fingers };
      const b = chords.barOf(index);
      return { sh: chords.shapes[b] ?? shape, fg: chords.fingers[b] ?? fingers };
    },
    [chords, shape, fingers],
  );
  /** The shape on the neck now: what the overlay's pills keep clear of. */
  const drawn = useRef(shape);

  // Ready: the whole pattern in view. Running: the bar's window.
  const whole = useMemo<NeckView>(() => {
    // Open strings included, so a "start here" at the nut is on the neck (SES-7).
    const frets = notes.map((n) => n.fret).filter((f) => f >= 0);
    return frets.length ? windowView(windowOver(Math.min(...frets), Math.max(...frets), SPAN_FRETS)) : { kind: "zoom", from: 0, to: 5 };
  }, [notes]);

  // What is on screen now, read and written by the frame loop alone.
  const shown = useRef<{ index: number; bar: number; beat: number; view: NeckView | null }>({
    index: -1,
    bar: -1,
    beat: -1,
    view: null,
  });

  const verdicts = useMemo(() => {
    const map = new Map<number, NeckKind>();
    for (const [id, mark] of lights) {
      const kind = kindOfMark(mark);
      if (kind) map.set(id, kind);
    }
    return map;
  }, [lights]);
  /** Watch: the demo or the silent preview, and the neck follows its position. */
  const showing = !running && !!watch?.showing;
  const latest = useRef({ verdicts, model, shapeAt, theory, running, byOnset, chordAt });
  latest.current = { verdicts, model, shapeAt, theory, running, byOnset, chordAt };

  /**
   * "start here", before the start: a pill in the gap between two strings,
   * beside the first note on the side the next one is not, and never on a dot
   * of the pattern. The first spot that is clear wins; with none, the one
   * beside the note away from the next.
   */
  const placeStart = useCallback(
    (tag: HTMLElement, box: DOMRect, now: { x: number; y: number; r: number }) => {
      const m = latest.current.model;
      const sh = drawn.current;
      const first = m.onsets[0]?.places[0];
      const k0 = first ? `${first.string}:${first.fret}` : "";
      const second = m.onsets.map((o) => o.places[0]).find((p) => p && `${p.string}:${p.fret}` !== k0);
      const w = tag.offsetWidth || 90;
      const h = tag.offsetHeight || 24;
      const local = (s0: number, f: number) => {
        const pt = neck.project(s0, f);
        return pt ? { x: pt.x - box.left, y: pt.y - box.top, r: pt.r } : null;
      };
      const to = second ? local(second.string, second.fret) : null;
      const away = to && to.x > now.x ? -1 : 1;
      // The string lines either side of the note, at its fret.
      const gaps: number[] = [];
      if (first) {
        for (const d of [1, -1]) {
          const o = local(first.string + d, first.fret);
          if (o) gaps.push((now.y + o.y) / 2);
        }
      }
      const dotsAt = sh.map((n) => local(n.string, n.fret)).filter((p): p is { x: number; y: number; r: number } => !!p);
      const clear = (cx: number, cy: number) => {
        const x1 = cx - w / 2 - 3;
        const x2 = cx + w / 2 + 3;
        const y1 = cy - h / 2 - 2;
        const y2 = cy + h / 2 + 2;
        if (x1 < 2 || x2 > box.width - 2 || y1 < 2 || y2 > box.height - 2) return false;
        for (const d of dotsAt) {
          const nx = Math.max(x1, Math.min(d.x, x2));
          const ny = Math.max(y1, Math.min(d.y, y2));
          if (Math.hypot(d.x - nx, d.y - ny) < d.r * 1.35 + 4) return false;
        }
        return true;
      };
      const side = now.r * 1.5 + 6 + w / 2;
      const tries: { x: number; y: number }[] = [];
      for (const dir of [away, -away]) for (const g of gaps) tries.push({ x: now.x + dir * side, y: g });
      for (const g of gaps) tries.push({ x: now.x, y: g + (g > now.y ? h / 2 + 2 : -h / 2 - 2) });
      const found = tries.find((p) => clear(p.x, p.y));
      // Said on the tag, so the layout gates can ask whether it found room.
      tag.toggleAttribute("data-clear", !!found);
      const pick = found ?? tries[0] ?? { x: now.x, y: now.y + Math.max(20, now.r * 2.1) + h / 2 };
      tag.style.left = `${pick.x}px`;
      tag.style.top = `${pick.y}px`;
      tag.style.transform = "translate(-50%, -50%)";
    },
    [neck],
  );

  /** Hang the DOM overlay on the places NOW and NEXT stand on. */
  const placeOverlay = useCallback(
    (index: number, msToDue: number | null) => {
      const box = wrap.current?.getBoundingClientRect();
      // Everything measured is read here, before anything below is written:
      // the "next" tag's size, read after the ring had been moved, was a
      // forced layout of the whole Take screen at every note (2026-11-19).
      const nextW = nextTag.current?.offsetWidth || 40;
      const nextH = nextTag.current?.offsetHeight || 18;
      const m = latest.current.model;
      const hide = (el: HTMLElement | null) => el && (el.style.visibility = "hidden");
      if (!box) return;
      const at = (i: number) => {
        const p = m.onsets[i]?.places[0];
        if (!p) return null;
        const pt = neck.project(p.string, p.fret);
        return pt ? { x: pt.x - box.left, y: pt.y - box.top, r: pt.r, fret: p.fret } : null;
      };
      const now = at(index);
      const r = ring.current;
      if (r) {
        // Single notes only: a strummed NOW is five discs, and one ring has no one place to close on (w3-neck mocks).
        if (!now || isStrum(m.onsets[index]?.places)) hide(r);
        else {
          // Closing on NOW's disc from 0.57 string spacings, so it never
          // reaches a dot on the next string (acceptance 4, P2-9; item 15).
          const nowR = now.r * markerExtent("now");
          const sp = (2 * now.r) / REST_D;
          const size = 2 * nowR + 2;
          const from = (RING_START_SP * sp) / (nowR + 1);
          r.style.visibility = "visible";
          r.style.left = `${now.x}px`;
          r.style.top = `${now.y}px`;
          r.style.width = r.style.height = `${size}px`;
          r.getAnimations?.().forEach((a) => a.cancel());
          if (msToDue !== null && msToDue > 40 && typeof r.animate === "function" && !reducedMotion()) {
            r.animate(
              [
                { transform: `translate(-50%, -50%) scale(${from.toFixed(3)})`, opacity: 0.3 },
                { transform: "translate(-50%, -50%) scale(1)", opacity: 0.9 },
              ],
              { duration: msToDue, easing: "linear", fill: "forwards" },
            );
          }
        }
      }
      const tag = nowTag.current;
      if (tag) {
        if (!now) hide(tag);
        else {
          tag.style.visibility = "visible";
          tag.style.left = `${now.x}px`;
          tag.style.top = `${now.y + Math.max(20, now.r * 2.1)}px`;
          tag.style.transform = "";
          tag.toggleAttribute("data-start", !latest.current.running);
          if (!latest.current.running) placeStart(tag, box, now);
        }
      }
      const nt = nextTag.current;
      if (nt) {
        // A chord change only (w3-neck mocks, item 13): the next strum puts a
        // finger where NOW has none. Single notes carry no word: NEXT is the
        // ringed dot, and the key under the neck says so.
        const nowKeys = new Set((m.onsets[index]?.places ?? []).map((p) => `${p.string}:${p.fret}`));
        const nextPlaces = m.onsets[index + 1]?.places;
        const changing = latest.current.running && isStrum(nextPlaces) ? (nextPlaces ?? []).filter((p) => !nowKeys.has(`${p.string}:${p.fret}`)) : [];
        const place = [...changing].sort((p, q) => q.fret - p.fret || p.string - q.string)[0];
        const anchor = place ? neck.project(place.string, place.fret) : null;
        if (!place || !anchor) {
          hide(nt);
          nt.removeAttribute("data-clear");
        } else {
          const px = anchor.x - box.left;
          const py = anchor.y - box.top;
          const sp = (2 * anchor.r) / REST_D;
          const rN = anchor.r * markerExtent("next") * (place.fret <= 0 ? 0.74 : 1);
          const fs = Math.max(13, sp * 0.24);
          if (nt.style.getPropertyValue("--tag-fs") !== `${fs.toFixed(1)}px`) nt.style.setProperty("--tag-fs", `${fs.toFixed(1)}px`);
          const w = Math.max(nextW, fs * 5.6);
          const h = Math.max(nextH, fs * 1.44);
          const W = box.width;
          const H = box.height;
          // Every dot on the neck at its drawn size: the tag never covers one.
          const blocks: { x: number; y: number; r: number }[] = [];
          for (const n of drawn.current) {
            const pt = neck.project(n.string, n.fret);
            if (pt) blocks.push({ x: pt.x - box.left, y: pt.y - box.top, r: pt.r * markerExtent("now") + 2 });
          }
          for (const p of [...nowKeys, ...changing.map((p) => `${p.string}:${p.fret}`)]) {
            const [s0, f0] = p.split(":").map(Number);
            const pt = neck.project(s0, f0);
            if (pt) blocks.push({ x: pt.x - box.left, y: pt.y - box.top, r: pt.r * markerExtent("now") + 2 });
          }
          const clear = (x1: number, y1: number) => {
            const x2 = x1 + w;
            const y2 = y1 + h;
            if (x1 < 2 || x2 > W - 2 || y1 < 2 || y2 > H - 2) return false;
            for (const b of blocks) {
              const cx = Math.max(x1, Math.min(b.x, x2));
              const cy = Math.max(y1, Math.min(b.y, y2));
              if (Math.hypot(b.x - cx, b.y - cy) < b.r) return false;
            }
            return true;
          };
          // Above-right of its marker, in the gap between two strings; flipped
          // left at the board's end; below where above is taken.
          const right = px + rN + 4;
          const left = px - rN - 4 - w;
          const tries = [
            { x: right, y: py - sp * 0.5 - h / 2 },
            { x: left, y: py - sp * 0.5 - h / 2 },
            { x: right, y: py + sp * 0.5 - h / 2 },
            { x: left, y: py + sp * 0.5 - h / 2 },
          ];
          const pick = tries.find((t2) => clear(t2.x, t2.y));
          // Said on the tag, so the layout gates can ask whether it found room.
          nt.toggleAttribute("data-clear", !!pick);
          nt.removeAttribute("data-below");
          // No clear spot: no tag (as wave3), never one on a dot. The NEXT
          // rings still show where the fingers go.
          if (!pick) hide(nt);
          else {
            nt.style.left = `${pick.x}px`;
            nt.style.top = `${pick.y}px`;
            nt.style.visibility = "visible";
          }
        }
      }
    },
    [neck, placeStart],
  );

  /** NOW moved on: the neck, the tags' words, the ring. */
  const showIndex = useCallback(
    (index: number, tick: number | null) => {
      const { model: m, verdicts: v, theory: th, byOnset: bo } = latest.current;
      const { sh, fg } = latest.current.shapeAt(index);
      drawn.current = sh;
      neck.setNotes(nowNextNeck(sh, m.onsets, index, v, th, fg, bo, latest.current.shapeAt(index + 1).fg), { fade: 0.12 });
      // The chord tag's words: "next: C" where the Exercise names its chords, "next" where it does not.
      const label = nextTag.current?.firstElementChild;
      if (label) {
        const name = latest.current.chordAt(index + 1);
        const text = name ? t("session.practice.nextChord", { chord: name }) : t("session.practice.next");
        if (label.textContent !== text) label.textContent = text;
      }
      // The chord under the hand (w3-neck2 C1), by the same reading as the tag.
      if (chordNow.current) {
        const name = latest.current.chordAt(index) ?? "";
        if (chordNow.current.textContent !== name) chordNow.current.textContent = name;
      }
      // The finger is on the dot itself now; the tag under NOW says nothing.
      if (nowTag.current && nowTag.current.textContent) nowTag.current.textContent = "";
      const strum = m.onsets[index]?.strum;
      if (strumNow.current && strumNow.current.dataset.strum !== (strum ?? "")) strumNow.current.dataset.strum = strum ?? "";
      const due = m.onsets[index]?.tick;
      const ms = tick !== null && due !== undefined ? ((due - tick) / perQuarter) * (60_000 / Math.max(1, take.bpm)) : null;
      placeOverlay(index, ms);
    },
    [neck, placeOverlay, perQuarter, take.bpm, t],
  );

  // The slot: framed on arrival, hidden on the way out.
  useEffect(() => {
    const view = shown.current.view ?? whole;
    neck.setView(view, slot.current);
    return () => neck.setView({ kind: "hidden" }, null);
  }, [neck, whole]);

  // Ready, or stopped: the pattern with its fingers, the whole of it in view. Also where a Watch preview comes back to.
  const showReady = useCallback(() => {
    shown.current = { index: -1, bar: -1, beat: -1, view: whole };
    neck.setView(whole, slot.current);
    // A chord Exercise shows its first chord: the bar "start here" is in.
    const { sh, fg } = shapeAt(0);
    drawn.current = sh;
    neck.setNotes(readyNeck(sh, model.onsets, fg, theory));
    if (nowTag.current) nowTag.current.textContent = t("session.practice.start");
    if (strumNow.current) strumNow.current.dataset.strum = "";
    dots.current?.querySelectorAll("i").forEach((d) => d.removeAttribute("data-on"));
    // Once the camera is there (an instant cut or the end of a flight).
    placeOverlay(0, null);
  }, [whole, shapeAt, model, theory, neck, placeOverlay, t]);

  useLayoutEffect(() => {
    if (running || showing) return;
    showReady();
    const id = window.setTimeout(() => placeOverlay(0, null), 1500);
    return () => window.clearTimeout(id);
  }, [running, showing, showReady, placeOverlay]);

  // Watch, lit from its position (the engine's for the demo, the preview's own
  // with Sound off): the tick through the count-in and the pass, smoothed
  // between reports (`usePracticeCursor`), the run's NOW and NEXT, the beat
  // dots counting the count-in too.
  const heard = useRef({ index: -2, beat: -1 });
  useEffect(() => {
    if (!showing) return;
    heard.current = { index: -2, beat: -1 };
    if (nowTag.current) nowTag.current.textContent = "";
    const { model: m, theory: th, byOnset: bo } = latest.current;
    const { sh, fg } = latest.current.shapeAt(0);
    drawn.current = sh;
    neck.setNotes(nowNextNeck(sh, m.onsets, 0, null, th, fg, bo, latest.current.shapeAt(1).fg), { fade: 0.08 });
    placeOverlay(0, null);
  }, [showing, neck, placeOverlay]);
  const onHeardTick = useCallback(
    (tick: number) => {
      const { model: m, theory: th, byOnset: bo } = latest.current;
      const index = soundingIndex(m.onsets, tick);
      const h = heard.current;
      if (index !== h.index) {
        h.index = index;
        const at = Math.max(0, index);
        const { sh, fg } = latest.current.shapeAt(at);
        drawn.current = sh;
        neck.setNotes(nowNextNeck(sh, m.onsets, at, null, th, fg, bo, latest.current.shapeAt(at + 1).fg), { fade: 0.08 });
        placeOverlay(at, null);
      }
      const b = beatInBar(m, tick, perQuarter);
      if (b !== h.beat) {
        h.beat = b;
        dots.current?.querySelectorAll("i").forEach((d, i) => d.toggleAttribute("data-on", i === b));
      }
    },
    [neck, placeOverlay, perQuarter],
  );
  usePracticeCursor({
    score: take.score,
    countInTicks: model.countInTicks,
    endTick: model.endTick,
    beat: watch?.beat ?? null,
    playing: showing && !!watch?.playing,
    onTick: onHeardTick,
  });

  // Running, before the first report: the first note is NOW, the first bar framed.
  useLayoutEffect(() => {
    if (!running) return;
    shown.current = { index: 0, bar: 0, beat: -1, view: windowView(plan[0]) };
    neck.setView(windowView(plan[0]), slot.current);
    showIndex(0, null);
    const id = window.setTimeout(() => placeOverlay(shown.current.index, null), 1500);
    return () => window.clearTimeout(id);
  }, [running, plan, neck, showIndex, placeOverlay]);

  // A new verdict: the played notes take its colour, NOW and NEXT unchanged.
  useEffect(() => {
    if (!running || shown.current.index < 0) return;
    const { model: m, theory: th, byOnset: bo } = latest.current;
    const { sh, fg } = latest.current.shapeAt(shown.current.index);
    neck.setNotes(nowNextNeck(sh, m.onsets, shown.current.index, verdicts, th, fg, bo, latest.current.shapeAt(shown.current.index + 1).fg), { fade: 0.12 });
  }, [verdicts, running, neck]);

  // The beat counter's row sits just over the overview strip, in the room the
  // slot keeps out of the neck's frame (FOOT_PX), never on the fret numbers.
  const placeFoot = useCallback(() => {
    const h = slot.current?.getBoundingClientRect().height ?? 0;
    const s = stripHeight(h - FOOT_PX);
    if (foot.current) {
      foot.current.style.bottom = `${s ? s + 6 : 0}px`;
      // The key's type follows the neck (w3-neck mocks: clamp(14, 0.22 sp, 22)); written on a resize only.
      const sp = Math.max(0, h - FOOT_PX - (s ? s + 6 : 0)) / 7.12;
      foot.current.style.setProperty("--legend-fs", `${Math.round(Math.max(14, Math.min(22, sp * 0.22)))}px`);
      // The beat dots follow the spacing at D (w3-neck2 A1, session.css); the CSS clamps them.
      foot.current.style.setProperty("--neck-sp", `${Math.round(sp * 10) / 10}px`);
    }
  }, []);
  useLayoutEffect(placeFoot, [placeFoot]);

  // The window moved or resized: put the overlay back on its notes.
  useEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      placeFoot();
      placeOverlay(Math.max(0, shown.current.index), null);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [placeOverlay, placeFoot]);

  const onTick = useCallback(
    (tick: number) => {
      const m = latest.current.model;
      const s = shown.current;
      const index = Math.min(nextOnsetIndex(m.onsets, tick, m.barLength / 32), Math.max(0, m.onsets.length - 1));
      const bar = tick < (m.barTicks[0] ?? 0) ? 0 : barAt(m.barTicks, tick);
      const b = beatInBar(m, tick, perQuarter);
      if (bar !== s.bar) {
        s.bar = bar;
        const view = windowView(plan[Math.min(bar, plan.length - 1)] ?? plan[0]);
        if (!sameView(s.view, view)) {
          s.view = view;
          neck.setView(view, slot.current);
          window.setTimeout(() => placeOverlay(shown.current.index, null), 1400);
        }
      }
      if (index !== s.index) {
        s.index = index;
        showIndex(index, tick);
      }
      if (b !== s.beat) {
        s.beat = b;
        dots.current?.querySelectorAll("i").forEach((d, i) => {
          if (i === b) d.setAttribute("data-on", "");
          else d.removeAttribute("data-on");
        });
        // Says which beat, not just "the bar's beats" (UX audit SES-16).
        const label = t("session.practice.beatOf", { n: b + 1, of: beats });
        dots.current?.setAttribute("aria-label", label);
        dots.current?.setAttribute("title", label);
      }
    },
    [neck, plan, perQuarter, showIndex, placeOverlay, t, beats],
  );

  usePracticeCursor({
    score: take.score,
    countInTicks: model.countInTicks,
    endTick: model.endTick,
    beat,
    playing: running && playing,
    paused,
    onTick,
  });

  // The frame cap for the run; a Take's heard notes plucked in their colour.
  useNeckTake(take, pluck ? lights : NO_LIGHTS, running && playing);

  return (
    <div className={`practice-neck${className ? ` ${className}` : ""}`} ref={wrap} data-testid="practice-neck" data-running={running ? "" : undefined}>
      <div className="session-slot practice-neck-slot" ref={slot} aria-hidden="true" data-neck-foot={FOOT_PX} />
      <div className="practice-neck-over" aria-hidden="true">
        <i className="practice-ring" ref={ring} data-ready={running ? undefined : ""} />
        <span className="practice-now-tag" ref={nowTag} data-testid="practice-now-tag" />
        <span className="practice-next-tag" ref={nextTag} data-testid="practice-next-tag">
          <b>{t("session.practice.next")}</b>
        </span>
      </div>
      <div className="practice-neck-foot" ref={foot}>
        {running && chordNames && chordNames.length > 0 && (
          <span className="practice-chord" data-testid="practice-chord">
            <span className="practice-chord-label" aria-hidden="true">
              {t("session.practice.chordLabel")}
            </span>
            <b className="practice-chord-name" ref={chordNow} data-testid="practice-chord-name" />
          </span>
        )}
        <span className="practice-beats-label" aria-hidden="true">
          {t("session.practice.beatLabel")}
        </span>
        <div
          className="practice-beats"
          ref={dots}
          role="img"
          aria-label={t("session.practice.beats")}
          title={t("session.practice.beats")}
          data-testid="practice-beats"
        >
          {Array.from({ length: beats }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        {strumKinds.length > 0 && (
          <span className="practice-strum" ref={strumNow} data-strum="" data-testid="practice-strum" aria-hidden="true">
            {strumKinds.map((strum) => (
              <span key={strum} data-k={strum}>
                <StrumGlyph strum={strum} />
                {t(strum === "d" ? "session.tabstrip.strumDown" : "session.tabstrip.strumUp")}
              </span>
            ))}
          </span>
        )}
        <div className="practice-foot-end">
        {watch && <WatchControls watch={watch} />}
        <span className="practice-legend" aria-hidden="true">
          {running ? (
            <>
              <span data-k="now"><LegendMarker kind="now" label="2" />{t("session.practice.legendNow")}</span>
              <span data-k="next"><LegendMarker kind="next" label="3" />{t("session.practice.legendNext")}</span>
              {pluck && (
                <>
                  <span data-k="played"><LegendMarker kind="tone" label="1" />{t("session.practice.legendPlayed")}</span>
                  <span data-k="tens"><LegendMarker kind="tens" label="1" />{t("session.practice.legendEarlyLate")}</span>
                  <span data-k="missed"><LegendMarker kind="clash" label="1" />{t("session.practice.legendMissed")}</span>
                </>
              )}
            </>
          ) : (
            showing && (
              <>
                <span data-k="now"><LegendMarker kind="now" label="2" />{t("session.practice.legendNow")}</span>
                <span data-k="next"><LegendMarker kind="next" label="3" />{t("session.practice.legendNext")}</span>
              </>
            )
          )}
          {hasFingers && (
            <span data-k="fingers">
              <span className="practice-legend-wide">{t("session.practice.legendFingersOpen")}</span>
              <span className="practice-legend-narrow">{t("session.practice.legendFingers")}</span>
            </span>
          )}
          {hasFingers && fingers.shifts?.size ? <span data-k="shift">{t("session.practice.legendShift")}</span> : null}
        </span>
        </div>
      </div>
    </div>
  );
}
