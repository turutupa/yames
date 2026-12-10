import { act, render, screen } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOOP_STAGE, useNeck, type NeckNote, type NeckStage, type NeckView } from "./api";
import { CALM_FPS, HIDE_DELAY_MS, LOST_GRACE_MS, SETTLE_CHECK_MS, StageController, stripHeight } from "./controller";
import { TAKE_FPS_LOW, TAKE_FPS_MAX, TakeRate } from "./takeRate";
import type { EngineModule, EngineOptions, StageEngine } from "./engineTypes";
import { fallbackRange, pitchOf } from "./FallbackNeck";
import { NeckStageHost, NeckStageProvider, SLOW_NOTICE_MS } from "./NeckStageProvider";
import { getStagePrefs, noteFastProbe, noteSlowProbe, resetStagePrefsForTest, setForceFlat, setNeck3d, subscribeStagePrefs, wantsFlat } from "./prefs";
import { webgl2Available } from "./webgl";

type FakeEngine = StageEngine & { calls: string[]; opts: EngineOptions; busyFrames: number; disposed: boolean };

function fakeEngineModule(probeTimes: number[] = [6, 1, 1, 1, 1]): { mod: EngineModule; engines: FakeEngine[] } {
  const engines: FakeEngine[] = [];
  const mod: EngineModule = {
    createEngine: async (opts) => {
      const e: FakeEngine = {
        tier: 2,
        calls: [],
        opts,
        busyFrames: 0,
        disposed: false,
        setView: (v, _r, instant) => e.calls.push(`view:${v.kind}:${instant ? "cut" : "fly"}`),
        refit: () => e.calls.push("refit"),
        setNotes: (n, fade) => e.calls.push(`notes:${n.length}:${fade}`),
        pluck: (s, f, k) => e.calls.push(`pluck:${s}:${f}:${k}`),
        sweep: () => e.calls.push("sweep"),
        setPalette: () => e.calls.push("palette"),
        resize: () => e.calls.push("resize"),
        frame: () => {
          e.calls.push("frame");
          return e.busyFrames-- > 0;
        },
        lowerQuality: () => false,
        warm: () => e.calls.push("warm"),
        probe: (n) => {
          e.calls.push(`probe:${n}`);
          return probeTimes.slice();
        },
        dispose: () => {
          e.disposed = true;
        },
      };
      engines.push(e);
      return e;
    },
  };
  return { mod, engines };
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await act(async () => {});
};

/** A screen that frames the neck into its slot, the way W5's screens will. */
function Screen({ view, notes = [], onStage }: { view: NeckView; notes?: NeckNote[]; onStage?: (s: NeckStage) => void }) {
  const neck = useNeck();
  const slot = useRef<HTMLDivElement>(null);
  onStage?.(neck);
  useEffect(() => {
    neck.setView(view, slot.current);
    return () => neck.setView({ kind: "hidden" }, null);
  }, [neck, view]);
  useEffect(() => {
    neck.setNotes(notes, { fade: 0 });
  }, [neck, notes]);
  return <div data-testid="slot" ref={slot} style={{ height: 300 }} />;
}

const D7: NeckNote[] = [
  { string: 1, fret: 5, kind: "aim", label: "A" },
  { string: 2, fret: 8, kind: "clash", label: "G" },
  { string: 3, fret: 7, kind: "tone", label: "D" },
];

describe("useNeck without a provider", () => {
  it("is the no-op stage, and every call is harmless", () => {
    let got: NeckStage | null = null;
    function Probe() {
      got = useNeck();
      return null;
    }
    render(<Probe />);
    expect(got).toBe(NOOP_STAGE);
    expect(got!.is3d).toBe(false);
    expect(() => {
      got!.setView({ kind: "whole" }, document.body);
      got!.setNotes(D7, { fade: 1 });
      got!.pluck(1, 5, "aim");
      got!.sweep();
      got!.setTakeRunning(true);
      got!.setView({ kind: "hidden" }, null);
    }).not.toThrow();
  });
});

