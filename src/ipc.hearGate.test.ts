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
  clearSong,
  loadSong,
  setJam,
  setJamPosition,
  setPlaying,
  setSongRange,
  startSpeedRamp,
  startSpeedRampFrom,
  stopSpeedRamp,
  togglePlayback,
} from "./ipc";
import {
  __resetHearHoldForTests,
  asHear,
  foreignSongLoads,
  HEAR_FREE_CAP_MS,
  hearPending,
  holdHear,
  onHearClaimed,
} from "./session/hearHold";
import type { SongTransport } from "./songs/types";
import type { JamEngineConfig, JamPositionCommand } from "./jam/types";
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

  it("a hold that is never released costs a starter the cap at most, then it sends", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    holdHear();
    const done = setPlaying(true);
    await vi.advanceTimersByTimeAsync(HEAR_FREE_CAP_MS - 1);
    expect(sent("set_playing")).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(sent("set_playing")).toBe(true);
  });
});

/** The commands sent so far, `set_playing` written with its value. */
const order = () =>
  mockInvoke.mock.calls.map((c) =>
    c[0] === "set_playing" ? `set_playing(${(c[1] as { playing: boolean }).playing})` : String(c[0]),
  );

describe("a Stop never overtakes a held Start (hear1c, review H1)", () => {
  for (const [name, start, command] of STARTERS) {
    it(`${name}, then setPlaying(false): the Stop lands after ${command}, and the transport ends stopped`, async () => {
      const release = holdHear();
      const started = start();
      const stopped = setPlaying(false);
      await ticks();
      expect(sent(command)).toBe(false);
      expect(sent("set_playing")).toBe(false);
      release();
      await Promise.all([started, stopped]);
      const seen = order();
      const at = seen.indexOf(command === "set_playing" ? "set_playing(true)" : command);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(seen.indexOf("set_playing(false)")).toBeGreaterThan(at);
      expect(seen.filter((c) => c.startsWith("set_playing")).at(-1)).toBe("set_playing(false)");
    });
  }

  it("the jam's kit audition: Start requested, Stop requested, Stop lands after Start", async () => {
    const release = holdHear();
    void setPlaying(true);
    void setPlaying(false);
    await ticks();
    expect(order()).toEqual([]);
    release();
    await ticks();
    expect(order()).toEqual(["set_playing(true)", "set_playing(false)"]);
  });

  it("the ramp: stopSpeedRamp lands after a held start_speed_ramp", async () => {
    const release = holdHear();
    void startSpeedRamp();
    void stopSpeedRamp();
    await ticks();
    expect(order()).toEqual([]);
    release();
    await ticks();
    expect(order()).toEqual(["start_speed_ramp", "stop_speed_ramp"]);
  });

  it("the song: clearSong lands after a held load_song", async () => {
    const release = holdHear();
    void loadSong(TRANSPORT);
    void clearSong();
    await ticks();
    expect(order()).toEqual([]);
    release();
    await ticks();
    expect(order()).toEqual(["load_song", "clear_song"]);
  });

  it("with a hold out but no claim waiting, the Stops leave in the same tick", () => {
    holdHear();
    expect(hearPending()).toBeNull();
    void setPlaying(false);
    void stopSpeedRamp();
    void clearSong();
    expect(order()).toEqual(["set_playing(false)", "stop_speed_ramp", "clear_song"]);
  });

  it("the preview's own stop and clear never wait on the claim they answer (no deadlock)", () => {
    holdHear();
    void setPlaying(true);
    expect(hearPending()).not.toBeNull();
    void asHear(() => setPlaying(false));
    void asHear(() => clearSong());
    expect(order()).toEqual(["set_playing(false)", "clear_song"]);
  });

  it("two held starters keep their order on one release (arm, then toggle)", async () => {
    const release = holdHear();
    void armCountIn(4);
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["arm_count_in", "toggle_playback"]);
  });

  it("position jobs queued behind a held table keep their order", async () => {
    const release = holdHear();
    void setJam(JAM);
    void setJamPosition({} as JamPositionCommand);
    await ticks();
    expect(order()).toEqual([]);
    release();
    await ticks();
    expect(order()).toEqual(["set_jam", "set_jam_position"]);
  });

  it("once the claim has gone, a Stop is back to the same tick", async () => {
    const release = holdHear();
    const started = setPlaying(true);
    release();
    await started;
    await ticks();
    expect(hearPending()).toBeNull();
    mockInvoke.mockClear();
    void setPlaying(false);
    expect(order()).toEqual(["set_playing(false)"]);
  });
});

describe("the review's small ones (hear1c)", () => {
  it("a jam clear-down cuts no preview: set_jam(null) does not claim (L2)", async () => {
    holdHear();
    const claimed = vi.fn();
    const off = onHearClaimed(claimed);
    await setJam(null);
    expect(claimed).not.toHaveBeenCalled();
    expect(sent("set_jam")).toBe(true);
    off();
  });

  it("a preview that throws while letting go does not cost the starter its send (L3)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const release = holdHear();
    const off = onHearClaimed(() => {
      throw new Error("boom");
    });
    const done = togglePlayback();
    release();
    await done;
    expect(sent("toggle_playback")).toBe(true);
    off();
    warn.mockRestore();
  });

  it("every loadSong but the preview's counts as another song (M1's generation)", () => {
    const before = foreignSongLoads();
    void asHear(() => loadSong(TRANSPORT));
    expect(foreignSongLoads()).toBe(before);
    void loadSong(TRANSPORT);
    expect(foreignSongLoads()).toBe(before + 1);
  });
});
