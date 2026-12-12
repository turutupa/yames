// How often the score is engraved, and the complete list of reasons.
//
// The owner, 2026-09-21: *"when it's playing and i stop it, the whole alpha
// tab flickers as in re-rendering, this is very annoying"*.
//
// Two separate things made that true and each has its own home. The one a
// picture found is in `buildSettings`: alphaTab's lazy loading was emptying
// and re-filling whole systems as the page scrolled back to the top, which
// `tests/layout/songs-long.spec.ts` measures because it is about the DOM of a
// real engraving. The one a picture CANNOT find is this: whether a transport
// press, a seek, a loop, a selection or a library write re-runs the effect
// that builds the api and calls `renderScore`.
//
// So this counts. `AlphaTabApi` is the only thing mocked — the importer, the
// settings and the enums are the shipping ones, because the question is what
// `TabStage` asks alphaTab to do and not what alphaTab does with it.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { importSong } from "../../songs/import";
import { texBytes } from "../../songs/fixtures";
import { TabStage } from "./TabStage";
import type { SongScore } from "../../songs/types";
import { buildSchedule, wholeSong } from "../../songs/schedule";
import type { TimingMark } from "./review/marks";

/**
 * When set, the fake engraves one `<g class="b<beat id>">` per beat and staff
 * into the host, as alphaTab does, and every `getBBox` notes how many groups
 * were already lit when it was asked (021b9858: a zoom re-lights hundreds of
 * beats, and a write between two reads makes the browser lay the page out once
 * per read).
 */
const engraving = { groups: false, litAtRead: [] as number[] };

/** Every `renderScore` this test run has seen, across every api built. */
const engraved: { tracks: number[] }[] = [];
/** Every `AlphaTabApi` built — one per destroy-and-rebuild of the tab. */
let built = 0;
/** The api built last, for its settings: the scale it is drawn at. */
let lastApi: { settings: { display: { scale: number } } } | null = null;

vi.mock("@coderline/alphatab", async (importOriginal) => {
  const real = await importOriginal<typeof import("@coderline/alphatab")>();
  class FakeApi {
    error = { on: () => undefined };
    postRenderFinished = { on: (fn: () => void) => void (this._finished = fn) };
    renderer = { boundsLookup: null };
    tickPosition = 0;
    _finished: (() => void) | null = null;
    _host: HTMLElement;
    _score: Parameters<FakeApi["renderScore"]>[0] | null = null;
    _tracks: number[] = [];
    settings: { display: { scale: number } };
    constructor(host: HTMLElement, settings: { display: { scale: number } }) {
      built += 1;
      this._host = host;
      this.settings = settings;
      lastApi = this;
    }
    updateSettings() {
      /* the settings object is read on the next render */
    }
    /** An in-place re-draw: the same api and score, a new engraving. */
    render() {
      if (this._score) this.renderScore(this._score, this._tracks);
    }
    renderScore(score: { tracks: { staves: { bars: { voices: { beats: { id: number }[] }[] }[] }[] }[] }, tracks: number[]) {
      this._score = score;
      this._tracks = tracks;
      engraved.push({ tracks });
      if (engraving.groups) {
        const ns = "http://www.w3.org/2000/svg";
        this._host.querySelector("svg.fake-engraving")?.remove();
        const svg = document.createElementNS(ns, "svg");
        svg.setAttribute("class", "fake-engraving");
        for (const bar of score.tracks[tracks[0]].staves[0].bars)
          for (const voice of bar.voices)
            for (const beat of voice.beats)
              for (const y of [10, 40]) {
                const group = document.createElementNS(ns, "g");
                group.setAttribute("class", `b${String(beat.id)}`);
                Object.defineProperty(group, "getBBox", {
                  value: () => {
                    engraving.litAtRead.push(this._host.querySelectorAll("[data-song-light]").length);
                    return { x: beat.id * 10, y, width: 8, height: 6 };
                  },
                });
                svg.append(group);
              }
        this._host.append(svg);
      }
      this._finished?.();
    }
    destroy() {
      /* nothing to take down: nothing was drawn */
    }
  }
  return { ...real, AlphaTabApi: FakeApi };
});