describe("the fallback (no WebGL2)", () => {
  it("happy-dom has no WebGL2, so the real provider takes the fallback", async () => {
    expect(webgl2Available()).toBe(false);
    let stage: NeckStage | null = null;
    render(
      <NeckStageProvider>
        <Screen view={{ kind: "zoom", from: 4, to: 9 }} notes={D7} onStage={(s) => (stage = s)} />
      </NeckStageProvider>,
    );
    await flush();
    expect(stage!.is3d).toBe(false);
    const slot = screen.getByTestId("slot");
    expect(slot.querySelector('[data-testid="neck-fallback"]')).not.toBeNull();
    expect(screen.getByTestId("neck-stage").dataset.mode).toBe("fallback");
    // No canvas work at all: the 3D layer stays off.
    expect(screen.getByTestId("neck-stage").dataset.on).toBe("false");
  });

  it("draws Fretboard in the slot with exactly the stage's notes, coloured by kind", async () => {
    // happy-dom lays nothing out; the strip needs a slot with a height.
    const rect = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 800, bottom: 300, width: 800, height: 300, toJSON: () => ({}) } as DOMRect);
    const c = new StageController({ loadEngine: () => Promise.reject(new Error("unused")), webgl2: () => false });
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "zoom", from: 4, to: 9 }} notes={D7} />
      </NeckStageHost>,
    );
    await flush();
    const slot = screen.getByTestId("slot");
    const shown = [...slot.querySelectorAll<SVGCircleElement>('[data-testid="fret-dot"]')].filter((d) => d.style.display !== "none");
    const at = shown.map((d) => `${6 - Number(d.dataset.string)}:${d.dataset.fret}:${d.getAttribute("data-kind")}`).sort();
    expect(at).toEqual(["1:5:aim", "2:8:clash", "3:7:tone"]);
    const labels = [...slot.querySelectorAll(".neck-fallback-label")].map((t) => t.textContent).sort();
    expect(labels).toEqual(["A", "D", "G"]);
    // The overview strip comes with a zoom.
    expect(slot.querySelector('[data-testid="neck-strip"]')).not.toBeNull();
    rect.mockRestore();
  });

  it("follows the view: the whole neck from the nut, a zoom from its first fret", () => {
    expect(fallbackRange({ kind: "whole" })).toEqual({ startFret: 0, frets: 24 });
    expect(fallbackRange({ kind: "zoom", from: 4, to: 9 })).toEqual({ startFret: 4, frets: 6 });
    expect(fallbackRange({ kind: "zoom", from: 0, to: 5 })).toEqual({ startFret: 0, frets: 5 });
    expect(pitchOf(1, 5)).toBe(9); // A on the high E string
    expect(pitchOf(6, 3)).toBe(7); // G on the low E string
  });

  it("draws nothing once the screen asks for hidden", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const c = new StageController({ loadEngine: () => Promise.reject(new Error("unused")), webgl2: () => false });
      const { rerender } = render(
        <NeckStageHost controllerFactory={() => c}>
          <Screen view={{ kind: "whole" }} />
        </NeckStageHost>,
      );
      await flush();
      expect(document.querySelector('[data-testid="neck-fallback"]')).not.toBeNull();
      rerender(<NeckStageHost controllerFactory={() => c}>{null}</NeckStageHost>);
      await act(async () => {
        vi.advanceTimersByTime(HIDE_DELAY_MS + 10);
      });
      expect(c.getSnapshot().view.kind).toBe("hidden");
      expect(document.querySelector('[data-testid="neck-fallback"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the stage with an engine", () => {
  let fake: ReturnType<typeof fakeEngineModule>;
  let loads: number;
  beforeEach(() => {
    fake = fakeEngineModule();
    loads = 0;
  });
  afterEach(() => vi.useRealTimers());
  const controller = () =>
    new StageController({
      loadEngine: async () => {
        loads += 1;
        return fake.mod;
      },
      webgl2: () => true,
    });

  it("loads nothing until a visible view is asked for", async () => {
    const c = controller();
    render(<NeckStageHost controllerFactory={() => c}>{null}</NeckStageHost>);
    await flush();
    expect(loads).toBe(0);
    expect(c.mode).toBe("idle");
    act(() => c.setView({ kind: "hidden" }, null));
    await flush();
    expect(loads).toBe(0);
  });

  it("prewarm builds the engine with nothing on screen, draws no frame, and the first view uses it", async () => {
    const c = controller();
    render(<NeckStageHost controllerFactory={() => c}>{null}</NeckStageHost>);
    await flush();
    // The engine is made in one task, warmed in the next and handed on in a
    // third: wait for the prewarm itself, not for a guess at the timers
    // (Windows orders them differently: the RTX's vitest gate, 2026-11-28).
    let warmed!: Promise<void>;
    act(() => {
      warmed = c.prewarm();
    });
    await act(async () => {
      await warmed;
    });
    await flush();
    expect(loads).toBe(1);
    expect(c.mode).toBe("3d");
    expect(c.getSnapshot().view.kind).toBe("hidden");
    const e = fake.engines[0];
    expect(e.calls).not.toContain("frame");
    expect(e.calls.some((x) => x.startsWith("view:"))).toBe(false);
    expect(c.scheduler.active).toBe(false);
    expect(screen.getByTestId("neck-stage").dataset.on).toBe("false");
    // Asked twice, it does nothing more.
    act(() => {
      void c.prewarm();
    });
    await flush();
    expect(loads).toBe(1);
    // And the Session's first view is a cut on the engine already there.
    act(() => c.setView({ kind: "zoom", from: 3, to: 8 }, null));
    await flush();
    expect(fake.engines.length).toBe(1);
    expect(e.calls).toContain("view:zoom:cut");
  });

  it("a view that arrives between the prewarm's tasks is the one the engine shows (fw-neckperf, RTX gate)", async () => {
    const c = controller();
    render(<NeckStageHost controllerFactory={() => c}>{null}</NeckStageHost>);
    await flush();
    const orig = fake.mod.createEngine;
    fake.mod.createEngine = async (opts) => {
      const e = await orig(opts);
      const warm = e.warm;
      // The Session's first view lands after the warm-up's task, before the handover's.
      e.warm = () => {
        warm();
        setTimeout(() => c.setView({ kind: "zoom", from: 3, to: 8 }, null), 0);
      };
      return e;
    };
    let warmed!: Promise<void>;
    act(() => {
      warmed = c.prewarm();
    });
    await act(async () => {
      await warmed;
    });
    await flush();
    expect(c.mode).toBe("3d");
    expect(c.getSnapshot().view.kind).toBe("zoom");
    const e = fake.engines[0];
    expect(e.calls).toContain("view:zoom:cut");
    expect(e.calls.indexOf("warm")).toBeLessThan(e.calls.indexOf("view:zoom:cut"));
  });

  it("loads on the first view, reports is3d, and hands over the state asked for while loading", async () => {
    const c = controller();
    let stage: NeckStage | null = null;
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} notes={D7} onStage={(s) => (stage = s)} />
      </NeckStageHost>,
    );
    await flush();
    expect(loads).toBe(1);
    expect(c.mode).toBe("3d");
    expect(stage!.is3d).toBe(true);
    const e = fake.engines[0];
    expect(e.calls).toContain("notes:3:0");
    expect(e.calls).toContain("view:whole:cut");
    expect(screen.getByTestId("neck-stage").dataset.on).toBe("true");
    expect(screen.getByTestId("neck-stage").querySelector("canvas")).not.toBeNull();
  });

  it("tells an engine that arrives after a window resize the size it missed", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const c = new StageController({
      loadEngine: async () => {
        await gate;
        return fake.mod;
      },
      webgl2: () => true,
    });
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} notes={D7} />
      </NeckStageHost>,
    );
    await flush();
    expect(c.mode).toBe("loading");
    // The window is restored or maximised while the engine loads.
    act(() => void window.dispatchEvent(new Event("resize")));
    release();
    await flush();
    expect(c.mode).toBe("3d");
    const calls = fake.engines[0].calls;
    expect(calls).toContain("resize");
    expect(calls.indexOf("resize")).toBeLessThan(calls.indexOf("view:whole:cut"));
  });

  it("a slot that moves without resizing after a new view is followed once it settles, never during a Take (e2e finding 5)", async () => {
    const c = controller();
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} notes={D7} />
      </NeckStageHost>,
    );
    await flush();
    const slot = screen.getByTestId("slot");
    let top = 100;
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockImplementation(() => ({ x: 0, y: top, left: 0, top, right: 800, bottom: top + 300, width: 800, height: 300, toJSON: () => ({}) }) as DOMRect);
    try {
      const e = fake.engines[0];
      const wait = (ms: number) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
      // A new ready screen: framed where the slot is as it arrives...
      act(() => c.setView({ kind: "zoom", from: 3, to: 8 }, slot));
      await wait(40);
      e.calls.length = 0;
      // ...and the blocks above it settle a moment later: the slot moves, its size does not.
      top = 160;
      await wait(SETTLE_CHECK_MS[SETTLE_CHECK_MS.length - 1] + 120);
      expect(e.calls).toContain("refit");

      // During a Take nothing extra reads the layout.
      act(() => c.setTakeRunning(true));
      act(() => c.setView({ kind: "zoom", from: 4, to: 9 }, slot));
      await wait(40);
      e.calls.length = 0;
      top = 220;
      await wait(SETTLE_CHECK_MS[SETTLE_CHECK_MS.length - 1] + 120);
      expect(e.calls).not.toContain("refit");
      act(() => c.setTakeRunning(false));
    } finally {
      rect.mockRestore();
    }
  });

  it("does not resize an engine that missed nothing", async () => {
    const c = controller();
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} notes={D7} />
      </NeckStageHost>,
    );
    await flush();
    expect(fake.engines[0].calls).not.toContain("resize");
  });

  it("passes changes through and flies between views on the same screen", async () => {
    const c = controller();
    const { rerender } = render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} />
      </NeckStageHost>,
    );
    await flush();
    const e = fake.engines[0];
    e.calls.length = 0;
    act(() => {
      c.setView({ kind: "zoom", from: 5, to: 9 }, null);
      c.pluck(2, 7, "tone");
      c.sweep();
    });
    expect(e.calls).toEqual(expect.arrayContaining(["view:zoom:fly", "pluck:2:7:tone", "sweep"]));
    rerender(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "zoom", from: 7, to: 12 }} />
      </NeckStageHost>,
    );
    await flush();
    // Unmount (hidden) then mount (zoom) in one commit: no blink, the camera flies.
    expect(e.calls.filter((x) => x.startsWith("view:")).pop()).toBe("view:zoom:fly");
    expect(c.getSnapshot().view.kind).toBe("zoom");
  });

  it("a Take follows the display where the machine holds it (the neck's switch on), and is capped at 30 where it should not be asked", () => {
    const rate = (ua: string) => new TakeRate(() => ({ ua, reducedMotion: false, cores: 8 }), true);
    const fast = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true, takeRate: rate("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130 Edg/130") });
    expect(fast.fpsCap).toBe(CALM_FPS);
    fast.setTakeRunning(true);
    expect(fast.fpsCap).toBe(TAKE_FPS_MAX);
    expect(fast.takeRateWhy).toBe("display");
    fast.setTakeRunning(false);
    expect(fast.fpsCap).toBe(CALM_FPS);

    // WebKitGTK: transforms are likely painted on the CPU.
    const slow = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true, takeRate: rate("Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15") });
    slow.setTakeRunning(true);
    expect(slow.fpsCap).toBe(TAKE_FPS_LOW);
    expect(slow.takeRateWhy).toBe("cpu-compositing");
    slow.setTakeRunning(false);
    expect(slow.fpsCap).toBe(CALM_FPS);
  });

  it("with the neck's switch off, a Take holds the neck to 30 whatever the machine", () => {
    const held = new StageController({
      loadEngine: async () => fake.mod,
      webgl2: () => true,
      takeRate: new TakeRate(() => ({ ua: "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130", reducedMotion: false, cores: 8 }), false),
    });
    held.setTakeRunning(true);
    expect(held.fpsCap).toBe(TAKE_FPS_LOW);
    expect(held.takeRateWhy).toBe("neck-held");
    held.setTakeRunning(false);
    expect(held.fpsCap).toBe(CALM_FPS);
  });

  it("a machine that cannot draw the 3D neck is held to 30 for a Take; a player who chose the flat neck is not", () => {
    const rate = () => new TakeRate(() => ({ ua: "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130", reducedMotion: false, cores: 8 }), true);
    const cannot = new StageController({ loadEngine: async () => fake.mod, webgl2: () => false, slow: () => true, takeRate: rate() });
    cannot.setTakeRunning(true);
    expect(cannot.fpsCap).toBe(TAKE_FPS_LOW);
    expect(cannot.takeRateWhy).toBe("low-tier");
    const chose = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true, flat: () => true, slow: () => false, takeRate: rate() });
    chose.setTakeRunning(true);
    expect(chose.fpsCap).toBe(TAKE_FPS_MAX);
  });

  it("stops rendering when the view goes hidden, and cuts (no flight) when it comes back", async () => {
    const c = controller();
    const host = document.createElement("div");
    document.body.appendChild(host);
    c.attach(host);
    c.setView({ kind: "whole" }, null);
    await flush();
    const e = fake.engines[0];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    c.setView({ kind: "hidden" }, null);
    vi.advanceTimersByTime(HIDE_DELAY_MS + 10);
    expect(c.getSnapshot().view.kind).toBe("hidden");
    e.calls.length = 0;
    c.pluck(1, 1, "aim");
    c.sweep();
    expect(e.calls).toEqual([]);
    expect(c.scheduler.active).toBe(false);
    c.setView({ kind: "zoom", from: 1, to: 5 }, null);
    expect(e.calls).toContain("view:zoom:cut");
    c.detach();
  });

  it("frees the engine when the provider unmounts", async () => {
    const c = controller();
    const { unmount } = render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} />
      </NeckStageHost>,
    );
    await flush();
    expect(fake.engines[0].disposed).toBe(false);
    unmount();
    expect(fake.engines[0].disposed).toBe(true);
    expect(document.querySelector("canvas.neck-stage-canvas")).toBeNull();
  });

  it("throws away an engine that finishes loading after the provider went away", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const c = new StageController({
      loadEngine: async () => {
        await gate;
        return fake.mod;
      },
      webgl2: () => true,
    });
    const host = document.createElement("div");
    c.attach(host);
    c.setView({ kind: "whole" }, null);
    c.detach();
    release();
    await flush();
    expect(fake.engines.length).toBe(0);
    expect(c.mode).toBe("idle");
  });

  it("falls back to the SVG neck when the engine cannot load", async () => {
    const c = new StageController({ loadEngine: () => Promise.reject(new Error("no chunk")), webgl2: () => true });
    let stage: NeckStage | null = null;
    render(
      <NeckStageHost controllerFactory={() => c}>
        <Screen view={{ kind: "whole" }} onStage={(s) => (stage = s)} />
      </NeckStageHost>,
    );
    await flush();
    expect(c.mode).toBe("fallback");
    expect(stage!.is3d).toBe(false);
    expect(c.errors[0]).toContain("no chunk");
    expect(screen.getByTestId("slot").querySelector('[data-testid="neck-fallback"]')).not.toBeNull();
  });

  it("waits out a lost context, and falls back if it is not restored", async () => {
    const c = controller();
    const host = document.createElement("div");
    c.attach(host);
    c.setView({ kind: "whole" }, null);
    await flush();
    const e = fake.engines[0];
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    e.opts.onLost();
    vi.advanceTimersByTime(LOST_GRACE_MS - 100);
    expect(c.mode).toBe("3d");
    e.opts.onRestored();
    vi.advanceTimersByTime(LOST_GRACE_MS);
    expect(c.mode).toBe("3d");
    e.opts.onLost();
    vi.advanceTimersByTime(LOST_GRACE_MS + 10);
    expect(c.mode).toBe("fallback");
    expect(e.disposed).toBe(true);
    c.detach();
  });

  it("keeps the strip out of any slot it would cost the neck's legibility", () => {
    expect(stripHeight(120)).toBe(0);
    expect(stripHeight(200)).toBe(0);
    expect(stripHeight(299)).toBe(0);
    expect(stripHeight(400)).toBe(34);
  });
});

