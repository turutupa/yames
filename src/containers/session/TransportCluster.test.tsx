/**
 * The transport cluster's own behaviour (w3-attempt): Restart presses once,
 * Next ignores presses for 600 ms after it was Restart (a slip guard, a UI
 * timer with aria-disabled), − / + are aria-disabled rather than disabled while
 * a Take runs, "try 75?" and "stay at 80" only move the tempo and hand focus to
 * the play slot, and the component does not render again for equal props.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SECOND_GUARD_MS, TransportCluster, type TransportClusterProps } from "./TransportCluster";
import { takeTransport, type TransportInput } from "./transportModel";
import type { RunState } from "../../session/runner";
import type { PlanStep } from "../../session/planner";
import type { Exercise } from "../../paths/format";

afterEach(cleanup);

// Counts the cluster's renders: it fits its label once per render.
const fits = vi.hoisted(() => ({ n: 0 }));
vi.mock("./hooks/useFitOneLine", async (orig) => ({
  ...(await orig<typeof import("./hooks/useFitOneLine")>()),
  useFitOneLine: () => {
    fits.n += 1;
  },
}));

const t = (key: string) => key;
const STEP = { id: "s1", kind: "exercise", role: "focus", title: "Four fingers" } as unknown as PlanStep;
const NEXT = { id: "s2", kind: "exercise", role: "next", title: "Spider walk" } as unknown as PlanStep;
const EXERCISE = { tempo: { passAtBpm: 100, rungs: [{ bpm: 80, grading: "graded" }] } } as unknown as Exercise;

function handlers() {
  return {
    onGo: vi.fn(),
    onNext: vi.fn(),
    onRestart: vi.fn(),
    onPause: vi.fn(),
    onSlower: vi.fn(),
    onFaster: vi.fn(),
    onStay: vi.fn(),
    onGraded: vi.fn(),
    onJustPlay: vi.fn(),
    onRemember: vi.fn(),
  };
}

function props(phase: RunState["phase"], over: Partial<TransportInput> = {}, h = handlers()): TransportClusterProps {
  const run = { phase, bpm: 80, stepIndex: 0, plan: { steps: [STEP, NEXT] }, outcomes: [], lastTry: null, tries: 0, ungraded: null } as unknown as RunState;
  const locked = phase === "playing" || phase === "listening";
  const model = takeTransport(
    t,
    {
      run,
      big: phase === "playing" ? { kind: "endTake" } : phase === "result" ? { kind: "again", bpm: 80 } : { kind: "playTake", bpm: 80 },
      exercise: EXERCISE,
      bars: 10,
      tryLine: null,
      tempoCaption: { kind: "below", passAt: 100, clean: null, remembered: null },
      nudges: { slower: !locked, faster: !locked, slowerWhy: null, fasterWhy: null },
      nextTakeBpm: 80,
      suggested: null,
      start: phase === "ready" ? { label: "x", busy: false, needsInput: false, ask: false } : null,
      canStart: true,
      keys: { next: "N", restart: "R", space: "Space" },
      ...over,
    },
    (s) => (s as { title: string }).title,
  );
  return { ...model, ...h, remember: null };
}

describe("TransportCluster", () => {
  it("Restart (the second slot while a Take runs) calls restart once", () => {
    const h = handlers();
    render(<TransportCluster {...props("playing", {}, h)} />);
    fireEvent.click(screen.getByTestId("session-restart"));
    expect(h.onRestart).toHaveBeenCalledTimes(1);
    expect(h.onNext).not.toHaveBeenCalled();
    expect(h.onGo).not.toHaveBeenCalled();
  });

  it("Stop in the play slot is the big action", () => {
    const h = handlers();
    render(<TransportCluster {...props("playing", {}, h)} />);
    fireEvent.click(screen.getByTestId("session-big"));
    expect(h.onGo).toHaveBeenCalledTimes(1);
  });

  describe("the second slot's guard", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("ignores presses for 600 ms after turning from Restart into Next, then works", () => {
      const h = handlers();
      const { rerender } = render(<TransportCluster {...props("playing", {}, h)} />);
      rerender(<TransportCluster {...props("ready", {}, h)} />);
      const next = screen.getByTestId("session-skip");
      expect(next.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(next);
      expect(h.onNext).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(SECOND_GUARD_MS + 1);
      });
      expect(screen.getByTestId("session-skip").getAttribute("aria-disabled")).toBeNull();
      fireEvent.click(screen.getByTestId("session-skip"));
      expect(h.onNext).toHaveBeenCalledTimes(1);
    });

    it("holds through scoring's empty slot too (Restart → nothing → Next)", () => {
      const h = handlers();
      const { rerender } = render(<TransportCluster {...props("playing", {}, h)} />);
      rerender(<TransportCluster {...props("listening", {}, h)} />);
      rerender(<TransportCluster {...props("result", {}, h)} />);
      fireEvent.click(screen.getByTestId("session-move-on"));
      expect(h.onNext).not.toHaveBeenCalled();
    });

    it("is not there on a first ready screen (no Restart before it)", () => {
      const h = handlers();
      render(<TransportCluster {...props("ready", {}, h)} />);
      fireEvent.click(screen.getByTestId("session-skip"));
      expect(h.onNext).toHaveBeenCalledTimes(1);
    });
  });

  it("while a Take runs − and + are aria-disabled, focusable, and do nothing; the number stays", () => {
    const h = handlers();
    render(<TransportCluster {...props("playing", {}, h)} />);
    for (const id of ["session-slower", "session-faster"]) {
      const b = screen.getByTestId(id) as HTMLButtonElement;
      expect(b.disabled).toBe(false);
      expect(b.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(b);
    }
    expect(h.onSlower).not.toHaveBeenCalled();
    expect(h.onFaster).not.toHaveBeenCalled();
    expect(screen.getByTestId("session-tempo-stepper").textContent).toContain("80");
  });

  it("on ready − and + move the tempo", () => {
    const h = handlers();
    render(<TransportCluster {...props("ready", {}, h)} />);
    fireEvent.click(screen.getByTestId("session-slower"));
    fireEvent.click(screen.getByTestId("session-faster"));
    expect(h.onSlower).toHaveBeenCalledTimes(1);
    expect(h.onFaster).toHaveBeenCalledTimes(1);
  });

  it('"try 75?" only sets the tempo (one step down), then focus is on the play slot', () => {
    const h = handlers();
    render(
      <TransportCluster
        {...props("ready", { tryLine: { kind: "suggestSlower", bpm: 80, to: 75, tries: 3 } }, h)}
      />,
    );
    fireEvent.click(screen.getByTestId("session-try-slower"));
    expect(h.onSlower).toHaveBeenCalledTimes(1);
    expect(h.onGo).not.toHaveBeenCalled();
    expect(h.onRestart).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByTestId("session-big"));
  });

  it('"stay at 80" calls stay, and hands focus to the play slot', () => {
    const h = handlers();
    render(
      <TransportCluster {...props("result", { suggested: { from: 80, to: 90 }, nextTakeBpm: 90, big: { kind: "again", bpm: 90, up: true } }, h)} />,
    );
    fireEvent.click(screen.getByTestId("session-stay-tempo"));
    expect(h.onStay).toHaveBeenCalledTimes(1);
    expect(h.onGo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByTestId("session-big"));
  });

  it("the wrappers carry their test ids, and every button is inside .session-transport", () => {
    const { container } = render(<TransportCluster {...props("ready")} />);
    for (const id of ["session-play-slot", "session-second", "session-tempo-stepper"]) expect(screen.getByTestId(id)).toBeTruthy();
    const buttons = [...container.querySelectorAll("button")];
    expect(buttons.length).toBeGreaterThan(3);
    for (const b of buttons) expect(b.closest(".session-transport")).not.toBeNull();
  });

  it("is memo: equal props from a new render (a beat) do not render it again", () => {
    const h = handlers();
    const { rerender } = render(<TransportCluster {...props("playing", {}, h)} />);
    const first = fits.n;
    expect(first).toBeGreaterThan(0);
    // The shell renders at every beat: new objects, the same primitives and handlers.
    for (let beat = 0; beat < 5; beat++) rerender(<TransportCluster {...props("playing", {}, h)} />);
    expect(fits.n).toBe(first);
    // A real change (the Take stopped) does render it.
    rerender(<TransportCluster {...props("ready", {}, h)} />);
    expect(fits.n).toBeGreaterThan(first);
  });
});
