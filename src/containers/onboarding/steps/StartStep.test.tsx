/**
 * "Where do you start?" — the first Path and its Level.
 *
 * Rendered inside the real wizard shell, with the real packs, so the tests
 * exercise the contract: what is preselected, the commit the shell runs on
 * Next (and never on Skip), and that a re-run that changes nothing writes
 * nothing. `startPath` is a spy standing in for `useSessionRun`'s.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { useReducer } from "react";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import type { PathDoc } from "../../../paths/format";
import { FIRST_PATH_ID, isRunnable, loadAllPacks } from "../../../session/packs";
import { START_HERE_PATH_ID, pathTracks } from "../../../session/tracks";
import { playerPaths } from "../../session/hooks/useSessionRun";
import { NO_PROGRESS, type PlayerProgress } from "../../../session/progress";
import { OnboardingWizard } from "../OnboardingWizard";
import { onboardingReducer, type OnboardingEvent, type OnboardingState } from "../onboardingMachine";
import { ONBOARDING_STEPS, stepGates } from ".";
import type { WizardLearningEnv } from "../WizardContext";
import { defaultStart, stagedStart, startablePaths } from "./StartStep";
import { recommendStart } from "./startRecommendation";

let PATHS: PathDoc[] = [];
beforeAll(async () => {
  PATHS = await loadAllPacks("en");
});

const AT_START: OnboardingState = {
  status: "step",
  stepId: "start",
  context: { skipped: [], visited: ["welcome", "instrument", "start"] },
};

/**
 * The real machine behind the shell, so Next, Back and "Choose a Path
 * yourself" move between the three screens "Where do you start?" is now
 * (2026-11-28). `events` records every event the shell sent.
 */
function Flow({
  progress,
  paths,
  startPath,
  events,
}: {
  progress: PlayerProgress;
  paths: PathDoc[];
  startPath: WizardLearningEnv["startPath"];
  events: OnboardingEvent[];
}) {
  const gates = stepGates(ONBOARDING_STEPS);
  const [state, dispatch] = useReducer(
    (st: OnboardingState, e: OnboardingEvent) => onboardingReducer(st, e, gates),
    AT_START,
  );
  return (
    <OnboardingWizard
      state={state}
      dispatch={(e) => {
        events.push(e);
        dispatch(e);
      }}
      appVersion="1.0.0"
      instrument="electric-guitar"
      instrumentChosen
      onInstrumentChange={vi.fn()}
      soundType="click"
      themeId="obsidian"
      coachTier="off"
      alwaysOnTop={false}
      onAlwaysOnTopChange={vi.fn()}
      startSoftClick={vi.fn()}
      stopSoftClick={vi.fn()}
      softClickPlaying={false}
      onFinish={vi.fn()}
      learning={{ paths, progress, plan: null, startPath }}
    />
  );
}

function mount(progress: PlayerProgress = NO_PROGRESS, paths: PathDoc[] = PATHS) {
  const events: OnboardingEvent[] = [];
  const startPath = vi.fn<WizardLearningEnv["startPath"]>(() => null);
  const view = render(<Flow progress={progress} paths={paths} startPath={startPath} events={events} />);
  const rerenderWith = (p: PlayerProgress) =>
    view.rerender(<Flow progress={p} paths={paths} startPath={startPath} events={events} />);
  return { events, startPath, rerenderWith };
}

const next = () => screen.getByRole("button", { name: "Next" });
const back = () => screen.getByRole("button", { name: "Back" });
const goal = (id: string) => document.querySelector<HTMLButtonElement>(`[data-goal="${id}"]`)!;
const pathCard = (id: string) => document.querySelector<HTMLButtonElement>(`[data-path="${id}"]`)!;
const levelButton = (id: string) => document.querySelector<HTMLButtonElement>(`[data-level="${id}"]`)!;
const title = () => screen.getByRole("heading", { level: 2 }).textContent;
const press = (el: HTMLElement) => act(() => el.click());
const contexts = (events: OnboardingEvent[]) =>
  events.filter((e): e is Extract<OnboardingEvent, { type: "SET_CONTEXT" }> => e.type === "SET_CONTEXT").map((e) => e.patch);

