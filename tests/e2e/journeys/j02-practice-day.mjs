// A practice day: a returning player (one Session yesterday: placement) opens
// Today, reads the line and the plan, starts, meets the coach's note before a
// Take, plays a good Take, one that slips in one place, a sloppy one, loops the
// first bar, moves on, reads the recap, and goes back to Today and Progress.
import { AppWorld, PASSED, linesFrom } from "./harness.mjs";
import { inSession, nextTakeOrRecap, finishSession } from "./flows.mjs";

export default {
  name: "practice-day",
  title: "A practice day: Today, the coach before and after Takes, a loop, the recap, Today and Progress again",
  covers: "Today's line and plan; the ready note; good / slipped / sloppy Takes and their notes (finding, bar strip, fact line); Loop the first bar; Go again / Move on; the recap; Today after; Progress",
  minutes: 9,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w) {
    w.seedReturning();
    let d;

    // Yesterday, briefly: the first Session places the player (one good Take).
    await J.step("yesterday-placement", {
      press: "Launch on a fresh returning profile; Today, 5 minutes, Start; one good Take at the bottom of the climb; Exit; Close",
      expect: "The first Session is placement (\"Find your level\"); the Take passes and is kept",
    }, async (s) => {
      d = await w.launch();
      await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});
      await d.clickText(/^5$/);
      await d.clickText(/^Start(\n|$)/);
      await d.waitText(/Start take, \d+ BPM/, 30000);
      const here = await w.exerciseHere();
      if (!here) throw new Error("no shipped Exercise on the first Take screen");
      const t0 = Date.now() - 1000;
      const r = await w.playGood(here.exercise, { journey: J });
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("placement Take passes and is saved as placement", PASSED.test(r.text) && row?.passed === 1 && row?.facts?.role === "placement",
        `${linesFrom(r.text, /PASS|HELD|catch/i)}; role ${row?.facts?.role}`);
      s.keep("exercise", here.exercise.title);
      J.placement = { path: here.path.id, exercise: here.exercise, bpm: r.bpm };
    });
    await J.step("yesterday-leave", { press: "Exit (and Leave when asked), then Close the window", expect: "Back on Today; the app closes" }, async () => {
      await d.leaveSession();
      await d.waitText(/How long have you got/, 20000);
      await w.quit();
      d = null;
    });

    // Today.
    await J.step("today-opens", {
      press: "Launch again (the next day, as far as the app can tell: same profile)",
      expect: "Today: \"Last Session: …\" above it, Today's line (one sentence from the stored Takes), the minutes and the plan; no first-Session wording",
    }, async (s) => {
      d = await w.launch({ ready: /How long have you got/ });
      await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});
      const text = await w.settle();
      s.check("Today no longer plans a first Session", !/FIRST SESSION · FINDS WHERE YOU START/i.test(text), linesFrom(text, /SESSION/i));
      // TEST-TOMORROW §2: "Last Session: 3 days ago" above Today; played earlier today it may read otherwise.
      s.keep("aboveToday", linesFrom(text, /^Today$/, 1) && text.split("\n").map((l) => l.trim()).filter(Boolean).find((l, i, a) => a[i + 1] === "Today"));
      const line = await d.exec(`const el = document.querySelector('[data-testid="today-line"], [data-testid="coach-line"], .coach-line'); return el ? el.innerText : null;`).catch(() => null);
      s.keep("todayLine", line);
    });

    await J.step("today-10-minutes", {
      press: "Press 10 (minutes)",
      expect: "\"What's in it, and why\": one row per part, each with its reason and \"Swap\"",
    }, async (s) => {
      await d.clickText(/^10$/);
      const text = await w.settle();
      s.check("the plan is listed with its reasons", /What's in it/i.test(text), linesFrom(text, /What's in it/i, 8));
      s.check("each row offers Swap", (await d.buttons()).some((b) => /Swap/.test(b)));
    });

    await J.step("session-first-block", {
      press: "Start",
      expect: "The Session's first block; a warm-up or a Take's ready screen with the coach's reason and cue, and the honest line once",
    }, async (s) => {
      await d.clickText(/^Start(\n|$)/);
      await inSession(d);
      s.keep("block", await w.settle().then((t) => linesFrom(t, /Warm-up|Start take|Start warm-up|Find|Step/i, 6)));
    });

    let take = null;
    await J.step("ready-before-a-take", {
      press: "Skip any warm-up or timed block until a Take's ready screen",
      expect: "The ready screen: the Exercise, its tempo, \"Start take, N BPM\", the coach line (why this, the cue), the honest line about what it can hear",
    }, async (s) => {
      const where = await nextTakeOrRecap(d, w);
      if (where !== "take") throw new Error(`no Take in today's plan (reached ${where})`);
      take = await w.exerciseHere();
      if (!take) throw new Error("no shipped Exercise on the Take screen");
      const text = await w.settle();
      s.keep("exercise", `${take.path.id}/${take.exercise.id} ${take.exercise.title}`);
      s.check("the coach says what it can and cannot hear", /I'm listening for|can't hear/i.test(text), linesFrom(text, /listening for|can't hear/i, 1));
      s.check("Start take names its tempo", /Start take, \d+ BPM/.test(text));
    });

    const t0 = Date.now() - 1000;
    let good;
    await J.step("good-take-result", {
      press: "Start take; the guitarist plays a good Take (1.5 ms of scatter)",
      expect: "The result: \"Pass mark met\" / \"Passed\", the coach's note (what decided it, the bar strip, one fact line: N of N notes heard, extras), \"Was this grade fair?\", Go again up to the next rung",
    }, async (s) => {
      good = await w.playGood(take.exercise, { journey: J });
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("the result says it passed", PASSED.test(good.text) && row?.passed === 1, linesFrom(good.text, /PASS|HELD/i));
      s.check("the note has its fact line (notes heard)", /notes heard/i.test(good.text), linesFrom(good.text, /notes heard/i, 1));
      s.check("the note has the bar strip", /Bar by bar|bars? in a row held|Bar \d+: held/i.test(good.text) || (await d.exec(`return !!document.querySelector('[data-testid*="strip"], [data-testid*="bar-strip"]')`).catch(() => false)));
      // "Was this grade fair?" is asked on borderline results only (SessionView `borderline`).
      s.keep("fairAsked", /Was this grade fair\?/.test(good.text));
      const labels = await d.buttons();
      const notJudged = labels.filter((b) => /too few notes to judge/.test(b)).map((b) => b.split(" | ")[0]);
      const held = /(\d+) BARS IN A ROW HELD/i.exec(good.text)?.[1];
      const total = labels.filter((b) => /^Bar \d+:/.test(b)).length;
      s.check("the strip's \"N bars in a row held\" counts only bars it judged", !notJudged.length || Number(held) <= total - notJudged.length,
        `"${held} bars in a row held" with ${notJudged.join(", ") || "none"} not judged`);
      s.check("the Take ended by itself", good.endedItself);
      s.check("the next button is Go again (up a rung) or Move on", /Go again|Move on|Next:/.test(good.text), linesFrom(good.text, /Go again|Move on|Next:/, 1));
    });

    let slipped;
    await J.step("slipped-take-result", {
      press: "Go again; the guitarist slips the tune's first bar on every other round (±60 ms)",
      expect: "The note names the place: \"Bar 1 of the tune slipped on N of M rounds\" (or the pattern), the direction if measured, the bar strip marks the slipped bars, \"Loop the first bar\" is offered beside the tempo controls",
    }, async (s) => {
      slipped = await w.playTake(take.exercise, "slipped", { startRe: /^Go again/, bpmRe: /Go again, (?:up to )?(\d+) BPM/ });
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("the note names where it slipped", /slipped on \d+ of \d+ rounds|caught you on \d+ of \d+ rounds|Bar \d+: slipped/i.test(slipped.text),
        linesFrom(slipped.text, /slipped|caught you/i, 2));
      s.check("a loop of the place is offered", (await d.buttons()).some((b) => /Loop (the first bar|bar|bars)/.test(b)), (await d.buttons()).filter((b) => /Loop/.test(b)).join("; "));
      s.check("the target is called the pass mark, never \"the bar\"", !/(clears|meets|under|over) the bar\b/i.test(slipped.text));
    });

    await J.step("loop-first-bar", {
      press: "Press the loop button (\"Loop the first bar\" / \"Loop bar N\")",
      expect: "\"Loop · not graded\", \"Bar N of the tune, on repeat\", round and round until stopped; the early/late dots; Slower and Faster; \"Stop the loop\"",
    }, async (s) => {
      const hit = await d.clickText(/^Loop (the first bar|bar \d+|bars \d+ and \d+)$/, { timeoutMs: 10000 });
      s.keep("pressed", hit);
      await d.waitText(/Loop · not graded|on repeat|Stop the loop/i, 20000);
      // Wait for the engine to be playing the loop.
      let st0 = null;
      await w.env.waitFor(async () => (st0 = await d.invoke("get_state").catch(() => null))?.isPlaying, "the loop to play", 15000).catch(() => {});
      s.keep("engine", st0 && { isPlaying: st0.isPlaying, bpm: st0.bpm });
      const text = await w.settle();
      s.check("the loop says it is not graded", /not graded/i.test(text), linesFrom(text, /Loop ·|on repeat/i, 3));
      s.check("the loop plays", st0?.isPlaying === true);
      await s.shot("looping");
    });

    await J.step("loop-stopped", {
      press: "Stop the loop",
      expect: "Back to the same screen as before the loop, with one line about the loop; nothing new in the store",
    }, async (s) => {
      const before = w.takesSince(t0).length;
      await d.clickText(/^Stop the loop$/, { timeoutMs: 10000 });
      const text = await w.settle();
      s.check("no Take was saved by the loop", w.takesSince(t0).length === before);
      s.check("the Session is back on a ready or result screen", /Go again|Start take|Move on|Next:/.test(text), linesFrom(text, /Go again|Start take|Move on|Next:/, 1));
      s.keep("afterLine", linesFrom(text, /In the loop/i, 1));
    });

    await J.step("sloppy-take-result", {
      press: "Go again; the guitarist plays every note with 35 ms of scatter",
      expect: "\"What held it back\": the evenness against its pass mark (\"Needs 85%\"); the coach's note says where or how it came apart; the clean tempo does not move",
    }, async (s) => {
      const clean = w.cleanTempo(`${take.path.id}/${take.exercise.id}`);
      // After the loop the Session is back on the ready screen (Start take), not the result.
      const r = await w.playTake(take.exercise, "sloppy");
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("the result says what held it back, against the pass mark", /WHAT HELD IT BACK/i.test(r.text) && /NEEDS \d+%|against a pass mark of \d+%/i.test(r.text),
        linesFrom(r.text, /HELD IT BACK/i, 6));
      s.check("saved, caught, not passed", row?.passed === 0 && row?.caught === 1);
      s.check("the clean tempo did not move", w.cleanTempo(`${take.path.id}/${take.exercise.id}`) === clean);
      // The note's sentence and the bar strip must tell the same story.
      const held = /held until round (\d+) of (\d+)/i.exec(r.text);
      if (held) {
        const per = Number(/comes round every (\d+)/i.exec(r.text)?.[1] ?? 0);
        const slippedBars = (await d.buttons()).map((b) => /^Bar (\d+): slipped/.exec(b)?.[1]).filter(Boolean).map(Number);
        const before = per ? slippedBars.filter((n) => n <= (Number(held[1]) - 1) * per) : [];
        s.check("\"held until round N\" agrees with the strip (no slipped bar before round N)", !before.length,
          `"${held[0]}", the tune comes round every ${per}, slipped bars ${slippedBars.join(", ")}`);
      }
    });

    await J.step("move-on", {
      press: "Move on / Next (whatever moves the Session forward from here)",
      expect: "The Session's next block, or the end of the Session",
    }, async (s) => {
      const hit = await d.clickText(/^(Move on|Next: .*|Finish the Session)$/, { timeoutMs: 10000 });
      s.keep("pressed", hit);
      await w.settle();
    });

    await J.step("recap", {
      press: "Skip the remaining blocks (Skip / Next) and press Finish the Session",
      expect: "\"Session done\": what moved, when things come back, \"Did today's grades feel fair?\", \"Next session, N min\", Back to Today; no streak talk (DESIGN 6.1: never a streak)",
    }, async (s) => {
      const text = await finishSession(d, w);
      s.check("the recap is shown", /SESSION DONE/i.test(text), linesFrom(text, /Session done/i, 4));
      s.check("the recap asks whether today's grades felt fair", /Did today's grades feel fair\?/.test(text));
      s.check("the recap offers the next Session", /Next session, \d+ min/i.test(text));
      s.keep("streakShown", /Streak/i.test(text) ? linesFrom(text, /Streak/i, 2) : null);
    });

    await J.step("today-after", {
      press: "Back to Today",
      expect: "Today reflects what just happened (the line, the plan's reasons); nothing says \"first\"",
    }, async (s) => {
      await d.clickText(/^Back to Today$|^Done$/, { timeoutMs: 10000 });
      const text = await d.waitText(/How long have you got/, 20000).then(() => w.settle());
      s.check("Today is back", /How long have you got/.test(text));
      s.keep("top", text.split("\n").filter(Boolean).slice(0, 14).join(" / "));
    });

    await J.step("progress-after", {
      press: "Progress (left rail)",
      expect: "\"Everything here was measured from your playing…\"; the Exercise with its clean tempo; today's Takes counted",
    }, async (s) => {
      await d.clickText(/^Progress$/);
      const text = await d.waitText(/measured|clean tempo/i, 20000).then(() => w.settle());
      const name = take.exercise.title.split(",")[0];
      s.check("Progress names the Exercise played", text.includes(name), linesFrom(text, new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), 2));
      s.check("Progress says where its numbers come from", /measured from your playing/i.test(text), linesFrom(text, /measured/i, 1));
      const clean = w.cleanTempo(`${take.path.id}/${take.exercise.id}`);
      s.keep("cleanTempo", clean);
      s.check("Progress shows the clean tempo the store holds", clean && new RegExp(`\\b${clean}\\b`).test(text), `${clean}`);
    });

    await J.step("close", { press: "Close the window", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
