import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { TAKE_COUNT_IN_BARS, type TakePlan } from "../../../session/take";
import { meterAt } from "../../../songs/schedule";
import { playedBarAtTick, type BeatPosition } from "../../../songs/position";
import { warmupClockOf, warmupPosition, type ClickBeat, type PracticePosition } from "./practiceModel";

export type PracticeBeat = BeatPosition & Partial<ClickBeat>;
type Transport = "playing" | "paused" | "stopped";

type Anchor = {
  position: PracticePosition;
  at: number;
  moving: boolean;
  bpm: number;
};

/** The position between two audio reports when the player presses Pause. */
function holdPosition(anchor: Anchor, now: number, take: TakePlan, loopTicks: number): PracticePosition {
  if (!anchor.moving) return anchor.position;
  const position = anchor.position;
  const start = take.score.bars[take.range.startBar].startTick;
  const elapsedTicks = Math.max(0, now - anchor.at) * anchor.bpm * take.score.ticksPerQuarter / 60_000;
  if (position.songCountIn) {
    if (position.countInTick === undefined) return position;
    return { ...position, countInTick: Math.min(start, position.countInTick + elapsedTicks) };
  }
  const into = position.songTick - start + elapsedTicks;
  const pass = Math.floor(into / loopTicks);
  const songTick = start + into - pass * loopTicks;
  return { ...position, songTick, songPass: position.songPass + pass, songBar: playedBarAtTick(take.score, songTick) };
}

/** A warm-up follows the click, a finisher follows the song. Both native clocks
 * stop in place during a timed hold. Keep the fractional position as the first
 * report on Resume so the picture moves immediately, even between slow clicks.
 * The screen remounts on Restart or a new step, discarding the old anchor. */
export function useTimedPosition(
  take: TakePlan | null,
  beat: PracticeBeat | null,
  clickDivisions: number | null,
  transport: Transport,
): PracticePosition | null {
  const clock = useMemo(() => take ? warmupClockOf(take) : null, [take]);
  const [position, setPosition] = useState<PracticePosition | null>(null);
  const anchor = useRef<Anchor | null>(null);
  const seen = useRef(beat);
  useLayoutEffect(() => {
    const fresh = beat !== seen.current;
    seen.current = beat;
    if (!take || !clock || transport === "stopped") {
      anchor.current = null;
      setPosition(null);
      return;
    }
    const moving = transport === "playing";
    const now = performance.now();
    let next: PracticePosition | null = null;
    if (moving && fresh && beat) {
      if (clickDivisions !== null && typeof beat.beat === "number") {
        next = warmupPosition(clock, beat.beat + (beat.subdivision ?? 0) / Math.max(1, clickDivisions));
      } else if (clickDivisions === null) {
        if (beat.songCountIn && (beat.subdivision ?? 0) === 0 && typeof beat.beat === "number") {
          const barTicks = take.score.bars[take.range.startBar].lengthTicks;
          const { denominator } = meterAt(take.score, take.range.startBar);
          next = {
            ...beat,
            countInTick: clock.start - barTicks * TAKE_COUNT_IN_BARS + beat.beat * clock.perQuarter * 4 / denominator,
          };
        } else if (!beat.songCountIn && beat.songBar !== null) {
          next = beat;
        }
      }
    }
    const previous = anchor.current;
    if (!next && previous && (moving !== previous.moving || previous.bpm !== take.bpm)) {
      const last = take.score.bars[take.range.endBar];
      const loopTicks = clickDivisions !== null ? clock.passTicks : last.startTick + last.lengthTicks - clock.start;
      next = holdPosition(previous, now, take, loopTicks);
    }
    if (next) {
      anchor.current = { position: next, at: now, moving, bpm: take.bpm };
      setPosition(next);
    }
  }, [take, clock, beat, clickDivisions, transport]);
  return position;
}
