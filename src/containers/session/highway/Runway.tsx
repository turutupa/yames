/**
 * The runway: six string lanes under the straight-on neck, fret numbers
 * arriving right to left at a fixed hit line (plans/tasks/mvp/RUNWAY.md).
 *
 * Cheap on purpose, because the click shares the CPU:
 *
 * - The strip of notes is DOM, built once per Take (and again only when the
 *   lane changes width). Each frame writes ONE `transform` on it through a
 *   ref: no React render, no canvas repaint, no WebGL.
 * - The position is the engine's, smoothed between reports by
 *   `songs/cursor.ts` the same way the tab cursor is: re-anchored on every
 *   report, never backwards, snapped on a seek.
 * - It moves at the Take's rate (`stage3d/takeRate.ts`): the display's, or 30
 *   where the machine should not be asked for more.
 * - Through the count-in it pre-rolls from the Take's own tempo, so bar one
 *   is already arriving when the click says "one".
 * - A verdict colours its note with a data attribute and moves its early/late
 *   dot with a CSS variable. The dot rides with its note, so it stays in view
 *   for the rest of the bar (the lane keeps one bar behind the line).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { onScoreOnset } from "../../../ipc";
import { cursorTickAt, onReport, snapTo } from "../../../songs/cursor";
import type { CursorMotion } from "../../../songs/cursor";
import { practiceReportTick, type PracticePosition } from "../practice/practiceModel";
import type { TakePlan } from "../../../session/take";
import { TAKE_COUNT_IN_BARS } from "../../../session/take";
import type { TimingMark } from "../../songs/review/marks";
import { DisplayClock, dueAt, takeRate } from "../../../stage3d/takeRate";
import { kindOfMark } from "../hooks/useNeck";
import { StrumGlyph } from "../tabstrip/TabStrip";
import { isStrum } from "../tabstrip/tabStripModel";
import {
  STRING_NAMES,
  dotOffset,
  laneBands,
  laneScale,
  nextOnsetIndex,
  runwayChip,
  chordNamePlace,
  chordOfOnset,
  runwayLeadMs,
  runwayModel,
  stripOffset,
  usedStrings,
} from "./runwayModel";
import type { LaneBand, RunwayModel } from "./runwayModel";

declare global {
  interface Window {
    /** Frames the runway has moved its strip on, for the layout suite. */
    __RUNWAY_FRAMES__?: number;
  }
}

export type RunwayProps = {
  take: TakePlan;
  beat: PracticePosition | null;
  /** The Take is running and the engine is playing it. */
  playing: boolean;
  paused?: boolean;
  /** How each note has gone so far, by onset id (the same lights the neck uses). */
  lights: ReadonlyMap<number, TimingMark>;
  /** One thin lane instead of six: a theory Exercise, where the neck takes the room. */
  collapsed?: boolean;
  /** The next onset changed: its index in `model.onsets`. Called outside React's render. */
  onNext?: (index: number, model: RunwayModel) => void;
};

