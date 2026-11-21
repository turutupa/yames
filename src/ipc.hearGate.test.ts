/**
 * hear1b, review M1: a "Hear it" preview's `load_song` can still be in flight
 * when the player starts something else, and on arrival it takes the jam's
 * table away, switches a ramp off and spends a count-in. Every starter in
 * `ipc.ts` whose command that late load (or the preview's late clear) would
 * spoil claims the hold first: the preview is told to let go, and the send
 * leaves only once the hold is released. With no hold out it leaves in the
 * same tick as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  armCountIn,
  loadSong,
  setJam,
  setPlaying,
  setSongRange,
  startSpeedRamp,
  startSpeedRampFrom,
  togglePlayback,
} from "./ipc";
import { __resetHearHoldForTests, asHear, holdHear, onHearClaimed } from "./session/hearHold";
import type { SongTransport } from "./songs/types";
import type { JamEngineConfig } from "./jam/types";
import { mockInvoke } from "./test/mocks";

const TRANSPORT = {} as SongTransport;
const JAM = {} as JamEngineConfig;

/** Each starter, and the command it must hold back. */
const STARTERS: Array<[string, () => Promise<unknown>, string]> = [
  ["setPlaying(true)", () => setPlaying(true), "set_playing"],
  ["togglePlayback", () => togglePlayback(), "toggle_playback"],
  ["startSpeedRamp", () => startSpeedRamp(), "start_speed_ramp"],
  ["startSpeedRampFrom", () => startSpeedRampFrom(2, 90), "start_speed_ramp_from"],
  ["armCountIn", () => armCountIn(4), "arm_count_in"],
  ["setJam (the jam's table)", () => setJam(JAM), "set_jam"],
  ["loadSong", () => loadSong(TRANSPORT), "load_song"],
  ["setSongRange", () => setSongRange({ startBar: 1, endBar: 4 }, false, 100), "set_song_range"],
];

const sent = (command: string) => mockInvoke.mock.calls.some((c) => c[0] === command);
const ticks = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

beforeEach(() => {
  __resetHearHoldForTests();
  mockInvoke.mockClear();
});

afterEach(() => {
  __resetHearHoldForTests();
  vi.useRealTimers();
});

describe("every starter waits for a preview to let go", () => {
  for (const [name, start, command] of STARTERS) {
    it(`${name}: the preview is told, and ${command} leaves only after its release`, async () => {
      const release = holdHear();
      const claimed = vi.fn();
      const off = onHearClaimed(claimed);
      const done = start();
      await ticks();
      expect(claimed).toHaveBeenCalledTimes(1);
      expect(sent(command)).toBe(false);
      release();
      await done;
      expect(sent(command)).toBe(true);
      off();
    });

    it(`${name}: with no preview out, ${command} leaves in the same tick`, () => {
      const claimed = vi.fn();
      const off = onHearClaimed(claimed);
      void start();
      // The jam's table goes through its queue's drain, one microtask on.
      if (command !== "set_jam") expect(sent(command)).toBe(true);
      expect(claimed).not.toHaveBeenCalled();
      off();
    });
  }

  it("the preview's own sends are let through", () => {
    holdHear();
    const claimed = vi.fn();
    const off = onHearClaimed(claimed);
    void asHear(() => loadSong(TRANSPORT));
    void asHear(() => setPlaying(true));
    expect(sent("load_song")).toBe(true);
    expect(sent("set_playing")).toBe(true);
    expect(claimed).not.toHaveBeenCalled();
    off();
  });

  it("a stop of the transport is never held", () => {
    holdHear();
    void setPlaying(false);
    expect(mockInvoke).toHaveBeenCalledWith("set_playing", { playing: false });
  });

  it("a hold that is never released costs a starter the cap at most, then it sends", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    holdHear();
    const done = setPlaying(true);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(sent("set_playing")).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(sent("set_playing")).toBe(true);
  });
});
