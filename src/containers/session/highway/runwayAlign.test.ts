/**
 * Runway: a note's centre is on the hit line's centre when its click sounds.
 *
 * Two halves, both in pixels:
 * - where the drawn line's centre is, from the `.runway-hit` rule itself (the
 *   line is a 2 px border on a zero-width box placed at `scale.hitX`; without
 *   `translateX(-50%)` its centre sits a pixel right of where the strip puts
 *   every note);
 * - where the strip is when the frame that shows the click reaches the screen,
 *   at several tempos, lane widths, note-size zooms and display rates.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALT } from "../../../session/testKit";
import { buildTake } from "../../../session/take";
import { cursorTickAt, snapTo } from "../../../songs/cursor";
import { laneScale, minGapPx, runwayLeadMs, runwayModel, stripOffset } from "./runwayModel";

const css = fs.readFileSync(path.join(process.cwd(), "src/styles/session.css"), "utf8");

/** The `.runway-hit` rule's declarations. */
function hitRule(): Map<string, string> {
  const block = /(^|\n)\.runway-hit\s*\{([^}]*)\}/.exec(css);
  if (!block) throw new Error(".runway-hit rule not found");
  const decls = new Map<string, string>();
  for (const part of block[2].split(";")) {
    const i = part.indexOf(":");
    if (i > 0) decls.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return decls;
}

const px = (v: string | undefined) => {
  const m = /(-?\d+(?:\.\d+)?)px/.exec(v ?? "");
  return m ? Number(m[1]) : 0;
};

/**
 * Where the drawn line's centre is, relative to its `left`, as the browser
 * lays it out: the border box is `width` plus the left border (border-box or
 * not, a box is never narrower than its borders), then the transform.
 */
function hitLineCentre(): number {
  const r = hitRule();
  const border = px(r.get("border-left")) || px(r.get("border-left-width"));
  const box = px(r.get("width")) + border;
  const t = /translateX\((-?\d+(?:\.\d+)?)(%|px)\)/.exec(r.get("transform") ?? "");
  const shift = !t ? 0 : t[2] === "%" ? (Number(t[1]) / 100) * box : Number(t[1]);
  return box / 2 + shift;
}

describe("the Runway hit line", () => {
  it("is drawn centred on the x the strip puts each note's centre at", () => {
    // Without `transform: translateX(-50%)` this is 1 (a 2 px line drawn
    // rightward from its left edge).
    expect(hitLineCentre()).toBe(0);
  });
});

describe("a Runway note meets the line as its click sounds", () => {
  const exercise = ALT.steps[0].exercises[0];
  const tempos = [40, 60, 80, 120, 160, 220];
  const widths = [360, 700, 1024, 1600];
  // Lane heights pick the note size, and with it how far apart the closest
  // two notes are drawn: the runway's zoom.
  const laneHeights = [60, 140, 240];
  // 120, 60 and 30 Hz displays: the strip is drawn at the display's rate or
  // at 30 (`takeRate.ts`), so frames are this far apart.
  const frames = [1000 / 120, 1000 / 60];

  it("on screen, within a tenth of a pixel, at every tempo, width and zoom", () => {
    let checked = 0;
    let worstWithoutLead = 0;
    for (const bpm of tempos) {
      const take = buildTake(ALT, exercise, bpm, null);
      const model = runwayModel(take);
      const beatMs = 60_000 / bpm;
      const tpq = take.score.ticksPerQuarter;
      // The engine's report of a note, anchored when it was heard.
      const reported = model.onsets[0];
      const due = model.onsets.find((o) => o.tick > reported.tick)!;
      const dueAtMs = 1_000 + ((due.tick - reported.tick) / tpq) * beatMs;
      for (const width of widths) {
        for (const h of laneHeights) {
          const scale = laneScale(model, width, minGapPx(width, h));
          const lineX = scale.hitX + hitLineCentre();
          for (const frameMs of frames) {
            // The frame that reaches the screen as the click sounds was
            // handed its timestamp one frame earlier.
            const now = dueAtMs - frameMs;
            const motion = snapTo(reported.tick, 1_000, 0);
            const at = (leadMs: number) =>
              cursorTickAt(take.score, motion, now, { percent: 100, endTick: model.endTick, leadMs }).tick;
            const noteX = (cursor: number) =>
              stripOffset(cursor - model.countInTicks, scale) + (due.tick - model.countInTicks) * scale.ppt;
            const offset = noteX(at(runwayLeadMs(frameMs))) - lineX;
            expect(Math.abs(offset), `${bpm} bpm, ${width}px, lane ${h}px, ${frameMs.toFixed(1)} ms`).toBeLessThan(0.1);
            worstWithoutLead = Math.max(worstWithoutLead, Math.abs(noteX(at(0)) - lineX));
            checked++;
          }
        }
      }
    }
    expect(checked).toBe(tempos.length * widths.length * laneHeights.length * frames.length);
    // And the lead is not a rounding: without it the note is late on screen
    // by a frame's travel, several pixels at a fast tempo on a wide lane.
    expect(worstWithoutLead).toBeGreaterThan(2);
  });

  it("is one display frame ahead of the frame's timestamp, capped like the tab's", () => {
    expect(runwayLeadMs(0)).toBe(0);
    expect(runwayLeadMs(1000 / 60)).toBeCloseTo(1000 / 60, 6);
    expect(runwayLeadMs(1000 / 120)).toBeCloseTo(1000 / 120, 6);
    // A tab coming back from the background hands the loop a long delta.
    expect(runwayLeadMs(5_000)).toBe(20);
  });
});
