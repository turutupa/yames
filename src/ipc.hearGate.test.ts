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
  onSongLoadsInFlight,
  songLoadsInFlight,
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
      if (command === "set_playing") {
        // hear1d, review L1: the Start the Stop superseded is not sent at all.
        expect(seen).toEqual(["set_playing(false)"]);
        return;
      }
      const at = seen.indexOf(command);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(seen.indexOf("set_playing(false)")).toBeGreaterThan(at);
      expect(seen.filter((c) => c.startsWith("set_playing")).at(-1)).toBe("set_playing(false)");
    });
  }

  it("the jam's kit audition: Start requested, Stop requested; only the Stop is sent (hear1d, review L1)", async () => {
    const release = holdHear();
    void setPlaying(true);
    void setPlaying(false);
    await ticks();
    expect(order()).toEqual([]);
    release();
    await ticks();
    expect(order()).toEqual(["set_playing(false)"]);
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

describe("the third read's findings (hear1d, review hear1c)", () => {
  /** The next `invoke(command)` answers only when told (or fails, when told so). */
  const slowCommand = (command: string) => {
    const box: { answer: () => void; fail: () => void } = { answer: () => {}, fail: () => {} };
    mockInvoke.mockImplementationOnce(async (cmd: string) => {
      expect(cmd).toBe(command);
      await new Promise<void>((resolve, reject) => {
        box.answer = resolve;
        box.fail = () => reject(new Error("no song"));
      });
      return undefined;
    });
    return box;
  };

  it("M3: a song load not the preview's is in flight until it answers", async () => {
    const watcher = vi.fn();
    const off = onSongLoadsInFlight(watcher);
    const slow = slowCommand("load_song");
    const done = loadSong(TRANSPORT);
    // Still the same tick: counted, and on the wire.
    expect(songLoadsInFlight()).toBe(1);
    expect(sent("load_song")).toBe(true);
    expect(watcher).toHaveBeenCalledTimes(1);
    await ticks();
    expect(songLoadsInFlight()).toBe(1);
    slow.answer();
    await done;
    expect(songLoadsInFlight()).toBe(0);
    expect(watcher).toHaveBeenCalledTimes(2);
    off();
  });

  it("M3: and until it fails, if it fails", async () => {
    const slow = slowCommand("load_song");
    const done = loadSong(TRANSPORT);
    expect(songLoadsInFlight()).toBe(1);
    slow.fail();
    await expect(done).rejects.toThrow("no song");
    expect(songLoadsInFlight()).toBe(0);
  });

  it("L-b (pol3b): a range change installs a song too, and is counted until it answers or fails", async () => {
    const before = foreignSongLoads();
    const slow = slowCommand("set_song_range");
    const done = setSongRange({ startBar: 1, endBar: 4 }, true, 80);
    // The same tick: counted, on the wire, and another song for M1's orphan check.
    expect(songLoadsInFlight()).toBe(1);
    expect(sent("set_song_range")).toBe(true);
    expect(foreignSongLoads()).toBe(before + 1);
    await ticks();
    expect(songLoadsInFlight()).toBe(1);
    slow.answer();
    await done;
    expect(songLoadsInFlight()).toBe(0);
    const failing = slowCommand("set_song_range");
    const refused = setSongRange({ startBar: 1, endBar: 4 }, false, 100);
    expect(songLoadsInFlight()).toBe(1);
    failing.fail();
    await expect(refused).rejects.toThrow("no song");
    expect(songLoadsInFlight()).toBe(0);
  });

  it("L-a (pol3b): two toggles while the hold waits are a Start and a Stop of nothing: neither is sent; a third is one toggle", async () => {
    const release = holdHear();
    void togglePlayback();
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(sent("toggle_playback")).toBe(false);
    // Three presses from the held state: one toggle, sent once the hold lets go.
    mockInvoke.mockClear();
    const again = holdHear();
    void togglePlayback();
    void togglePlayback();
    void togglePlayback();
    await ticks();
    expect(sent("toggle_playback")).toBe(false);
    again();
    await ticks();
    expect(order()).toEqual(["toggle_playback"]);
  });

  it("L-a (pol3b): a call made to wait between two toggles keeps both, in order", async () => {
    const release = holdHear();
    void togglePlayback();
    void setPlaying(true);
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["toggle_playback", "set_playing(true)", "toggle_playback"]);
  });

  it("L-a (pol3b review L2): a toggle left waiting by an earlier test never merges with a later one's", async () => {
    holdHear();
    void togglePlayback();
    __resetHearHoldForTests();
    mockInvoke.mockClear();
    const release = holdHear();
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["toggle_playback"]);
  });

  // pol3b review L1: the metronome's Play and a jam's arm a count-in before the toggle.
  it("L1 (pol5): two counted-in Plays while the hold waits send nothing; a third is one arm and one toggle", async () => {
    const release = holdHear();
    void armCountIn(4);
    void togglePlayback();
    void armCountIn(4);
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(sent("arm_count_in")).toBe(false);
    expect(sent("toggle_playback")).toBe(false);
    mockInvoke.mockClear();
    const again = holdHear();
    for (let i = 0; i < 3; i += 1) {
      void armCountIn(4);
      void togglePlayback();
    }
    await ticks();
    again();
    await ticks();
    expect(order()).toEqual(["arm_count_in", "toggle_playback"]);
  });

  // pol5 review 2, LOW 4: a toggle takes only the arm made in its own task.
  it("LOW 4 (pol5b): counted-in Plays pressed in separate tasks still merge, arm with toggle", async () => {
    const release = holdHear();
    void armCountIn(4);
    void togglePlayback();
    await ticks();
    void armCountIn(4);
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual([]);
  });

  it("LOW 4 (pol5b): a setlist runner's arm is not adopted by a later toggle, so a merging toggle cannot drop it", async () => {
    const release = holdHear();
    void armCountIn(2);
    await ticks();
    void togglePlayback();
    await ticks();
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["arm_count_in"]);
  });

  it("LOW 4 (pol5b): nor taken as the arm between two toggles", async () => {
    const release = holdHear();
    void togglePlayback();
    await ticks();
    void armCountIn(2);
    await ticks();
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["toggle_playback", "arm_count_in", "toggle_playback"]);
  });

  it("L1 (pol5): an arm that a Start follows, not a toggle, is kept, and so is the waiting toggle", async () => {
    const release = holdHear();
    void togglePlayback();
    void armCountIn(4);
    void setPlaying(true);
    void togglePlayback();
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["toggle_playback", "arm_count_in", "set_playing(true)", "toggle_playback"]);
  });

  it("L-a (pol3b): nothing held, two toggles both leave in the same tick", () => {
    void togglePlayback();
    void togglePlayback();
    expect(order()).toEqual(["toggle_playback", "toggle_playback"]);
  });

  it("M3: the preview's own load is not counted", () => {
    void asHear(() => loadSong(TRANSPORT));
    expect(songLoadsInFlight()).toBe(0);
  });

  it("L1: Start, Stop, Start held: the first Start is dropped, the transport ends playing", async () => {
    const release = holdHear();
    void setPlaying(true);
    void setPlaying(false);
    void setPlaying(true);
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["set_playing(false)", "set_playing(true)"]);
  });

  it("L1: only a Stop drops a held Start: a song's clear or a ramp's stop does not, nor is a held toggle ever dropped", async () => {
    const release = holdHear();
    void setPlaying(true);
    void clearSong();
    void togglePlayback();
    void setPlaying(false);
    await ticks();
    release();
    await ticks();
    expect(order()).toEqual(["set_playing(true)", "clear_song", "toggle_playback", "set_playing(false)"]);
  });

  it("L1: with nothing held, a Start and a Stop both leave in the same tick, in order", () => {
    void setPlaying(true);
    void setPlaying(false);
    expect(order()).toEqual(["set_playing(true)", "set_playing(false)"]);
  });

  it("M1: a hold never released: at the cap every held call runs once, in the order it was made", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    holdHear();
    void armCountIn(4);
    void togglePlayback();
    void setPlaying(false);
    void loadSong(TRANSPORT);
    await vi.advanceTimersByTimeAsync(HEAR_FREE_CAP_MS - 1);
    expect(order()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(order()).toEqual(["arm_count_in", "toggle_playback", "set_playing(false)", "load_song"]);
    await vi.advanceTimersByTimeAsync(HEAR_FREE_CAP_MS);
    expect(order()).toEqual(["arm_count_in", "toggle_playback", "set_playing(false)", "load_song"]);
  });
});