const TEX = `\\title "Four bars"
\\artist "Nobody"
\\tempo 120
.
\\track "Lead"
\\tuning e5 b4 g4 d4 a3 e3
\\section Verse
\\ts 4 4 3.3.8 5.3.8 3.3.8 5.3.8 3.3.8 5.3.8 3.3.8 5.3.8 |
3.3.8 5.3.8 3.3.8 5.3.8 3.3.8 5.3.8 3.3.8 5.3.8 |
7.3.8 8.3.8 7.3.8 8.3.8 7.3.8 8.3.8 7.3.8 8.3.8 |
7.3.8 8.3.8 7.3.8 8.3.8 7.3.8 8.3.8 7.3.8 8.3.8 |`;

const BYTES = texBytes(TEX);
let SCORE: SongScore;

function stage(over: Record<string, unknown> = {}) {
  return (
    <TabStage
      score={SCORE}
      // A FRESH array every time, on purpose: that is what the library hands
      // this component after any write to the song's record, and it must not
      // be a reason to re-engrave anything.
      source={Uint8Array.from(BYTES)}
      tick={0}
      themeId="ember"
      {...over}
    />
  );
}

beforeEach(() => {
  engraving.groups = false;
  engraving.litAtRead.length = 0;
  engraved.length = 0;
  built = 0;
  lastApi = null;
  SCORE = importSong(BYTES, "four.alphatex", 0).score;
});

afterEach(() => {
  cleanup();
});

describe("the score is engraved once, and then left alone", () => {
  it("draws it once when the song opens", () => {
    render(stage());
    expect(built).toBe(1);
    expect(engraved).toHaveLength(1);
    expect(engraved[0].tracks).toEqual([0]);
  });

  it("draws nothing again across play, stop, play, a seek and a loop", () => {
    const { rerender } = render(stage());
    expect(engraved).toHaveLength(1);

    // Play: the transport starts and the cursor begins to travel.
    act(() => rerender(stage({ playing: true, tick: 0, pass: 0 })));
    // Three beats of it.
    for (const tick of [960, 1920, 2880]) {
      act(() => rerender(stage({ playing: true, tick, pass: 0 })));
    }
    // Stop — the moment the owner reported on.
    act(() => rerender(stage({ playing: false, tick: 0 })));
    // Play again.
    act(() => rerender(stage({ playing: true, tick: 960, pass: 0 })));
    // A seek: the click on the tab that moves the playhead.
    act(() => rerender(stage({ playing: true, tick: 7680, pass: 0, playhead: 2 })));
    // Round again: a new time through the portion.
    act(() =>
      rerender(stage({ playing: true, tick: 0, pass: 1, selection: { startBar: 0, endBar: 1 } })),
    );
    // And stopped once more, with the verdict up behind it.
    act(() => rerender(stage({ playing: false, tick: 0, selection: { startBar: 0, endBar: 1 } })));

    expect(engraved, "the score was engraved again by the transport").toHaveLength(1);
    expect(built, "the tab was rebuilt by the transport").toBe(1);
  });

  it("draws nothing again when the library hands back the same song", () => {
    const { rerender } = render(stage());
    // A write to the song's record — a progress note, a last-opened stamp, a
    // portion saved — re-creates the record, the decoded bytes and the score
    // object. None of that is a different piece of music.
    const sameAgain: SongScore = { ...SCORE, source: { ...SCORE.source } };
    act(() => rerender(stage({ score: sameAgain })));
    act(() => rerender(stage({ score: { ...sameAgain } })));
    expect(engraved).toHaveLength(1);
    expect(built).toBe(1);
  });

  it("draws nothing again when the portion, the speed or the lights change", () => {
    const { rerender } = render(stage());
    act(() => rerender(stage({ selection: { startBar: 1, endBar: 2 } })));
    act(() => rerender(stage({ tempoPercent: 70 })));
    act(() => rerender(stage({ lights: new Map([[0, "onTime" as const]]) })));
    act(() => rerender(stage({ playhead: 3 })));
    expect(engraved).toHaveLength(1);
  });

  it("draws it again when the theme changes", () => {
    const { rerender } = render(stage());
    act(() => rerender(stage({ themeId: "manuscript" })));
    expect(engraved).toHaveLength(2);
    expect(built).toBe(2);
  });

  it("builds it again when the notation changes, and re-draws a step in place", () => {
    const { rerender } = render(stage({ view: { notation: false, step: 0 } }));
    act(() => rerender(stage({ view: { notation: true, step: 0 } })));
    expect(engraved).toHaveLength(2);
    expect(built).toBe(2);
    // A step is the same api drawn again at the new scale (w3-sizes I.1).
    act(() => rerender(stage({ view: { notation: true, step: 2 } })));
    expect(engraved).toHaveLength(3);
    expect(built, "a step rebuilt the tab").toBe(2);
    expect(lastApi?.settings.display.scale).toBe(1.2);
  });

  it("draws it again when a different part of the file is chosen", () => {
    const { rerender } = render(stage());
    // Another track is another score, with an id of its own.
    const other: SongScore = {
      ...SCORE,
      id: `${SCORE.id}-bass`,
      source: { ...SCORE.source, trackIndex: 0, trackName: "Bass" },
    };
    act(() => rerender(stage({ score: other })));
    expect(engraved).toHaveLength(2);
  });
});

