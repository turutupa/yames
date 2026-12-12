/**
 * FullscreenView feature preservation tests.
 *
 * Locks in:
 * - Renders the BPM display
 * - Escape key calls onExit
 * - Double-click on the root calls onExit
 * - Renders 7 zen-style options (focus/pulse/gravity/radar/cosmos/warp/rain)
 *   when the theme picker is opened
 */
import { describe, it, expect, vi } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/react";
import { FullscreenView } from "./FullscreenView";
import { DEFAULT_TEST_STATE } from "../../test/mocks";
import { engineTick } from "../../test/engineTicks";

const baseProps = {
  state: DEFAULT_TEST_STATE,
  currentBeat: null,
  activeTab: "beat" as const,
};

describe("FullscreenView", () => {
  it("renders the BPM number", () => {
    const { container } = render(
      <FullscreenView {...baseProps} onExit={vi.fn()} />,
    );
    const bpm = container.querySelector(".fs-bpm");
    expect(bpm?.textContent).toContain("120");
  });

  it("pressing Escape calls onExit", () => {
    const onExit = vi.fn();
    render(<FullscreenView {...baseProps} onExit={onExit} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onExit).toHaveBeenCalled();
  });

  it("double-click on the root calls onExit", () => {
    const onExit = vi.fn();
    const { container } = render(
      <FullscreenView {...baseProps} onExit={onExit} />,
    );
    const root = container.querySelector(".fullscreen-view") as HTMLElement;
    fireEvent.doubleClick(root);
    expect(onExit).toHaveBeenCalled();
  });

  it("clicking theme trigger reveals 7 zen-style options", async () => {
    const { container } = render(
      <FullscreenView {...baseProps} onExit={vi.fn()} />,
    );
    const trigger = container.querySelector(".zen-theme-trigger") as HTMLElement;
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger);
    await waitFor(() => {
      const opts = container.querySelectorAll(".zen-theme-option");
      expect(opts.length).toBe(7);
    });
  });

  /**
   * The Zen drill tab took its dot count from `ramp.beatsPerBar` while
   * `activeBeat` is the engine's `measureBeat` — which the engine only
   * wraps at `beatsPerBar` WHILE THE RAMP IS RUNNING. With the ramp
   * stopped in a meter longer than beatsPerBar, `measureBeat` ran past
   * the last rendered dot and nothing ever lit.
   */
  describe("drill tab dot count", () => {
    const sevenEight = {
      ...DEFAULT_TEST_STATE,
      timeSignature: 7,
      beatGroups: [3, 2, 2],
      speedRamp: { ...DEFAULT_TEST_STATE.speedRamp, beatsPerBar: 4 },
    };
    /*
     * A tick in 7/8, grouped 2+2+3 — and the accents that grouping really
     * produces. This fixture used to flatten them to "beat 0 or nothing",
     * so the one thing this meter is here to exercise, that a group start
     * inside a bar is an ACCENT and not a bar line, was never on screen.
     */
    const beat = (measureBeat: number) =>
      engineTick({ beat: measureBeat, measureBeat, beatGroups: sevenEight.beatGroups });

    it("uses the meter total when the ramp is NOT active", () => {
      const { container } = render(
        <FullscreenView
          state={sevenEight}
          currentBeat={beat(6)}
          activeTab="drill"
          onExit={vi.fn()}
        />,
      );
      expect(container.querySelectorAll(".fs-beat").length).toBe(7);
      // Bar position 6 exists and lights — under the old formula only
      // four dots were drawn and this beat lit nothing.
      expect(container.querySelectorAll(".fs-beat.active").length).toBe(1);
    });

    it("uses the ramp's beatsPerBar while the ramp IS active", () => {
      const rampOn = {
        ...sevenEight,
        speedRamp: {
          ...sevenEight.speedRamp,
          active: true,
          warmupCount: 4,
          warmupBeats: 4,
        },
      };
      const { container } = render(
        <FullscreenView
          state={rampOn}
          currentBeat={beat(2)}
          activeTab="drill"
          onExit={vi.fn()}
        />,
      );
      expect(container.querySelectorAll(".fs-beat").length).toBe(4);
      expect(container.querySelectorAll(".fs-beat.active").length).toBe(1);
    });

    it("lights a dot for every bar position in both ramp states", () => {
      for (const [state, bars] of [
        [sevenEight, 7],
        [
          {
            ...sevenEight,
            speedRamp: {
              ...sevenEight.speedRamp,
              active: true,
              warmupCount: 4,
              warmupBeats: 4,
            },
          },
          4,
        ],
      ] as const) {
        for (let pos = 0; pos < bars; pos++) {
          const { container, unmount } = render(
            <FullscreenView
              state={state}
              currentBeat={beat(pos)}
              activeTab="drill"
              onExit={vi.fn()}
            />,
          );
          expect(
            container.querySelectorAll(".fs-beat.active").length,
            `bar position ${pos} of ${bars} lit no dot`,
          ).toBe(1);
          unmount();
        }
      }
    });

    it("lights a group start inside the bar as an accent, and it is no bar line", () => {
      /*
       * 7/8 as 3+2+2: beat 3 opens the second group. The engine calls that a
       * MIDDLE accent — `accentLevel` 1 — and the dot lights accented while
       * the bar carries on. The fixture this file used to carry flattened
       * every accent to "beat 0 or nothing", so the one thing this meter is
       * on screen to show was never tried.
       */
      const live = beat(3);
      expect(live.accentLevel).toBe(1);
      expect(live.isDownbeat).toBe(true); // a whole beat...
      expect(live.measureBeat === 0).toBe(false); // ...and not the bar's
      const { container } = render(
        <FullscreenView state={sevenEight} currentBeat={live} activeTab="beat" onExit={vi.fn()} />,
      );
      const active = container.querySelectorAll(".fs-beat.active");
      expect(active).toHaveLength(1);
      expect(active[0].classList.contains("accent")).toBe(true);
    });
  });
});