describe("Where do you start? — what it offers", () => {
  it("offers the Paths in the Paths screen's order: Foundations, How harmony works, Technique, Styles", () => {
    expect(startablePaths(PATHS).map((p) => p.id)).toEqual([
      "rhythm-foundations",
      "first-chords",
      "know-the-neck",
      "scales-and-modes",
      "triads",
      "chords-in-a-key",
      "arpeggios-over-changes",
      "alternate-picking",
      "legato",
      "tapping",
      "sweep-picking",
      "shred",
      "metal-rhythm",
      "funk-lines",
      "blues-pentatonics",
      "classic-rock",
    ]);
    expect(startablePaths(PATHS).map((p) => p.id)).toEqual(
      pathTracks(PATHS.filter((p) => isRunnable(p.id))).flatMap((t) => t.paths.map((p) => p.id)),
    );
  });

  it("starts a player who skips the step on the Path it recommends with no answer", () => {
    expect(FIRST_PATH_ID).toBe(START_HERE_PATH_ID);
    expect(playerPaths(PATHS, NO_PROGRESS).map((p) => p.id)).toEqual([START_HERE_PATH_ID]);
    expect(defaultStart(PATHS, NO_PROGRESS)?.pathId).toBe(START_HERE_PATH_ID);
  });

  it("defaultStart: a re-run starts on the Path the player follows, at their Level", () => {
    const progress: PlayerProgress = {
      ...NO_PROGRESS,
      states: [{ pathId: "blues-pentatonics", level: "intermediate", startedAt: 1, updatedAt: 1 }],
    };
    expect(defaultStart(PATHS, progress)).toEqual({ pathId: "blues-pentatonics", levelId: "intermediate" });
    const both: PlayerProgress = {
      ...progress,
      states: [...progress.states, { pathId: "sweep-picking", startedAt: 2, updatedAt: 2 }],
    };
    expect(defaultStart(PATHS, both, "sweep-picking")).toEqual({ pathId: "sweep-picking", levelId: "beginner" });
    expect(defaultStart(PATHS, progress, "sweep-picking")?.pathId).toBe("blues-pentatonics");
  });

  it("says it is loading until the Paths arrive", () => {
    mount(NO_PROGRESS, []);
    expect(screen.getByRole("status")).toHaveTextContent("Loading the Paths");
  });
});

