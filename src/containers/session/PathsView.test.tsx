/**
 * The Path page's Subscribe / Unsubscribe (capped, with the reason said) and
 * the Step page's Test out. The decisions are in the hook and `rotation.ts`;
 * this is that the screen offers them and says what came back.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PathsView } from "./PathsView";
import type { SessionRun } from "./hooks/useSessionRun";
import { ALT, NOW, ceiling } from "../../session/testKit";
import type { PlayerProgress } from "../../session/progress";
import { isExercisePassed, isGradable } from "../../session/progress";

afterEach(cleanup);

function fake(progress: PlayerProgress, subscribe: () => "cap" | null = () => null) {
  const actions = {
    subscribe: vi.fn(subscribe),
    unsubscribe: vi.fn(),
    testOut: vi.fn(),
    playExercise: vi.fn(),
    findEdge: vi.fn(),
    chooseStep: vi.fn(),
    chooseLevel: vi.fn(),
  };
  const session = { paths: [ALT], progress, actions } as unknown as SessionRun;
  return { session, actions };
}

const started: PlayerProgress = {
  states: [{ pathId: ALT.id, startedAt: NOW, updatedAt: NOW }],
  takes: [],
  ceilings: [],
};

function openPath() {
  fireEvent.click(screen.getByTestId(`path-card-${ALT.id}`));
}

describe("subscribing on a Path's page", () => {
  it("a Path not started offers Subscribe, and says the cap when it is refused", () => {
    const { session, actions } = fake({ states: [], takes: [], ceilings: [] }, () => "cap");
    render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId("path-subscribe"));
    expect(actions.subscribe).toHaveBeenCalledWith(ALT);
    expect(screen.getByTestId("path-subscribe-cap")).toHaveTextContent("up to 4 Paths");
  });

  // w3-polish2 #179 item 1: one word, "my Paths". The state is a fact with a
  // quiet Remove beside it; the old SUBSCRIBED chip on the page is gone.
  it("a Path in my Paths says so, with Remove from my Paths, and no chip on the page", () => {
    const { session, actions } = fake(started);
    render(<PathsView session={session} />);
    openPath();
    expect(screen.getByTestId("path-mine-state")).toHaveTextContent(/^In my Paths$/);
    const remove = screen.getByTestId("path-unsubscribe");
    expect(remove.tagName).toBe("BUTTON");
    expect(remove).toHaveTextContent(/^Remove from my Paths$/);
    expect(screen.getByTestId("path-detail").querySelector('.session-tag[data-badge="subscribed"]')).toBeNull();
    expect(screen.getByTestId("path-subscription")).not.toHaveTextContent(/subscribe/i);
    fireEvent.click(remove);
    expect(actions.unsubscribe).toHaveBeenCalledWith(ALT);
  });

  it("a Path not in my Paths offers Add to my Paths", () => {
    const { session } = fake({ states: [], takes: [], ceilings: [] });
    render(<PathsView session={session} />);
    openPath();
    expect(screen.getByTestId("path-subscribe")).toHaveTextContent(/^Add to my Paths$/);
    expect(screen.queryByTestId("path-mine-state")).toBeNull();
  });

  it("an unsubscribed Path says its history is kept", () => {
    const { session } = fake({ ...started, unsubscribed: [ALT.id] });
    render(<PathsView session={session} />);
    openPath();
    expect(screen.getByTestId("path-subscribe")).toBeInTheDocument();
    expect(screen.getByTestId("path-subscription")).toHaveTextContent("history is kept");
  });
});

describe("Test out on a Step's page", () => {
  it("runs the Step's Exercises at their pass tempos", () => {
    const { session, actions } = fake(started);
    render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId(`step-row-${ALT.steps[1].id}`));
    fireEvent.click(screen.getByTestId("step-test-out"));
    expect(actions.testOut).toHaveBeenCalledWith(ALT, ALT.steps[1]);
  });
});

describe("badges on the Paths list (QA 2026-11-17 #13)", () => {
  it("never shows the pack's Draft status; a subscribed Path says In my Paths", () => {
    const { session } = fake(started);
    render(<PathsView session={session} />);
    const card = screen.getByTestId(`path-card-${ALT.id}`);
    expect(ALT.review.status).toBe("draft");
    expect(card).not.toHaveTextContent(/draft/i);
    expect(card.querySelector('[data-badge="subscribed"]')).toHaveTextContent(/^In my Paths$/);
  });

  it("an unsubscribed runnable Path has no badge", () => {
    const { session } = fake({ states: [], takes: [], ceilings: [] });
    render(<PathsView session={session} />);
    expect(screen.getByTestId(`path-card-${ALT.id}`).querySelector("[data-badge]")).toBeNull();
  });
});

describe("Exercise cards show their tempo (QA 2026-11-17 #14)", () => {
  it("start→pass BPM on each card", () => {
    const { session } = fake(started);
    render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId(`step-row-${ALT.steps[0].id}`));
    const ex = ALT.steps[0].exercises.find((e) => e.tempo.passAtBpm !== null && e.tempo.passAtBpm !== e.tempo.rungs[0].bpm)!;
    expect(screen.getByTestId(`tempo-${ex.id}`)).toHaveTextContent(`${ex.tempo.rungs[0].bpm}→${ex.tempo.passAtBpm} BPM`);
  });
});

describe("a Path whose pack names its subdivisions", () => {
  it("reads e.g. '16ths · 60→110 BPM'", () => {
    const pack = import.meta.glob("../../paths/packs/shred.json", { eager: true });
    const SHRED = (Object.values(pack)[0] as { default: unknown }).default as typeof ALT;
    const session = { paths: [SHRED], progress: { states: [], takes: [], ceilings: [] }, actions: {} } as unknown as SessionRun;
    render(<PathsView session={session} />);
    fireEvent.click(screen.getByTestId(`path-card-${SHRED.id}`));
    fireEvent.click(screen.getByTestId(`step-row-${SHRED.steps[0].id}`));
    const ex = SHRED.steps[0].exercises[0];
    expect(screen.getByTestId(`tempo-${ex.id}`)).toHaveTextContent(
      `16ths · ${ex.tempo.rungs[0].bpm}→${ex.tempo.passAtBpm} BPM`,
    );
  });
});

describe("the Paths list and the Level (acceptance P2-9, P2-10)", () => {
  // w3-polish2 #179 item 3: Continue plays the Step's next Exercise (the
  // Step page's own rule) and names it; the card itself still opens the Path.
  it("a card says what the Path is for, and Continue on a followed Path plays its next Exercise, named", () => {
    const { session, actions } = fake(started);
    render(<PathsView session={session} />);
    expect(screen.getByTestId(`path-card-${ALT.id}`)).toHaveTextContent(ALT.goal);
    const step = ALT.steps[0];
    const next = step.exercises.find((e) => isGradable(e))!;
    expect(screen.getByTestId(`path-continue-what-${ALT.id}`)).toHaveTextContent(next.title);
    fireEvent.click(screen.getByTestId(`path-continue-${ALT.id}`));
    expect(actions.playExercise).toHaveBeenCalledWith(ALT, step, next);
    expect(screen.queryByTestId("step-detail")).toBeNull();
    expect(screen.queryByTestId("path-detail")).toBeNull();
  });

  it("the card's title still opens the Path page, without playing", () => {
    const { session, actions } = fake(started);
    render(<PathsView session={session} />);
    fireEvent.click(screen.getByTestId(`path-open-${ALT.id}`));
    expect(screen.getByTestId("path-detail")).toBeInTheDocument();
    expect(actions.playExercise).not.toHaveBeenCalled();
  });

  it("no Continue on a Path not started", () => {
    const { session } = fake({ states: [], takes: [], ceilings: [] });
    render(<PathsView session={session} />);
    expect(screen.queryByTestId(`path-continue-${ALT.id}`)).toBeNull();
  });

  it("picking a Level on a Path you don't follow says it subscribed you", () => {
    const none: PlayerProgress = { states: [], takes: [], ceilings: [] };
    const { session, actions } = fake(none);
    const { rerender } = render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId("level-intermediate"));
    expect(actions.chooseLevel).toHaveBeenCalledWith(ALT, "intermediate");
    // The hook writes the row; the page re-renders with it.
    const after = { ...session, progress: { ...none, states: [{ pathId: ALT.id, level: "intermediate", startedAt: NOW, updatedAt: NOW }] } };
    rerender(<PathsView session={after as SessionRun} />);
    expect(screen.getByTestId("level-start")).toHaveTextContent(/^In my Paths · starting at Step \d+$/);
  });

  it("picking a Level at the cap is refused, and says why", () => {
    const four: PlayerProgress = {
      states: ["a", "b", "c", "d"].map((pathId) => ({ pathId, startedAt: NOW, updatedAt: NOW })),
      takes: [],
      ceilings: [],
    };
    const { session, actions } = fake(four);
    render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId("level-intermediate"));
    expect(actions.chooseLevel).not.toHaveBeenCalled();
    expect(screen.getByTestId("level-subscribe-cap")).toBeInTheDocument();
  });
});

describe("the Path page's big button plays (w3-polish2 #179 item 3)", () => {
  it("Continue · Step N plays the first unpassed gradable Exercise and names it", () => {
    const step = ALT.steps[0];
    const gradable = step.exercises.filter((e) => isGradable(e));
    expect(gradable.length).toBeGreaterThan(1);
    // The first one passed: the button moves on to the second, as the Step page does.
    const passedFirst: PlayerProgress = { ...started, ceilings: [ceiling(gradable[0].id, gradable[0].tempo.passAtBpm!)] };
    expect(isExercisePassed(passedFirst, ALT.id, gradable[0])).toBe(true);
    const { session, actions } = fake(passedFirst);
    render(<PathsView session={session} />);
    openPath();
    const go = screen.getByTestId("path-open-current");
    expect(go).toHaveTextContent(/^Continue · Step 1/);
    fireEvent.click(go);
    expect(actions.playExercise).toHaveBeenCalledTimes(1);
    const [p, s, e] = actions.playExercise.mock.calls[0];
    expect(p).toBe(ALT);
    expect(s).toBe(step);
    expect(e).toBe(nextOf(passedFirst, step));
    expect(e).toBe(gradable[1]);
    expect(screen.getByTestId("path-open-current-what")).toHaveTextContent(e.title);
    expect(screen.queryByTestId("step-detail")).toBeNull();
  });

  it("Start on a Path not started plays its first Exercise", () => {
    const { session, actions } = fake({ states: [], takes: [], ceilings: [] });
    render(<PathsView session={session} />);
    openPath();
    expect(screen.getByTestId("path-open-current")).toHaveTextContent(/^Start · Step 1/);
    fireEvent.click(screen.getByTestId("path-open-current"));
    expect(actions.playExercise).toHaveBeenCalledWith(ALT, ALT.steps[0], ALT.steps[0].exercises.find((e) => isGradable(e)));
  });

  it("the Step's title is the way to its page", () => {
    const { session, actions } = fake(started);
    render(<PathsView session={session} />);
    openPath();
    fireEvent.click(screen.getByTestId("path-where-step"));
    expect(screen.getByTestId("step-detail")).toBeInTheDocument();
    expect(actions.playExercise).not.toHaveBeenCalled();
  });

  it("nothing gradable on the Step: it says Open Step N, has no second line, and opens the Step page", () => {
    const ungraded = {
      ...ALT,
      steps: ALT.steps.map((s, i) => (i === 0 ? { ...s, exercises: s.exercises.map((e) => ({ ...e, tempo: { ...e.tempo, passAtBpm: null } })) } : s)),
    } as typeof ALT;
    expect(ungraded.steps[0].exercises.some((e) => isGradable(e))).toBe(false);
    const { actions } = fake(started);
    const session = { paths: [ungraded], progress: started, actions } as unknown as SessionRun;
    render(<PathsView session={session} />);
    openPath();
    const go = screen.getByTestId("path-open-current");
    expect(go).toHaveTextContent(/^Open Step 1$/);
    expect(screen.queryByTestId("path-open-current-what")).toBeNull();
    fireEvent.click(go);
    expect(actions.playExercise).not.toHaveBeenCalled();
    expect(screen.getByTestId("step-detail")).toBeInTheDocument();
  });

  it("the list card's fallback too: Open Step N, no second line, opens the Step page (final panel, tech #5)", () => {
    const ungraded = {
      ...ALT,
      steps: ALT.steps.map((s, i) => (i === 0 ? { ...s, exercises: s.exercises.map((e) => ({ ...e, tempo: { ...e.tempo, passAtBpm: null } })) } : s)),
    } as typeof ALT;
    const { actions } = fake(started);
    const session = { paths: [ungraded], progress: started, actions } as unknown as SessionRun;
    render(<PathsView session={session} />);
    const go = screen.getByTestId(`path-continue-${ALT.id}`);
    expect(go).toHaveTextContent(/^Open Step 1$/);
    expect(screen.queryByTestId(`path-continue-what-${ALT.id}`)).toBeNull();
    fireEvent.click(go);
    expect(actions.playExercise).not.toHaveBeenCalled();
    expect(screen.getByTestId("step-detail")).toBeInTheDocument();
  });
});

function nextOf(progress: PlayerProgress, step: (typeof ALT)["steps"][number]) {
  return step.exercises.find((e) => isGradable(e) && !isExercisePassed(progress, ALT.id, e)) ?? step.exercises[0];
}
