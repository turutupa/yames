/**
 * The "Now looking at" divider when a chip opens Ask on another screen than
 * the one Ask was last open on (review pol2 M1): the host and the real panel,
 * mounted as MainWindow mounts them (the panel only while open, in the same
 * commit the store opens it). The store-only test in askStore.test.ts calls
 * `noteAskScreen` directly and cannot see the panel's first, stale call.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import type { SessionRun } from "../session/hooks/useSessionRun";
import type { MainView } from "../main-window/MainHeader";

vi.mock("../../ipc", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ipc")>()),
  storeLoad: vi.fn(async () => undefined),
  storeSave: vi.fn(async () => {}),
}));

import { useAskHost } from "./useAskHost";
import { AskPanel } from "./AskPanel";
import { __resetAskStoreForTests, appendAskTurn, askCoach, askTurnId, closeAsk, getAskState, openAsk } from "./askStore";

const session = {
  grading: "on",
  directInput: false,
  inputStart: { failure: null },
  progress: { states: [], takes: [], ceilings: [] },
  plan: null,
  run: { phase: "idle", outcomes: [], stepIndex: 0, paused: false, ended: false },
  paths: [],
  exercise: null,
  take: null,
  actions: { togglePause: () => {} },
} as unknown as SessionRun;

function Host({ view }: { view: MainView }) {
  const { panel, lookingAt } = useAskHost({ view, session, listening: false, isPlaying: false, jam: null, song: null });
  return panel.open ? <AskPanel lookingAt={lookingAt} onClose={() => closeAsk()} /> : null;
}

beforeEach(() => __resetAskStoreForTests());
afterEach(() => __resetAskStoreForTests());

const texts = () => getAskState().turns.map((t) => ("text" in t ? t.text : t.kind));

describe("Ask reopened by a chip on another screen (review pol2 M1)", () => {
  it("the divider goes before the chip's question and answer, not after them", () => {
    const { rerender } = render(<Host view="today" />);
    act(() => openAsk());
    act(() => appendAskTurn({ id: askTurnId(), kind: "user", text: "hello" }));
    act(() => closeAsk());
    rerender(<Host view="beat" />);
    // A mini-report chip with a canned answer: the open and both turns in one go.
    act(() => {
      askCoach();
      appendAskTurn({ id: askTurnId(), kind: "user", text: "What is a groove?" });
      appendAskTurn({ id: askTurnId(), kind: "app", text: "Where the notes sit." });
    });
    const turns = texts();
    expect(turns).toHaveLength(4);
    expect(turns[0]).toBe("hello");
    expect(getAskState().turns[1]).toMatchObject({ kind: "divider" });
    expect(turns.slice(2)).toEqual(["What is a groove?", "Where the notes sit."]);
  });

  it("closed, the host looks at nothing", () => {
    let seen: unknown = undefined;
    function Probe({ view }: { view: MainView }) {
      seen = useAskHost({ view, session, listening: false, isPlaying: false, jam: null, song: null }).lookingAt;
      return null;
    }
    render(<Probe view="today" />);
    act(() => openAsk());
    expect(seen).toMatchObject({ key: expect.stringContaining("today") });
    act(() => closeAsk());
    expect(seen).toBeNull();
  });
});
