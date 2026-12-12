/** Today: the plan as a numbered list, and the note that asks for an input only when none is listening. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import type { PathDoc } from "../../paths/format";
import { FIRST_PATH_ID } from "../../session/packs";
import type { PlanStep } from "../../session/planner";
import { StepTag, TodayView } from "./TodayView";
import type { SessionRun } from "./hooks/useSessionRun";

function firstRun(): SessionRun {
  return {
    plan: { mood: "first", steps: [], daysAway: null },
    minutes: 10,
    setMinutes: vi.fn(),
    paths: [],
    myPaths: [],
    progress: { states: [], takes: [], ceilings: [] },
    actions: { startToday: vi.fn(), startTodayAt: vi.fn() },
  } as unknown as SessionRun;
}

afterEach(cleanup);

describe("Today without an input", () => {
  // The input's state is the header's chip now, one accurate status with the
  // way to set it up (UX audit TODAY-10); Today no longer says "No mic yet?".
  it("leaves the input to the header", () => {
    render(<TodayView session={firstRun()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.queryByText("No mic yet?")).toBeNull();
    expect(screen.queryByTestId("today-no-mic")).toBeNull();
  });
});

describe("the tag says the role in plain words; the kind is colour only (panel 2026-11-17)", () => {
  const paths = [
    { id: "blues-pentatonics", kind: "theory" },
    { id: "shred", kind: "mechanics" },
  ] as unknown as PathDoc[];
  const step = (pathId: string, role = "focus", code = "chosen") =>
    ({ kind: "exercise", id: "focus", role, pathId, exerciseId: "x", title: "Box 1", minutes: 4, bpm: 70, why: { code, values: {} } }) as unknown as PlanStep;

  it("a Blues Exercise is coloured Theory, and its words are its role", () => {
    render(<StepTag step={step("blues-pentatonics")} paths={paths} />);
    const tag = document.querySelector(".session-tag")!;
    expect(tag.getAttribute("data-kind")).toBe("theory");
    expect(tag.textContent).toBe(i18n.t("session.today.role.nextUp"));
    expect(tag.textContent).not.toBe(i18n.t("session.kind.theory"));
  });

  it("never reads Mechanics or Placement; placement is \"Find your level\"", () => {
    render(<StepTag step={step("shred", "placement", "placement")} paths={paths} />);
    expect(document.querySelector(".session-tag")!.textContent).toBe("Find your level");
    cleanup();
    render(<StepTag step={step("shred", "focus", "newExercise")} paths={paths} />);
    expect(document.querySelector(".session-tag")!.textContent).toBe("New");
    cleanup();
    render(<StepTag step={step("blues-pentatonics", "review")} paths={paths} />);
    expect(document.querySelector(".session-tag")!.textContent).toBe("Review");
  });
});

describe("the plan as a list", () => {
  const paths = [
    { id: "shred", kind: "mechanics", title: "Shred", steps: [] },
  ] as unknown as PathDoc[];
  const warm = {
    kind: "metronome", id: "warm", title: "A melody up one string", bpm: 70, subdivision: 1, minutes: 2,
    pathId: "shred", exerciseId: "m", why: { code: "warmUp", values: { bpm: 70 } },
  };
  const place = {
    kind: "exercise", id: "p", role: "placement", pathId: "shred", stepId: "s1", exerciseId: "a", title: "Open A, sixteenths",
    bpm: 60, minutes: 5, variantSeed: null, placement: { passAtBpm: 110, then: null },
    why: { code: "placement", values: { path: "Shred", step: "One-string sixteenths", bpm: 60, pass: 110 } },
  };
  const next = (id: string, title: string) => ({
    kind: "exercise", id, role: "next", pathId: "shred", stepId: "s1", exerciseId: id, title, bpm: 60, minutes: 4, variantSeed: null,
    why: { code: "nextInStep", values: { step: "One-string sixteenths", bpm: 60 } },
  });
  function planned(): SessionRun {
    return {
      ...firstRun(),
      minutes: 15,
      paths,
      myPaths: [{ id: "shred", title: "Shred" }],
      plan: { mood: "first", daysAway: null, minutes: 15, steps: [warm, place, next("b", "The fret-12 loop"), next("c", "1-2-3-4 on one string")] },
    } as unknown as SessionRun;
  }

  it("is a numbered list with list semantics, a row per step", () => {
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const list = document.querySelector("ol.session-plan-list")!;
    expect(list.getAttribute("role")).toBe("list");
    const rows = [...list.querySelectorAll("li")];
    expect(rows).toHaveLength(4);
    // Each row is a button inside its list item (owner, 2026-11-18).
    expect(rows[0].querySelector("button.session-plan-item")!.hasAttribute("data-first")).toBe(true);
    expect(rows.map((r) => r.querySelector(".session-plan-dot")!.textContent)).toEqual(["1", "2", "3", "4"]);
    expect(screen.queryByText("4 parts · 15 min")).not.toBeNull();
  });

  it("starts the Session at the row pressed, by click or by key; Start still starts at the first", () => {
    const session = planned();
    render(<TodayView session={session} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const third = screen.getByTestId("today-row-2");
    expect(third.tagName).toBe("BUTTON");
    expect(third.getAttribute("aria-label")).toMatch(/^Start the Session at 3: /);
    fireEvent.click(third);
    expect(session.actions.startTodayAt).toHaveBeenCalledWith(2);
    expect(session.actions.startToday).not.toHaveBeenCalled();
  });

  // pol4 (t2e L6): while the exercises added to today are built, Start and the rows wait, and a line says why.
  it("while today's added exercises are still being built: Start and the rows wait, and Today says so", () => {
    const session = { ...planned(), chosenPending: true } as unknown as SessionRun;
    render(<TodayView session={session} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-start")).toBeDisabled();
    expect(screen.getByTestId("today-row-2")).toBeDisabled();
    expect(screen.getByTestId("today-chosen-building").textContent).toBe(i18n.t("session.today.chosenBuilding"));
    cleanup();
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-start")).not.toBeDisabled();
    expect(screen.queryByTestId("today-chosen-building")).toBeNull();
    expect(screen.queryByTestId("today-reviews-moved")).toBeNull();
  });

  // pol4 (t2e L2): a due review that made room for them is said, never dropped in silence.
  it("a due review that made room for the added exercises is said", () => {
    const run = planned();
    const session = { ...run, plan: { ...run.plan, chosenReviewsMoved: 1 } } as unknown as SessionRun;
    render(<TodayView session={session} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-reviews-moved").textContent).toBe(
      "1 review due today made room for the exercises you added. It stays due.",
    );
  });

  it("puts the tempo on the right, \"60 → 110 BPM\" for placement, and the Path on the meta line", () => {
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const rows = [...document.querySelectorAll(".session-plan-item")];
    expect(rows[0].querySelector(".session-plan-bpm")!.textContent).toBe("70 BPM");
    expect(rows[1].querySelector(".session-plan-bpm")!.textContent).toBe("60 → 110 BPM");
    // One Path: its name on every row says nothing (UX audit TODAY-6).
    expect(rows[1].querySelector(".session-plan-meta")!.textContent).toBe("Find your level");
    expect(rows[0].querySelector(".session-plan-meta")!.textContent).toContain("Warm-up · not graded");
  });

  it("names the Path on the meta line once two or more are active", () => {
    const run = planned();
    const two = { ...run, myPaths: [...run.myPaths, { id: "blues", title: "Blues" }] } as unknown as SessionRun;
    render(<TodayView session={two} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const rows = [...document.querySelectorAll(".session-plan-item")];
    expect(rows[1].querySelector(".session-plan-meta")!.textContent).toBe("Find your level · Shred");
  });

  it("gives every row its own short reason, without the BPM (the owner's screenshot)", () => {
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const reasons = [...document.querySelectorAll(".session-plan-why")].map((r) => r.textContent);
    expect(new Set(reasons).size).toBe(reasons.length);
    // w3-polish2 panel (#179 item 6): quotes mark a Step title as a name
    // ("Next in On the beat" read as a broken sentence). The owner's rule this
    // test was written for, no BPM in a row's reason, is unchanged.
    expect(reasons[2]).toBe("Next in “One-string sixteenths”.");
    for (const r of reasons) expect(r).not.toMatch(/BPM/);
  });

  it("names row 1 under Start, and offers Tools with one link", () => {
    const onOpenTools = vi.fn();
    // The Tools line is for a player on the Path everybody starts on.
    const session = { ...planned(), myPaths: [{ id: FIRST_PATH_ID, title: "Rhythm Foundations" }] } as unknown as SessionRun;
    render(<TodayView session={session} onOpenTools={onOpenTools} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-start").textContent).toBe("StartA melody up one string");
    expect(screen.queryByText("Always open there")).toBeNull();
    fireEvent.click(screen.getByText("Open Tools"));
    expect(onOpenTools).toHaveBeenCalledTimes(1);
  });

  it("says what a first Session is for, once: the coach's line, and the kicker says only that it is the first", () => {
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.getByTestId("today-line").textContent).toBe("Your first Session finds where you start. Nothing to prepare.");
    expect(screen.getByTestId("today-lead").textContent).toBe("Your first session");
  });

  it("without a line, the kicker says what a first Session is for", () => {
    const session = planned();
    const noPlacement = { ...session, plan: { ...session.plan, steps: session.plan.steps.filter((s) => s.id !== "p") } } as SessionRun;
    render(<TodayView session={noPlacement} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.queryByTestId("today-line")).toBeNull();
    // Broken only between its parts, never "START" alone (acceptance P1-11).
    expect(screen.getByTestId("today-lead").textContent).toBe("First session · finds where you start");
    expect(screen.getByTestId("today-lead").querySelectorAll(".session-kick-part")).toHaveLength(2);
  });

  it("the line is the coach's glyph and a sentence that opens Ask; no card, no slot when absent", () => {
    render(<TodayView session={planned()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    const slot = document.querySelector(".session-today-line")!;
    expect(slot.querySelector("svg.coach-glyph")).not.toBeNull();
    expect(slot.querySelector(".session-card, .session-glass")).toBeNull();
    const ask = screen.getByTestId("today-line-ask");
    expect(ask.tagName).toBe("BUTTON");
    fireEvent.click(ask);
    cleanup();
    const session = planned();
    render(<TodayView session={{ ...session, plan: { ...session.plan, steps: [session.plan.steps[0]] } } as SessionRun} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(document.querySelector(".session-today-line")).toBeNull();
    expect(screen.queryByTestId("today-left-off")).toBeNull();
  });
});

describe("Today with no Path subscribed (QA 2026-11-17 #7)", () => {
  function noPaths(): SessionRun {
    return {
      ...firstRun(),
      plan: { mood: "returning", steps: [], daysAway: null },
      paths: [{ id: "alternate-picking" }],
      myPaths: [],
    } as unknown as SessionRun;
  }

  it("offers the Paths as its one big action, and opens them", () => {
    const onOpenPaths = vi.fn();
    render(<TodayView session={noPaths()} onOpenTools={vi.fn()} onOpenPaths={onOpenPaths} />);
    expect(screen.queryByTestId("today-start")).toBeNull();
    fireEvent.click(screen.getByTestId("today-choose-path"));
    expect(onOpenPaths).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/not on any Path/)).not.toBeNull();
  });

  it("keeps Start while the Paths are still loading", () => {
    render(<TodayView session={firstRun()} onOpenTools={vi.fn()} onOpenPaths={vi.fn()} />);
    expect(screen.queryByTestId("today-start")).not.toBeNull();
    expect(screen.queryByTestId("today-choose-path")).toBeNull();
  });
});