/**
 * Zen over a jam (JAM_MODE §4.7): the chord and the beat, nothing else.
 *
 * What is worth pinning is the "nothing else": the value of this screen is
 * what it leaves out, and a control that creeps back in — a tempo nudge, a
 * meter button — is the whole feature quietly undone.
 */
describe("FullscreenView — a jam", () => {
  const jam = {
    chord: "A7",
    next: { name: "D7", inBars: 4 },
    bar: 2,
    bars: 12,
    chorus: 3,
  };

  const renderJam = (overrides: Partial<typeof jam> | null = {}) =>
    render(
      <FullscreenView
        state={DEFAULT_TEST_STATE}
        currentBeat={null}
        activeTab="jam"
        jam={overrides === null ? null : { ...jam, ...overrides }}
        onExit={vi.fn()}
      />,
    );

  it("makes the chord the largest thing on the screen", () => {
    const { container } = renderJam();
    expect(container.querySelector(".fs-jam-chord")?.textContent).toBe("A7");
  });

  it("says what is coming and when", () => {
    const { container } = renderJam();
    expect(container.querySelector(".fs-jam-next")?.textContent).toContain("D7");
    expect(container.querySelector(".fs-jam-next")?.textContent).toContain("4");
  });

  it("says the bar and the chorus", () => {
    const { container } = renderJam();
    const where = container.querySelector(".fs-jam-where")?.textContent ?? "";
    expect(where).toContain("3");
    expect(where).toContain("12");
  });

  it("keeps the beat", () => {
    const { container } = renderJam();
    expect(container.querySelectorAll(".fs-beat").length).toBeGreaterThan(0);
  });

  it("shows nothing else — no tempo, no meter button, no ramp", () => {
    const { container } = renderJam();
    expect(container.querySelector(".fs-bpm")).toBeNull();
    expect(container.querySelector(".fs-ramp-progress")).toBeNull();
    // The metronome's own nudges and its meter button are the controls that
    // would put the band out of step with the bar the engine checks.
    expect(container.querySelectorAll(".fs-ctrl-btn").length).toBe(0);
    // Play is still there: Zen is somewhere you start and stop from.
    expect(container.querySelector(".fs-play-btn")).not.toBeNull();
  });

  it("is Zen as it always was when no jam is loaded", () => {
    const { container } = renderJam(null);
    expect(container.querySelector(".fs-jam-chord")).toBeNull();
    expect(container.querySelector(".fs-bpm")?.textContent).toContain("120");
  });

  it("draws a blank rather than repeating itself over a one-chord jam", () => {
    const { container } = renderJam({ next: null });
    expect(container.querySelector(".fs-jam-next")?.textContent?.trim()).toBe("");
  });

  it("puts the meter buttons away for a jam STEP of a setlist too", () => {
    // A setlist step can be a jam, and a setlist reads as "beat" here — so
    // the two controls that break a band were live in Zen with the band
    // playing behind them. Pressing one sets a meter the loaded table was not
    // written for, the engine refuses the table, and the drummer disappears
    // with nothing on screen to say why.
    const { container } = render(
      <FullscreenView
        state={DEFAULT_TEST_STATE}
        currentBeat={null}
        activeTab="beat"
        jamOnEngine
        onExit={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".fs-ctrl-btn").length).toBe(0);
    // Everything else the metronome tab has in Zen is untouched.
    expect(container.querySelector(".fs-bpm")?.textContent).toContain("120");
    expect(container.querySelector(".fs-play-btn")).not.toBeNull();
  });

  it("leaves them alone on the metronome tab with no band anywhere", () => {
    const { container } = render(
      <FullscreenView
        state={DEFAULT_TEST_STATE}
        currentBeat={null}
        activeTab="beat"
        onExit={vi.fn()}
      />,
    );
    expect(container.querySelectorAll(".fs-ctrl-btn").length).toBeGreaterThan(0);
  });
});

// w3-polish2 item 5: Zen counts tempos on the Drill's own ladder, with the Drill's gate.
describe("FullscreenView — the drill's tempo count", () => {
  const ramp = {
    ...DEFAULT_TEST_STATE.speedRamp,
    startBpm: 80,
    targetBpm: 100,
    increment: 10,
    mode: "linear" as const,
    cyclic: false,
    active: true,
    warmupBeats: 0,
    warmupCount: 0,
    currentStep: 1,
    currentBpm: 90,
  };
  const step = (speedRamp: typeof ramp) =>
    render(
      <FullscreenView state={{ ...DEFAULT_TEST_STATE, speedRamp }} currentBeat={null} activeTab="drill" onExit={vi.fn()} />,
    ).container.querySelector(".fs-ramp-step")?.textContent;

  it("says Tempo N of M on a linear run", () => {
    expect(step(ramp)).toBe("Tempo 2 of 3");
  });

  it("says Tempo N alone on a Round-trip or Adaptive run", () => {
    expect(step({ ...ramp, cyclic: true, currentStep: 22 })).toBe("Tempo 23");
    expect(step({ ...ramp, mode: "adaptive" as never })).toBe("Tempo 2");
  });
});
