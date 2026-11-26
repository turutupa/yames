import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buildTake } from "../../../session/take";
import { ALT } from "../../../session/testKit";
import { useTimedPosition, type PracticeBeat } from "./useTimedPosition";

const take = buildTake(ALT, ALT.steps[0].exercises[0], 60, null);
const quarter = take.score.ticksPerQuarter;
const click = (beat: number, subdivision = 0): PracticeBeat => ({
  beat, subdivision, songBar: null, songTick: 0, songPass: 0, songCountIn: false,
});

type Props = { beat: PracticeBeat | null; transport: "playing" | "paused" | "stopped" };
const initialProps: Props = { beat: null, transport: "stopped" };

afterEach(() => vi.restoreAllMocks());

it("holds a warm-up between subdivisions and continues from that fraction after two pauses", () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(1000);
  const { result, rerender } = renderHook(
    (p: Props) => useTimedPosition(take, p.beat, 2, p.transport), { initialProps },
  );
  const beat = click(5, 1); // Four beats of count-in, then one and a half beats.
  rerender({ beat, transport: "playing" });
  expect(result.current?.songTick).toBe(1.5 * quarter);
  now.mockReturnValue(1250);
  rerender({ beat, transport: "paused" });
  expect(result.current?.songTick).toBe(1.75 * quarter);
  now.mockReturnValue(8000);
  rerender({ beat, transport: "playing" });
  expect(result.current).toMatchObject({ songCountIn: false, songTick: 1.75 * quarter });
  now.mockReturnValue(8125);
  rerender({ beat, transport: "paused" });
  expect(result.current?.songTick).toBe(1.875 * quarter);
  now.mockReturnValue(9000);
  rerender({ beat, transport: "playing" });
  now.mockReturnValue(9125);
  rerender({ beat: click(6), transport: "playing" });
  expect(result.current?.songTick).toBe(2 * quarter);
});

it("resumes the remainder of the original count-in", () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  const { result, rerender } = renderHook(
    (p: Props) => useTimedPosition(take, p.beat, 1, p.transport), { initialProps },
  );
  const beat = click(3);
  rerender({ beat, transport: "playing" });
  now.mockReturnValue(500);
  rerender({ beat, transport: "paused" });
  expect(result.current).toMatchObject({ songCountIn: true, countInTick: -quarter / 2 });
  now.mockReturnValue(8000);
  rerender({ beat, transport: "playing" });
  expect(result.current?.countInTick).toBe(-quarter / 2);
  rerender({ beat: click(4), transport: "playing" });
  expect(result.current).toMatchObject({ songCountIn: false, songTick: 0 });
});

it("holds a finisher's native tick and pass, then follows its next report", () => {
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  const { result, rerender } = renderHook(
    (p: Props) => useTimedPosition(take, p.beat, null, p.transport), { initialProps },
  );
  const beat = { ...click(128), songBar: 0, songTick: 240, songPass: 4 };
  rerender({ beat, transport: "playing" });
  now.mockReturnValue(250);
  rerender({ beat, transport: "paused" });
  expect(result.current).toMatchObject({ songTick: 240 + quarter / 4, songPass: 4 });
  now.mockReturnValue(4000);
  rerender({ beat, transport: "playing" });
  expect(result.current).toMatchObject({ songTick: 240 + quarter / 4, songPass: 4 });
  rerender({ beat: { ...beat, songTick: 960 }, transport: "playing" });
  expect(result.current).toMatchObject({ songTick: 960, songPass: 4 });
});