describe("Step A — what you want most: one question", () => {
  it("asks it with four answers, none chosen, each naming what it starts, and names the default", () => {
    mount();
    expect(title()).toBe("Where do you start?");
    expect(screen.getByTestId("onboarding-start-lead")).toHaveTextContent(
      "Pick one, or press Next to start with Rhythm Foundations.",
    );
    const answers = [...document.querySelectorAll("[data-goal]")];
    expect(answers.map((a) => a.querySelector(".onboarding-start-goal-name")?.textContent)).toEqual([
      "I'm new: the basics, in time",
      "Understand chords and keys",
      "Cleaner, faster picking",
      "Speed: my technique is solid",
    ]);
    expect(answers.map((a) => a.querySelector(".onboarding-start-goal-paths")?.textContent)).toEqual([
      "Rhythm Foundations and First Chords and Strumming",
      "Know the Neck",
      "Alternate Picking",
      "Shred",
    ]);
    expect(answers.every((a) => a.getAttribute("aria-pressed") === "false")).toBe(true);
    // Nothing else on the screen: no Level, no Path list, no Skip.
    expect(document.querySelector("[data-level]")).toBeNull();
    expect(document.querySelector("[data-path]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(next()).toBeEnabled();
  });

  it("an answer only selects; again on it is no answer", () => {
    const { events, startPath } = mount();
    press(goal("technique"));
    press(goal("speed"));
    expect(goal("technique")).toHaveAttribute("aria-pressed", "false");
    expect(goal("speed")).toHaveAttribute("aria-pressed", "true");
    press(goal("speed"));
    expect(goal("speed")).toHaveAttribute("aria-pressed", "false");
    expect(events).toEqual([]);
    expect(startPath).not.toHaveBeenCalled();
  });

  it("on a re-run, the default it names is the Path the player follows", () => {
    mount({ ...NO_PROGRESS, states: [{ pathId: "legato", level: "beginner", startedAt: 1, updatedAt: 1 }] });
    expect(screen.getByTestId("onboarding-start-lead")).toHaveTextContent("Pick one, or press Next to keep Legato.");
  });
});

describe("Step B — your Level in that Path: one question", () => {
  it("with no answer: Rhythm Foundations, no Level pressed but the default named, each saying where it starts; Next starts it", () => {
    const { events, startPath } = mount();
    press(next());
    expect(title()).toBe("Level in Rhythm Foundations");
    // A default is named, not checked: nothing is pressed that the player did not press.
    expect(document.querySelectorAll('[data-level][aria-pressed="true"]')).toHaveLength(0);
    expect(screen.getByText("Pick one, or press Next to start at Beginner.")).toBeInTheDocument();
    expect(screen.getByTestId("onboarding-start-about")).toHaveTextContent(/Starts at Step 1/);
    expect(document.querySelectorAll("[data-level] .onboarding-start-goal-paths")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(startPath).not.toHaveBeenCalled();
    press(next());
    expect(startPath.mock.calls.map(([p, l]) => [p.id, l])).toEqual([["rhythm-foundations", "beginner"]]);
    expect(contexts(events)).toContainEqual({
      startPathId: "rhythm-foundations",
      startPathIds: ["rhythm-foundations"],
      startGoal: undefined,
    });
  });

  it("a beginner: Rhythm Foundations at the Level chosen, and First Chords and Strumming from its start", () => {
    const { startPath, events } = mount();
    press(goal("basics"));
    press(next());
    expect(title()).toBe("Level in Rhythm Foundations");
    press(levelButton("intermediate"));
    expect(startPath).not.toHaveBeenCalled();
    press(next());
    expect(startPath.mock.calls.map(([p, l]) => [p.id, l])).toEqual([
      ["rhythm-foundations", "intermediate"],
      ["first-chords", "beginner"],
    ]);
    expect(contexts(events)).toContainEqual({
      startPathId: "rhythm-foundations",
      startPathIds: ["rhythm-foundations", "first-chords"],
      startGoal: "basics",
    });
  });

  it("harmony is Know the Neck; technique Alternate Picking; speed Shred", () => {
    for (const [g, name] of [
      ["harmony", "Know the Neck"],
      ["technique", "Alternate Picking"],
      ["speed", "Shred"],
    ] as const) {
      const view = mount();
      press(goal(g));
      press(next());
      expect(title()).toBe(`Level in ${name}`);
      cleanup();
      void view;
    }
  });

  it("Back returns to the answer, still chosen", () => {
    mount();
    press(goal("harmony"));
    press(next());
    press(back());
    expect(title()).toBe("Where do you start?");
    expect(goal("harmony")).toHaveAttribute("aria-pressed", "true");
  });

  it("says it is loading, rather than showing nothing, until the Paths arrive", () => {
    mount(NO_PROGRESS, []);
    press(next());
    expect(title()).toBe("Level");
    expect(screen.getByRole("status")).toHaveTextContent("Loading the Paths");
  });

  it("a re-run that changed nothing writes nothing", () => {
    const { startPath } = mount({
      ...NO_PROGRESS,
      states: [{ pathId: "shred", level: "intermediate", currentStepId: "x", startedAt: 1, updatedAt: 1 }],
    });
    press(next());
    expect(title()).toBe("Level in Shred");
    expect(levelButton("intermediate")).toHaveAttribute("aria-pressed", "true");
    press(next());
    expect(startPath).not.toHaveBeenCalled();
  });

  it("a recommendation of two that the cap has no room for is refused, and Next waits", () => {
    const ids = ["shred", "alternate-picking", "sweep-picking"];
    mount({ ...NO_PROGRESS, states: ids.map((pathId) => ({ pathId, startedAt: 1, updatedAt: 1 })) });
    press(goal("basics"));
    press(next());
    expect(screen.getByTestId("onboarding-start-cap")).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });

  it("a Path already followed in a recommendation is not started again", () => {
    const { startPath } = mount({
      ...NO_PROGRESS,
      states: [{ pathId: "first-chords", level: "beginner", startedAt: 1, updatedAt: 1 }],
    });
    press(goal("basics"));
    press(next());
    press(next());
    expect(startPath.mock.calls.map(([p]) => p.id)).toEqual(["rhythm-foundations"]);
  });
});

describe("Choose a Path — a screen of its own", () => {
  it("opens from step A, one track at a time, the staged Path pressed, and Back returns", () => {
    mount();
    press(screen.getByRole("button", { name: "Choose a Path yourself" }));
    expect(title()).toBe("Choose a Path");
    const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-track]")];
    expect(tabs.map((b) => b.textContent)).toEqual(["Foundations", "How harmony works", "Technique", "Styles"]);
    expect(tabs[0]).toHaveAttribute("aria-pressed", "true");
    expect([...document.querySelectorAll("[data-path]")].map((b) => (b as HTMLElement).dataset.path)).toEqual([
      "rhythm-foundations",
      "first-chords",
    ]);
    expect(pathCard("rhythm-foundations")).toHaveAttribute("aria-pressed", "true");
    // Not a dot of its own: a detour from step A, which keeps its dot lit,
    // and the progress says step A's number.
    const dots = [...document.querySelectorAll(".onboarding-dot")];
    expect(dots.findIndex((d) => d.classList.contains("active"))).toBe(1);
    expect(screen.getByRole("group", { name: /^Step 2 of / })).toBeInTheDocument();
    expect(screen.getByText("Pick a track, then a Path.")).toBeInTheDocument();
    press(back());
    expect(title()).toBe("Where do you start?");
  });

  it("a Path picked there is the one step B and Next start, at the Level chosen", () => {
    const { startPath } = mount();
    press(goal("basics"));
    press(screen.getByRole("button", { name: "Choose a Path yourself" }));
    press(document.querySelector<HTMLButtonElement>('[data-track="style"]')!);
    press(pathCard("classic-rock"));
    expect(pathCard("classic-rock")).toHaveAttribute("aria-pressed", "true");
    press(next());
    expect(title()).toBe("Level in Classic Rock");
    press(levelButton("advanced"));
    press(next());
    expect(startPath.mock.calls.map(([p, l]) => [p.id, l])).toEqual([["classic-rock", "advanced"]]);
  });

  it("an answer after a pick wins again, and the Paths screen leaves the flow", () => {
    mount();
    press(screen.getByRole("button", { name: "Choose a Path yourself" }));
    press(document.querySelector<HTMLButtonElement>('[data-track="technique"]')!);
    press(pathCard("legato"));
    press(next());
    expect(title()).toBe("Level in Legato");
    press(back());
    expect(title()).toBe("Choose a Path");
    press(back());
    press(goal("harmony"));
    press(next());
    expect(title()).toBe("Level in Know the Neck");
    press(back());
    expect(title()).toBe("Where do you start?");
  });
});

describe("Where do you start? — the steps' place", () => {
  it("is two dots in the progress bar, the Paths screen none", () => {
    mount();
    const dots = document.querySelectorAll(".onboarding-dot");
    // instrument, start, start-level, audio-input, coach, hands-free, ready.
    expect(dots).toHaveLength(7);
    expect(dots[1]).toHaveClass("active");
    expect(within(screen.getByRole("dialog")).getByText("Where do you start?")).toBeInTheDocument();
  });
});

describe("Where do you start? — the pure parts", () => {
  it("recommendStart follows the curriculum map, and never offers what is not there", () => {
    const offered = startablePaths(PATHS);
    expect(recommendStart(null, offered)).toEqual({ pathIds: ["rhythm-foundations"], whyKey: "onboarding.start.why.none" });
    expect(recommendStart("basics", offered)?.pathIds).toEqual(["rhythm-foundations", "first-chords"]);
    expect(recommendStart("harmony", offered)?.pathIds).toEqual(["know-the-neck"]);
    expect(recommendStart("technique", offered)?.pathIds).toEqual(["alternate-picking"]);
    expect(recommendStart("speed", offered)?.pathIds).toEqual(["shred"]);
    // First Chords and Strumming missing: the beginner still gets the start.
    const fewer = offered.filter((p) => p.id !== "first-chords");
    expect(recommendStart("basics", fewer)?.pathIds).toEqual(["rhythm-foundations"]);
    // Nothing the answer names: the first Path offered.
    expect(recommendStart("speed", [{ id: "blues-pentatonics" }])?.pathIds).toEqual(["blues-pentatonics"]);
    expect(recommendStart("speed", [])).toBeNull();
  });

  it("stagedStart: a pick beats an answer, an answer beats a re-run's Path", () => {
    const follows: PlayerProgress = {
      ...NO_PROGRESS,
      states: [{ pathId: "classic-rock", level: "advanced", startedAt: 1, updatedAt: 1 }],
    };
    const none = { goal: null, pickedPathId: null, levelId: null };
    expect(stagedStart(PATHS, follows, none)).toEqual({ pathIds: ["classic-rock"], levelId: "advanced", whyKey: null });
    expect(stagedStart(PATHS, follows, { ...none, goal: "technique" })?.pathIds).toEqual(["alternate-picking"]);
    expect(stagedStart(PATHS, follows, { ...none, goal: "technique", pickedPathId: "tapping" })).toEqual({
      pathIds: ["tapping"],
      levelId: "beginner",
      whyKey: null,
    });
  });
});

describe("You're ready — one line, the first Session, one button", () => {
  it("names both Paths of a beginner's start on one line, and recaps no setting", () => {
    const progress: PlayerProgress = {
      ...NO_PROGRESS,
      states: [
        { pathId: "rhythm-foundations", level: "beginner", startedAt: 1, updatedAt: 1 },
        { pathId: "first-chords", level: "beginner", startedAt: 1, updatedAt: 1 },
      ],
    };
    render(
      <OnboardingWizard
        state={{
          status: "step",
          stepId: "ready",
          context: {
            skipped: [],
            visited: ["welcome", "instrument", "start", "ready"],
            startPathId: "rhythm-foundations",
            startPathIds: ["rhythm-foundations", "first-chords"],
            startGoal: "basics",
          },
        }}
        dispatch={vi.fn()}
        appVersion="1.0.0"
        instrument="electric-guitar"
        instrumentChosen
        onInstrumentChange={vi.fn()}
        soundType="click"
        themeId="obsidian"
        coachTier="off"
        alwaysOnTop={false}
        onAlwaysOnTopChange={vi.fn()}
        startSoftClick={vi.fn()}
        stopSoftClick={vi.fn()}
        softClickPlaying={false}
        onFinish={vi.fn()}
        learning={{ paths: PATHS, progress, plan: null, startPath: vi.fn(() => null) }}
      />,
    );
    expect(screen.getByTestId("onboarding-ready-path")).toHaveTextContent(
      "Rhythm Foundations and First Chords and Strumming",
    );
    // On a computer (w3-setup D) the button starts the Session, so the lead
    // that sent the player to Today is not drawn; the phone keeps both
    // (OnboardingWizard.phone.test.tsx).
    expect(screen.queryByText("Your first Session is waiting on Today.")).toBeNull();
    expect(screen.getByRole("button", { name: "Start my Session" })).toBeInTheDocument();
    for (const label of ["Instrument", "Click sound", "Theme", "Grading", "Audio input", "Always on top"]) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});