/** The notes, drawn once. Memoised so a verdict or a beat does not re-render them. */
const Strip = memo(function Strip({
  model,
  ppt,
  collapsed,
  bands,
  chip,
  height,
}: {
  model: RunwayModel;
  ppt: number;
  collapsed: boolean;
  /** Each string's lane, high e first. */
  bands: readonly LaneBand[];
  /** The chip and the lane's height, in px: where a chord's name has room. */
  chip: number;
  height: number;
}) {
  const left = (tick: number) => (tick - model.countInTicks) * ppt;
  const tops = new Map(model.onsets.map((o) => [o.id, Math.min(...o.places.map((p) => p.string))]));
  // A repeated strum (w3-neck2 C3) is dots and a stem, its chips' numbers said by the strum before it.
  const repeats = new Set(model.onsets.filter((o) => o.repeat).map((o) => o.id));
  const mid = (s: number) => {
    const b = bands.find((x) => x.string === s);
    return b ? b.top + b.height / 2 : 0.5;
  };
  return (
    <>
      {model.barTicks.map((tick, i) => (
        <i key={`b${i}`} className="runway-barline" style={{ left: left(tick) }} />
      ))}
      {model.notes.map((n) => (
        <span
          key={`${n.onsetId}:${n.noteId}`}
          className="runway-note"
          data-onset={n.onsetId}
          data-string={n.string}
          // The column's top chip: where a missed strum's one cross goes.
          data-top={tops.get(n.onsetId) === n.string ? "" : undefined}
          data-repeat={repeats.has(n.onsetId) ? "" : undefined}
          style={{
            left: left(n.tick),
            top: collapsed ? "50%" : `${mid(n.string) * 100}%`,
          }}
        >
          {repeats.has(n.onsetId) ? null : n.fret}
          <i className="runway-dot" />
        </span>
      ))}
      {/* A repeat's stem, top dot to bottom dot, coloured with its dots (NOW, played, missed). */}
      {!collapsed &&
        model.onsets.map((o) => {
          if (!o.repeat) return null;
          const ss = o.places.map((p) => p.string);
          const a = mid(Math.min(...ss));
          const b = mid(Math.max(...ss));
          return (
            <i
              key={`st${o.id}`}
              className="runway-stem"
              data-onset={o.id}
              style={{ left: left(o.tick), top: `${a * 100}%`, height: `${(b - a) * 100}%` }}
            />
          );
        })}
      {/* The strings a full strum leaves silent: a quiet x in their lanes (w3-neck2 C2, with C3). */}
      {!collapsed &&
        model.onsets.flatMap((o) =>
          (o.mutes ?? []).map((s) => (
            <i key={`m${o.id}:${s}`} className="runway-mute" data-testid="runway-mute" style={{ left: left(o.tick), top: `${mid(s) * 100}%` }} />
          )),
        )}
      {/* Which way each strum goes, over its column of chips: the Tab's marks
          (card #78), on strums alone. */}
      {model.onsets.map((o, i) => {
        const stroke = o.strum ?? o.pick;
        if (!stroke) return null;
        const chipMid = collapsed ? "50%" : `${mid(Math.min(...o.places.map((p) => p.string))) * 100}%`;
        const mark = chip * (o.strum ? 0.46 : 0.38);
        const named =
          o.chord &&
          chordNamePlace({
            gap: i + 1 < model.onsets.length ? (model.onsets[i + 1].tick - o.tick) * ppt : Infinity,
            chip,
            mark,
            chars: o.chord.length,
            // Above the mark: the lane's room over the column's top chip, its mark and a gap.
            above: (collapsed ? 0.5 : mid(Math.min(...o.places.map((p) => p.string)))) * height - chip / 2 - 0.12 * chip - mark - 4,
          });
        return (
          <span key={`s${o.id}`}>
            <span
              className="runway-strum"
              data-strum={stroke}
              data-single={o.strum ? undefined : ""}
              data-onset={o.id}
              style={{ left: left(o.tick), ["--chip-mid" as string]: chipMid }}
            >
              <StrumGlyph strum={stroke} />
            </span>
            {named && (
              <span
                className="runway-chord"
                data-testid="runway-chord"
                data-above={named === "above" ? "" : undefined}
                style={{ left: left(o.tick), ["--chip-mid" as string]: chipMid }}
              >
                {o.chord}
              </span>
            )}
          </span>
        );
      })}
    </>
  );
});