describe("the frame-time guard and the Realistic neck setting (a player who opted in)", () => {
  beforeEach(() => resetStagePrefsForTest({ neck3d: "on" }));
  afterEach(() => resetStagePrefsForTest());

  /** A controller wired to the real prefs, the way the provider wires it. */
  function wired(probeTimes: number[]) {
    const fake = fakeEngineModule(probeTimes);
    const slow: number[] = [];
    const c = new StageController({
      loadEngine: async () => fake.mod,
      webgl2: () => true,
      ready: async () => {},
      flat: () => wantsFlat(),
      probe: true,
      onSlow: (v) => {
        slow.push(v.medianMs);
        setForceFlat(true);
      },
    });
    const host = document.createElement("div");
    c.attach(host);
    const unsub = subscribeStagePrefs(() => c.prefsChanged());
    return { c, fake, slow, host, done: () => (unsub(), c.detach()) };
  }

  it("keeps the 3D neck when the probe's frames are GPU-fast", async () => {
    const w = wired([40, 2, 2, 3, 2]);
    w.c.setView({ kind: "whole" }, null);
    await flush();
    expect(w.c.mode).toBe("3d");
    expect(w.fake.engines[0].calls).toContain("probe:5");
    expect(w.c.lastProbe!.slow).toBe(false);
    expect(getStagePrefs().forceFlat).toBe(false);
    w.done();
  });

  it("drops to the SVG neck for good when the frames are too slow, and Settings can try again", async () => {
    const w = wired([2500, 60, 70, 55, 65]);
    w.c.setView({ kind: "whole" }, null);
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.fake.engines[0].disposed).toBe(true);
    expect(w.slow).toEqual([62.5]);
    expect(getStagePrefs().forceFlat).toBe(true);
    // A fresh canvas for whatever comes next: the old one's context is gone.
    expect(w.host.querySelectorAll("canvas").length).toBe(1);

    // "Try the 3D neck again": the probe runs again on a new engine.
    setForceFlat(false);
    await flush();
    expect(w.fake.engines.length).toBe(2);
    expect(w.c.mode).toBe("fallback"); // still too slow, and remembered again
    expect(getStagePrefs().forceFlat).toBe(true);
    w.done();
  });

  it("Off draws the SVG neck without loading three.js, and On brings the 3D neck back", async () => {
    resetStagePrefsForTest({ neck3d: "off" });
    const w = wired([5, 1, 1, 1, 1]);
    w.c.setView({ kind: "zoom", from: 3, to: 7 }, null);
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.fake.engines.length).toBe(0);
    setNeck3d("on");
    await flush();
    expect(w.c.mode).toBe("3d");
    setNeck3d("off");
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.fake.engines[0].disposed).toBe(true);
    w.done();
  });

  it("an Off that arrives while the engine loads wins", async () => {
    const w = wired([5, 1, 1, 1, 1]);
    w.c.setView({ kind: "whole" }, null);
    expect(w.c.mode).toBe("loading");
    setNeck3d("off");
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.fake.engines.every((e) => e.disposed)).toBe(true);
    w.done();
  });

  it("keeps the 3D neck, and neither strikes nor clears a strike, when the engine declines to probe (named Direct3D hardware)", async () => {
    const fake = fakeEngineModule([]);
    const orig = fake.mod.createEngine;
    fake.mod.createEngine = async (opts) => {
      const e = await orig(opts);
      e.probe = (n) => (e as FakeEngine).calls.push(`probe:${n}`) && null;
      return e;
    };
    const slow: number[] = [];
    let fast = 0;
    const c = new StageController({
      loadEngine: async () => fake.mod,
      webgl2: () => true,
      ready: async () => {},
      flat: () => wantsFlat(),
      probe: true,
      onSlow: (v) => slow.push(v.medianMs),
      onFast: () => (fast += 1),
    });
    c.attach(document.createElement("div"));
    c.setView({ kind: "whole" }, null);
    await flush();
    expect(fake.engines[0].calls).toContain("probe:5");
    expect(c.mode).toBe("3d");
    expect(fake.engines[0].disposed).toBe(false);
    expect(c.lastProbe).toBeNull();
    expect(slow).toEqual([]);
    expect(fast).toBe(0);
    expect(c.errors).toEqual([]);
    c.detach();
  });

  it("does not probe when the caller did not ask (the shots harness on SwiftShader)", async () => {
    const fake = fakeEngineModule([2500, 400, 400, 400, 400]);
    const c = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true });
    c.attach(document.createElement("div"));
    c.setView({ kind: "whole" }, null);
    await flush();
    expect(c.mode).toBe("3d");
    expect(fake.engines[0].calls.some((x) => x.startsWith("probe"))).toBe(false);
    c.detach();
  });

  it("warms the programs again after a WebGL context restore (review fw-neckperf F1)", async () => {
    const fake = fakeEngineModule();
    const c = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true });
    c.attach(document.createElement("div"));
    c.setView({ kind: "whole" }, null);
    await flush();
    expect(c.mode).toBe("3d");
    const e = fake.engines[0];
    expect(e.calls.filter((x) => x === "warm")).toHaveLength(1);
    e.opts.onLost();
    e.opts.onRestored();
    expect(e.calls.filter((x) => x === "warm")).toHaveLength(2);
    c.detach();
  });

  it("built ahead of need, draws the warm-up and the probe's frames in separate tasks (review fw-neckperf F3)", async () => {
    const fake = fakeEngineModule([40, 2, 2, 3, 2]);
    let taskEnded = false;
    let probeInLaterTask: boolean | null = null;
    const orig = fake.mod.createEngine;
    fake.mod.createEngine = async (opts) => {
      const e = await orig(opts);
      const probe = e.probe;
      // A timer set in the warm-up's task fires before any task queued after it.
      e.warm = () => (e as FakeEngine).calls.push("warm") && void setTimeout(() => (taskEnded = true), 0);
      e.probe = (n) => ((probeInLaterTask = taskEnded), probe(n));
      return e;
    };
    const c = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true, probe: true, ready: async () => {} });
    c.attach(document.createElement("div"));
    c.prewarm();
    for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    expect(fake.engines[0].calls).toContain("warm");
    expect(fake.engines[0].calls).toContain("probe:5");
    expect(probeInLaterTask).toBe(true);
    expect(c.mode).toBe("3d");
    c.detach();
  });

  it("draws the warm-up frame once as the engine is built, before the probe and before any frame of a screen (fw-neckperf)", async () => {
    for (const probe of [true, false]) {
      const fake = fakeEngineModule([40, 2, 2, 3, 2]);
      const c = new StageController({ loadEngine: async () => fake.mod, webgl2: () => true, probe });
      c.attach(document.createElement("div"));
      c.setView({ kind: "whole" }, null);
      await flush();
      expect(c.mode).toBe("3d");
      const calls = fake.engines[0].calls;
      expect(calls.filter((x) => x === "warm")).toHaveLength(1);
      const at = calls.indexOf("warm");
      expect(calls.indexOf("frame") === -1 || calls.indexOf("frame") > at).toBe(true);
      if (probe) expect(calls.indexOf("probe:5")).toBeGreaterThan(at);
      c.detach();
    }
  });
});

