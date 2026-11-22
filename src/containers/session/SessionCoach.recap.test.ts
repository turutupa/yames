/**
 * The recap's coach line after a custom Exercise (My exercises, t2bb review
 * item 1): Today never plans one, so the line never says it "comes back".
 * And a parked one's "rests for N days", by the plan's own count (plat1); the
 * zone is pinned for this file so its days are the same on every machine.
 */
import { afterAll, describe, expect, it } from "vitest";

const TZ_BEFORE = process.env.TZ;
process.env.TZ = "America/Los_Angeles";
afterAll(() => {
  if (TZ_BEFORE === undefined) delete process.env.TZ;
  else process.env.TZ = TZ_BEFORE;
});
import i18n from "../../i18n";
import { recapLineText } from "./SessionCoach";
import type { SessionRun } from "./hooks/useSessionRun";
import type { TakeOutcome } from "../../session/runner";
import { MY_EXERCISES_PATH_ID } from "../../session/myExercises";
import { ALT, DAY, NOW, take } from "../../session/testKit";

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

  it("a parked one: calendar days until it is back, the plan's own count (plat1)", () => {
    const exerciseId = ALT.steps[0].exercises[0].id;
    // The third stuck Session ends Saturday 2026-11-21 at 4:49 AM: back Monday.
    const last = new Date(2026, 10, 21, 4, 49).getTime();
    const takes = [2, 1, 0].map((back, i) =>
      take(exerciseId, { id: `p${i}`, startedAt: last - back * DAY, bpm: 80, facts: { session: last - back * DAY, role: "focus", newClean: false } }),
    );
    const session = sessionWith(ALT.id, exerciseId, "below");
    (session as unknown as { progress: unknown }).progress = { states: [], takes: takes.reverse(), ceilings: [] };
    const title = "A minor pentatonic, the box at fret 5: up and back down. 3 bars.";
    // The recap that closes Saturday's Session.
    expect(recapLineText(t, session, last + 60_000)).toContain(`${title} rests for 2 days and comes back fresh.`);
    // Late on Sunday (a recap of a part that played it while it rested).
    expect(recapLineText(t, session, new Date(2026, 10, 22, 23, 0).getTime())).toContain(`${title} rests for 1 day and comes back fresh.`);
  });

  it("the plan's reason says the same count, in the singular when it is one", () => {
    expect(t("session.why.parked", { exercise: "E", days: 2, count: 2 })).toBe(
      "E is parked for 2 days after three Sessions without a new clean tempo. It comes back fresh.",
    );
    expect(t("session.why.parked", { exercise: "E", days: 1, count: 1 })).toBe(
      "E is parked for 1 day after three Sessions without a new clean tempo. It comes back fresh.",
    );
  });
});
