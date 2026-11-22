/**
 * The recap's coach line after a custom Exercise (My exercises, t2bb review
 * item 1): Today never plans one, so the line never says it "comes back".
 */
import { describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { recapLineText } from "./SessionCoach";
import type { SessionRun } from "./hooks/useSessionRun";
import type { TakeOutcome } from "../../session/runner";
import { MY_EXERCISES_PATH_ID } from "../../session/myExercises";
import { ALT, DAY, NOW, take } from "../../session/testKit";
import { calendarDaysBetween } from "../../session/progress";
import { restEndsAt } from "../../session/rotation";

const t = i18n.t.bind(i18n);

function sessionWith(pathId: string, exerciseId: string, verdict: "passed" | "below"): SessionRun {
  const outcome = {
    stepId: "s1",
    exerciseId,
    title: "A minor pentatonic, the box at fret 5: up and back down. 3 bars.",
    bpm: 80,
    takeNumber: 1,
    measures: {},
    grade: { verdict, cleanBpm: null },
    previousValue: null,
    cleanBefore: null,
    takeId: "take-1",
  } as unknown as TakeOutcome;
  return {
    run: { outcomes: [outcome], plan: { steps: [{ id: "s1", kind: "exercise", pathId, exerciseId }] } },
    paths: [ALT],
    progress: { states: [], takes: [], ceilings: [] },
  } as unknown as SessionRun;
}

describe("the recap line after a custom Exercise", () => {
  it("says what moved and never that it comes back next Session", () => {
    const below = recapLineText(t, sessionWith(MY_EXERCISES_PATH_ID, "my.v1-box", "below"), NOW);
    expect(below).toBe("Last played at 80 BPM.");
    const passed = recapLineText(t, sessionWith(MY_EXERCISES_PATH_ID, "my.v1-box", "passed"), NOW);
    expect(passed).toBe("Passed at 80 BPM.");
    for (const line of [below, passed]) expect(line).not.toMatch(/comes back|rests/);
  });

  it("a pack Exercise still says when it comes back", () => {
    const exerciseId = ALT.steps[0].exercises[0].id;
    expect(recapLineText(t, sessionWith(ALT.id, exerciseId, "below"), NOW)).toMatch(/comes back/);
  });

  it("a parked one counts its rest in calendar days, to the day it comes back (plat1)", () => {
    const exerciseId = ALT.steps[0].exercises[0].id;
    const last = NOW - 5 * 60_000;
    const takes = [2, 1, 0].map((back, i) =>
      take(exerciseId, { id: `p${i}`, startedAt: last - back * DAY, bpm: 80, facts: { session: last - back * DAY, role: "focus", newClean: false } }),
    );
    const session = sessionWith(ALT.id, exerciseId, "below");
    (session as unknown as { progress: unknown }).progress = { states: [], takes: takes.reverse(), ceilings: [] };
    const count = calendarDaysBetween(NOW, restEndsAt(last));
    // Back at the start of the day after the one its 48 hours end on: two or three days from now.
    expect(count).toBeGreaterThanOrEqual(2);
    expect(count).toBeLessThanOrEqual(3);
    const title = "A minor pentatonic, the box at fret 5: up and back down. 3 bars.";
    expect(recapLineText(t, session, NOW)).toContain(t("session.note.recap.backParked", { title, count }));
  });
});