describe("the step-down running out turns a slow GPU flat (review fw-neckperf F2)", () => {
  beforeEach(() => resetStagePrefsForTest({ neck3d: "on" }));
  afterEach(() => {
    resetStagePrefsForTest();
    vi.useRealTimers();
  });

  /** Wired like the provider, on an engine that declines to probe (named Direct3D hardware). */
  function d3d(opts: { probe?: boolean } = {}) {
    const fake = fakeEngineModule([]);
    const orig = fake.mod.createEngine;
    fake.mod.createEngine = async (o) => {
      const e = await orig(o);
      e.probe = () => null;
      const frame = e.frame;
      e.frame = (dt) => {
        if ((e as FakeEngine).disposed) throw new Error("drew on a disposed engine");
        return frame(dt);
      };
      return e;
    };
    const from: string[] = [];
    const remembered: boolean[] = [];
    let fast = 0;
    const c = new StageController({
      loadEngine: async () => fake.mod,
      webgl2: () => true,
      ready: async () => {},
      flat: () => wantsFlat(),
      probe: opts.probe ?? true,
      onSlow: (_v, f) => {
        from.push(f);
        remembered.push(noteSlowProbe().remembered);
      },
      onFast: () => {
        fast += 1;
        noteFastProbe();
      },
    });
    const unsub = subscribeStagePrefs(() => c.prefsChanged());
    return { c, fake, from, remembered, fast: () => fast, done: () => (unsub(), c.detach()) };
  }
  /** Frames drawn back to back, `gapMs` apart, as the scheduler hands them in. */
  const frames = (c: StageController, n: number, gapMs: number) => {
    const f = (c as unknown as { frame(dt: number, gap: number | null): boolean }).frame.bind(c);
    for (let i = 0; i < n; i++) f(gapMs / 1000, gapMs);
  };
  const WINDOW = 45;
  /** Three resolution steps and a refused one: the step-down has nothing left. */
  const STEPS = 4;
  /** Then three windows in a row under 25 fps. */
  const VERDICT = 3;

  it("three slow windows once the step-down has nothing left are a strike: flat for the session, the player's On kept", async () => {
    const w = d3d();
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    expect(w.c.mode).toBe("3d");
    frames(w.c, WINDOW * (STEPS + VERDICT - 1), 50);
    expect(w.c.mode).toBe("3d");
    frames(w.c, WINDOW, 50);
    expect(w.c.mode).toBe("fallback");
    expect(w.fake.engines[0].disposed).toBe(true);
    expect(w.from).toEqual(["frames"]);
    expect(w.remembered).toEqual([false]);
    expect(w.c.lastSpent).toMatchObject({ slow: true, medianMs: 50 });
    expect(w.c.getSnapshot().notice).toBe("slow");
    expect(getStagePrefs()).toEqual({ neck3d: "on", forceFlat: true });
    expect(w.c.errors).toEqual([]); // the engine given up was not drawn on again
    frames(w.c, WINDOW * 5, 50);
    expect(w.from).toEqual(["frames"]);
    w.done();
  });

  it("keeps the 3D neck at a steady 30 fps, when frames are fine at the lowest step, and during a Take", async () => {
    const w = d3d();
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    frames(w.c, WINDOW * 20, 33.4); // a capped webview: steps down, never flat
    frames(w.c, WINDOW * 10, 18);
    expect(w.c.mode).toBe("3d");
    w.c.setTakeRunning(true);
    frames(w.c, WINDOW * 10, 50);
    expect(w.c.mode).toBe("3d");
    expect(w.from).toEqual([]);
    w.done();
  });

  it("a window resize drops the partial window: frames while the window is dragged are not judged", async () => {
    const w = d3d();
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    frames(w.c, WINDOW * (STEPS + VERDICT - 1), 50);
    for (let k = 0; k < 10; k++) {
      frames(w.c, WINDOW - 1, 50);
      window.dispatchEvent(new Event("resize"));
    }
    expect(w.c.mode).toBe("3d");
    w.done();
  });

  it("does nothing where the frame-time guard is off (the shots harness on SwiftShader)", async () => {
    const w = d3d({ probe: false });
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    frames(w.c, WINDOW * 20, 50);
    expect(w.c.mode).toBe("3d");
    expect(w.from).toEqual([]);
    w.done();
  });

  it("where no probe ran, a calm 3D neck at full quality clears an earlier launch's strike", async () => {
    const w = d3d();
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    noteSlowProbe(); // the strike of an earlier launch (it flattens; back to 3D as on a new launch)
    setForceFlat(false);
    await flush();
    expect(w.c.mode).toBe("3d");
    frames(w.c, WINDOW * 3, 16.7);
    expect(w.fast()).toBe(1);
    // So this launch's strike is the first again, not a remembered second.
    frames(w.c, WINDOW * (STEPS + VERDICT), 50);
    expect(w.remembered).toEqual([false]);
    w.done();
  });

  it("a second strike is remembered; Try 3D again starts a fresh step-down", async () => {
    const w = d3d();
    w.c.attach(document.createElement("div"));
    w.c.setView({ kind: "whole" }, null);
    await flush();
    noteSlowProbe(); // the strike of an earlier launch (it flattens; back to 3D as on a new launch)
    setForceFlat(false);
    await flush();
    expect(w.c.mode).toBe("3d");
    frames(w.c, WINDOW * (STEPS + VERDICT), 50);
    expect(w.c.mode).toBe("fallback");
    expect(w.remembered).toEqual([true]);
    // Settings > Try 3D again: a new engine, the notice gone, all the steps again before any verdict.
    setForceFlat(false);
    await flush();
    expect(w.c.mode).toBe("3d");
    expect(w.c.getSnapshot().notice).toBeNull();
    frames(w.c, WINDOW * (STEPS + VERDICT - 1), 50);
    expect(w.c.mode).toBe("3d");
    frames(w.c, WINDOW, 50);
    expect(w.c.mode).toBe("fallback");
    w.done();
  });

  it("says why in one line, in a live region, which can be closed and goes on its own even while the player plays", async () => {
    const w = d3d();
    render(<NeckStageHost controllerFactory={() => w.c}>{null}</NeckStageHost>);
    act(() => w.c.setView({ kind: "whole" }, null));
    await flush();
    const region = screen.getByTestId("neck-notice-region");
    expect(region.getAttribute("role")).toBe("status");
    expect(region.textContent).toBe("");
    act(() => frames(w.c, WINDOW * (STEPS + VERDICT), 50));
    expect(screen.getByTestId("neck-notice-region").querySelector('[data-testid="neck-slow-notice"]')!.textContent).toMatch(/too slowly/);
    act(() => screen.getByRole("button", { name: /close/i }).click());
    expect(screen.queryByTestId("neck-slow-notice")).toBeNull();

    vi.useFakeTimers();
    act(() => setForceFlat(false));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(w.c.mode).toBe("3d");
    act(() => frames(w.c, WINDOW * (STEPS + VERDICT), 50));
    expect(screen.getByTestId("neck-slow-notice")).toBeTruthy();
    // Notes played on the flat neck re-render the host; the line still goes.
    for (let t = 0; t < SLOW_NOTICE_MS; t += 2000) {
      act(() => w.c.pluck(1, 5, "aim"));
      act(() => vi.advanceTimersByTime(2000));
    }
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByTestId("neck-slow-notice")).toBeNull();
  });
});