describe("the note lights (021b9858)", () => {
  it("measures every lit beat before writing any, when a zoom brings a whole pass back", () => {
    engraving.groups = true;
    const schedule = buildSchedule(SCORE, wholeSong(SCORE), { loops: false });
    const lights = new Map<number, TimingMark>(schedule.onsets.map((o) => [o.id, "onTime"]));
    const { container, rerender } = render(stage({ schedule, lights, view: { notation: true, step: 0 } }));
    expect(engraving.litAtRead.length).toBeGreaterThanOrEqual(2 * schedule.onsets.length);
    expect(engraving.litAtRead.every((n) => n === 0), "a group was lit between two reads").toBe(true);
    expect(container.querySelectorAll("[data-song-light]")).toHaveLength(2 * schedule.onsets.length);
    expect(container.querySelectorAll("text.songs-note-light-glyph")).toHaveLength(schedule.onsets.length);

    // The zoom: a new engraving, every mark painted again, still one batch.
    engraving.litAtRead.length = 0;
    act(() => rerender(stage({ schedule, lights, view: { notation: true, step: 2 } })));
    expect(engraving.litAtRead.length).toBeGreaterThanOrEqual(2 * schedule.onsets.length);
    expect(engraving.litAtRead.every((n) => n === 0), "a group was lit between two reads").toBe(true);
    expect(container.querySelectorAll("text.songs-note-light-glyph")).toHaveLength(schedule.onsets.length);

    // The stop: every mark comes off.
    act(() => rerender(stage({ schedule, lights: new Map(), view: { notation: true, step: 2 } })));
    expect(container.querySelector("[data-song-light], text.songs-note-light-glyph")).toBeNull();
  });
});

/*
 * ── Fit (w3-sizes I.1) ─────────────────────────────────────────────────
 *
 * happy-dom lays nothing out, so the frame's size is given here and its
 * ResizeObserver is one the test fires by hand.
 */
describe("the tab is fitted to the stage", () => {
  const frame = { width: 0, height: 0 };
  const observers: { fire: () => void }[] = [];
  let widthSpy: PropertyDescriptor | undefined;
  let heightSpy: PropertyDescriptor | undefined;

  beforeEach(() => {
    observers.length = 0;
    frame.width = 2258;
    frame.height = 1186;
    widthSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    heightSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("songs-tab-viewport") ? frame.width : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList.contains("songs-tab-viewport") ? frame.height : 0;
      },
    });
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(private readonly cb: () => void) {
          observers.push({ fire: () => this.cb() });
        }
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (widthSpy) Object.defineProperty(HTMLElement.prototype, "clientWidth", widthSpy);
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    if (heightSpy) Object.defineProperty(HTMLElement.prototype, "clientHeight", heightSpy);
    else delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
  });

  const resize = (width: number) => {
    frame.width = width;
    act(() => observers.forEach((o) => o.fire()));
  };

  it("engraves once, at the fit, when a song opens on a 32-inch stage", () => {
    render(stage());
    expect(built).toBe(1);
    expect(engraved).toHaveLength(1);
    expect(lastApi?.settings.display.scale).toBe(1.95);
  });

  it("re-draws in place when the fit moves, and not within a step", () => {
    render(stage());
    resize(1520); // 1500 / 1136 = 1.32 -> 1.30
    expect(built, "a resize rebuilt the tab").toBe(1);
    expect(engraved).toHaveLength(2);
    expect(lastApi?.settings.display.scale).toBe(1.3);
    resize(1530); // still 1.30
    expect(engraved).toHaveLength(2);
  });

  it("draws the player's steps from the fit", () => {
    const { rerender } = render(stage({ view: { notation: false, step: 3 } }));
    expect(lastApi?.settings.display.scale).toBe(2.535);
    act(() => rerender(stage({ view: { notation: false, step: -1 } })));
    expect(built).toBe(1);
    expect(lastApi?.settings.display.scale).toBe(1.755);
  });
});