export function Runway({ take, beat, playing, paused = false, lights, collapsed = false, onNext }: RunwayProps) {
  const { t } = useTranslation();
  const model = useMemo(() => runwayModel(take, TAKE_COUNT_IN_BARS), [take]);
  const lanes = useMemo(() => usedStrings(model), [model]);
  const strumKinds = useMemo(
    () => [...new Set(model.onsets.flatMap((o) => (o.strum ? [o.strum] : o.pick ? [o.pick] : [])))].sort(),
    [model],
  );
  const laneRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  // The window's width, for the chip's cap: read with the lane's size, never in render.
  const [winW, setWinW] = useState(1440);
  // The chip, and the lanes from it (w3-neck mocks, item 20): worked out on a resize only.
  const strums = model.onsets.some((o) => o.strum);
  const chip = collapsed ? 22 : runwayChip(height, lanes, strums, winW);
  const all = lanes.length >= 6;
  const bands = useMemo(
    () => laneBands(lanes, height > 0 ? chip / height : undefined, all && strums && height > 0 ? Math.min(0.2, (0.8 * chip) / height) : 0),
    [lanes, chip, height, all, strums],
  );
  // Chips at least 1.14 of their width apart, centre to centre.
  const scale = useMemo(() => laneScale(model, width, Math.round(chip * 1.14)), [model, width, chip]);
  const note = chip;

  // The lane's size, once and on every resize.
  useLayoutEffect(() => {
    const lane = laneRef.current;
    if (!lane) return;
    const measure = () => {
      const r = lane.getBoundingClientRect();
      setWidth(Math.round(r.width));
      setHeight(Math.round(r.height));
      setWinW(window.innerWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(lane);
    return () => ro.disconnect();
  }, []);

  // Where the strip is, read by the frame loop and written by it alone.
  const motion = useRef<CursorMotion | null>(null);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  // Each onset's circles, found once per drawing (declared here: `place` moves NOW's fill on them).
  const els = useRef(new Map<number, HTMLElement[]>());
  const shown = useRef(model.countInTicks);
  const nextIndex = useRef(-1);
  const chordNames = take.exercise.chords;
  const chordBars = take.exercise.bars;
  const latest = useRef({ model, scale, onNext, bands, collapsed, chordNames, chordBars });
  latest.current = { model, scale, onNext, bands, collapsed, chordNames, chordBars };
  // The chord under the hand, pinned at the hit line while its repeats go by (w3-neck2 C3a).
  const nowChord = useRef<HTMLSpanElement>(null);

  /** Put the strip at `tick` and tell the neck what is next. */
  const place = useCallback((tick: number) => {
    const { model: m, scale: s, onNext: next } = latest.current;
    shown.current = tick;
    const strip = stripRef.current;
    if (strip) {
      // The strip's own origin is the count-in's first tick.
      const x = stripOffset(tick - m.countInTicks, s);
      strip.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
    }
    const index = nextOnsetIndex(m.onsets, tick, m.barLength / 32);
    if (index !== nextIndex.current) {
      // NOW's chips are filled with the accent: an attribute moved once per onset, never per frame (item 18).
      const was = m.onsets[nextIndex.current]?.id;
      if (was !== undefined) for (const el of els.current.get(was) ?? []) el.removeAttribute("data-now");
      const is = m.onsets[index]?.id;
      if (is !== undefined && playingRef.current) for (const el of els.current.get(is) ?? []) el.setAttribute("data-now", "");
      nextIndex.current = index;
      const pin = nowChord.current;
      if (pin) {
        // Named on its own column when it is the chord's first: the pin says it only between.
        const o = m.onsets[index];
        const { bands: bs, collapsed: c, chordNames: cn, chordBars: cb } = latest.current;
        const name = o && !o.chord && isStrum(o.places) && !c ? chordOfOnset(m, cn, cb, index) : null;
        if (name) {
          const top = bs.find((b) => b.string === Math.min(...o.places.map((p) => p.string)));
          pin.textContent = name;
          if (top) pin.style.setProperty("--chip-mid", `${(top.top + top.height / 2) * 100}%`);
          pin.hidden = false;
        } else if (!pin.hidden) pin.hidden = true;
      }
      next?.(index, m);
    }
  }, []);

  // A new Take, or a new width: draw it where it was (or at the count-in).
  useLayoutEffect(() => {
    nextIndex.current = -1;
    place(playing || paused ? shown.current : model.countInTicks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, scale, place]);

  // A report from the engine: re-anchor on it. Through the count-in, the first
  // report starts the pre-roll at the count-in's first tick; the rest are
  // left to the tempo, since a count-in click says nothing about the song.
  const reportTick = practiceReportTick(beat);
  const counting = !!beat && playing && beat.songCountIn;
  useEffect(() => {
    if (!playing) {
      motion.current = null;
      if (paused && reportTick !== null) place(reportTick);
      return;
    }
    const now = performance.now();
    if (reportTick === null) {
      if (counting && !motion.current) motion.current = snapTo(model.countInTicks, now, 0);
      return;
    }
    motion.current = onReport(take.score, motion.current, { tick: reportTick, pass: 0, atMs: now }, 100);
  }, [reportTick, counting, playing, paused, place, model, take.score]);

  // The frame loop: only while the Take runs.
  useEffect(() => {
    if (!playing) {
      place(shown.current > model.countInTicks ? shown.current : model.countInTicks);
      return;
    }
    // The Take's rate (`takeRate.ts`): the display's where the machine holds
    // it, 30 where it does not. With the runway alone on screen the neck draws
    // nothing, so this loop is what tells the governor how the frames go.
    const display = new DisplayClock();
    let frame = 0;
    let previous = 0;
    let frameMs = 0;
    let drawn = -Infinity;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (previous > 0) {
        const delta = now - previous;
        frameMs = frameMs > 0 ? frameMs * 0.9 + delta * 0.1 : delta;
        display.sample(delta);
        if (delta < 250) takeRate.sample(delta, display.ms);
      }
      previous = now;
      if (!dueAt(now, drawn, takeRate.laneFps, display.ms)) return;
      drawn = now;
      const m = motion.current;
      if (!m) return;
      const next = cursorTickAt(take.score, m, now, {
        percent: 100,
        endTick: model.endTick,
        // Where the strip should be when this frame reaches the screen.
        leadMs: runwayLeadMs(frameMs),
      });
      motion.current = next.motion;
      place(next.tick);
      window.__RUNWAY_FRAMES__ = (window.__RUNWAY_FRAMES__ ?? 0) + 1;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, model, take.score, place]);

  useLayoutEffect(() => {
    const map = new Map<number, HTMLElement[]>();
    stripRef.current?.querySelectorAll<HTMLElement>(".runway-note, .runway-stem").forEach((el) => {
      const id = Number(el.dataset.onset);
      map.set(id, [...(map.get(id) ?? []), el]);
    });
    els.current = map;
    // NOW's fill on the chips drawn now (`place` moves it as NOW moves on).
    const is = model.onsets[nextIndex.current]?.id;
    map.forEach((list, id) => list.forEach((el) => el.toggleAttribute("data-now", playing && id === is)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, scale.ppt, collapsed, bands, playing]);

  // A verdict: its colour, from the same lights the neck and the tab use.
  useEffect(() => {
    if (lights.size === 0) {
      els.current.forEach((list) =>
        list.forEach((el) => {
          delete el.dataset.state;
          el.style.removeProperty("--dev");
        }),
      );
      return;
    }
    for (const [id, mark] of lights) {
      const state = kindOfMark(mark) ?? "na";
      for (const el of els.current.get(id) ?? []) {
        if (el.dataset.state !== state) el.dataset.state = state;
      }
    }
  }, [lights]);

  // And its early/late: where its dot sits, beside the note.
  useEffect(() => {
    if (!playing) return;
    const off = onScoreOnset((onset) => {
      if (onset.state !== "hit" || onset.pass !== 0) return;
      for (const el of els.current.get(onset.id) ?? []) {
        el.style.setProperty("--dev", `${dotOffset(onset.deviationMs)}px`);
        el.dataset.timed = "";
      }
    });
    return () => {
      void off.then((fn) => fn()).catch(() => {});
    };
  }, [playing]);

  return (
    <div
      className="runway session-glass"
      data-testid="runway"
      data-collapsed={collapsed ? "" : undefined}
      data-moving={playing ? "" : undefined}
      data-lanes={lanes.length}
      // Lanes under 44 px apart: no per-chip early/late dot (w3-neck2 A3).
      data-tight={!collapsed && height > 0 && height / Math.max(1, lanes.length) < 44 ? "" : undefined}
      data-bands=""
      style={{ ["--lanes" as string]: lanes.length, ["--note" as string]: `${note}px` }}
      role="img"
      aria-label={t("session.runway.label")}
    >
      {!collapsed && (
        <div className="runway-names" aria-hidden="true">
          {bands.map((b) => (
            <span
              key={b.string}
              data-string={b.string}
              data-context={b.used ? undefined : ""}
              style={{ top: `${b.top * 100}%`, height: `${b.height * 100}%` }}
            >
              {STRING_NAMES[b.string - 1]}
            </span>
          ))}
        </div>
      )}
      <div className="runway-lanes" ref={laneRef}>
        {!collapsed &&
          bands.map((b) =>
            b.used && bands.some((x) => !x.used) ? (
              <i key={`band${b.string}`} className="runway-band" data-string={b.string} style={{ top: `${b.top * 100}%`, height: `${b.height * 100}%` }} />
            ) : null,
          )}
        {!collapsed &&
          bands.map((b) => (
            <i
              key={b.string}
              className="runway-lane"
              data-string={b.string}
              data-context={b.used ? undefined : ""}
              style={{ top: `${(b.top + b.height / 2) * 100}%` }}
            />
          ))}
        <div className="runway-past" style={{ width: scale.hitX }} aria-hidden="true" />
        <div className="runway-strip" ref={stripRef} data-testid="runway-strip">
          {width > 0 && <Strip model={model} ppt={scale.ppt} collapsed={collapsed} bands={bands} chip={chip} height={height} />}
        </div>
        <i className="runway-hit" style={{ left: scale.hitX }} aria-hidden="true" />
        {!collapsed && chordNames && chordNames.length > 0 && (
          <span className="runway-chord runway-nowchord" ref={nowChord} data-testid="runway-nowchord" style={{ left: scale.hitX }} hidden aria-hidden="true" />
        )}
        <span className="runway-legend" aria-hidden="true">
          {strumKinds.map((strum) => (
            <span key={strum} className="runway-strumkey" data-strum={strum}>
              <StrumGlyph strum={strum} />
              {t(strum === "d" ? "session.tabstrip.strumDown" : "session.tabstrip.strumUp")}
            </span>
          ))}
          <span>◂ {t("session.run.early")}</span>
          <span>{t("session.run.late")} ▸</span>
        </span>
      </div>
    </div>
  );
}