describe("the flat neck is the default: a player who never asked for 3D pays nothing for it (w3-neck)", () => {
  afterEach(() => resetStagePrefsForTest());

  /** Wired like the provider, with the store's answer held until `answer` is called. */
  function provider() {
    const fake = fakeEngineModule([]);
    let loads = 0;
    let answer!: (neck3d: "on" | "off" | null) => void;
    const answered = new Promise<void>((r) => {
      answer = (neck3d) => {
        // Through the store's own setter, so the subscription below hears it
        // (a reset would clear the listeners and skip prefsChanged).
        known = true;
        if (neck3d) setNeck3d(neck3d);
        r();
      };
    });
    let known = false;
    const c = new StageController({
      loadEngine: async () => {
        loads += 1;
        return fake.mod;
      },
      webgl2: () => true,
      ready: () => answered,
      flat: () => wantsFlat(),
      prefsKnown: () => known,
    });
    c.attach(document.createElement("div"));
    let heard = 0;
    const unsub = subscribeStagePrefs(() => {
      heard += 1;
      c.prefsChanged();
    });
    return { c, fake, loads: () => loads, heard: () => heard, answer, done: () => (unsub(), c.detach()) };
  }

  it("the prewarm on Today loads no engine for a player who never chose", async () => {
    const w = provider();
    void w.c.prewarm();
    await flush();
    expect(w.loads()).toBe(0); // the store has not answered: the chunk is not even fetched
    w.answer(null);
    await flush();
    expect(w.loads()).toBe(0);
    expect(w.fake.engines.length).toBe(0);
    w.c.setView({ kind: "zoom", from: 3, to: 7 }, null);
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.loads()).toBe(0);
    w.done();
  });

  it("a player who opted in gets the 3D neck from the prewarm, as before", async () => {
    const w = provider();
    const warmed = w.c.prewarm();
    await flush();
    expect(w.loads()).toBe(0);
    w.answer("on");
    await act(async () => {
      await warmed;
    });
    expect(w.heard(), "the opt-in reached the stage through its subscription").toBe(1);
    expect(w.loads()).toBe(1);
    expect(w.fake.engines.length).toBe(1);
    expect(w.fake.engines[0].calls).toContain("warm");
    w.c.setView({ kind: "zoom", from: 3, to: 7 }, null);
    await flush();
    expect(w.c.mode).toBe("3d");
    w.done();
  });

  it("a flat player who turns the Realistic neck on in Settings gets it on the open screen, through the subscription", async () => {
    const w = provider();
    w.answer(null);
    await flush();
    w.c.setView({ kind: "zoom", from: 3, to: 7 }, null);
    await flush();
    expect(w.c.mode).toBe("fallback");
    expect(w.loads()).toBe(0);
    act(() => setNeck3d("on"));
    await flush();
    expect(w.heard()).toBe(1);
    expect(w.loads()).toBe(1);
    expect(w.c.mode).toBe("3d");
    w.done();
  });

  it("once the prefs are known, a flat player's stage goes flat at once and a 3D player's loads in parallel, as before", async () => {
    resetStagePrefsForTest({ neck3d: "on" });
    const fake = fakeEngineModule([]);
    let loads = 0;
    const c = new StageController({
      loadEngine: async () => (loads++, fake.mod),
      webgl2: () => true,
      ready: () => new Promise<void>(() => {}), // never answers again: known already
      flat: () => wantsFlat(),
      prefsKnown: () => true,
    });
    c.attach(document.createElement("div"));
    c.setView({ kind: "whole" }, null);
    expect(c.mode).toBe("loading");
    expect(loads).toBe(1);
    c.detach();
    resetStagePrefsForTest();
    const d = new StageController({ loadEngine: async () => (loads++, fake.mod), webgl2: () => true, flat: () => wantsFlat(), prefsKnown: () => true });
    d.attach(document.createElement("div"));
    d.setView({ kind: "whole" }, null);
    expect(d.mode).toBe("fallback");
    expect(loads).toBe(1);
    d.detach();
  });
});
