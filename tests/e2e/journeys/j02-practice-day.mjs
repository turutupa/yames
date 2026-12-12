// A practice day: a returning player (one Session yesterday: placement) opens
// Today, reads the line and the plan, starts, meets the coach's note before a
// Take, plays a good Take, one that slips in one place, a sloppy one, loops the
// first bar, moves on, reads the recap, and goes back to Today and Progress.
import { AppWorld, PASSED, linesFrom, readyBpm } from "./harness.mjs";
import { clickNext, inSession, nextTakeOrRecap, finishSession, neckPlacement, resultNumbers, extrasAgree, heldAgrees, oneTakeAgrees, evennessOfRow, evennessOnPage } from "./flows.mjs";

/** Finding 5's check on a ready screen: the neck framed on its slot, clear of the BEAT row, Watch / Sound and the note. */
async function checkNeck(s, d, w, where) {
  const n = await neckPlacement(d, w).catch((e) => ({ error: e.message }));
  s.keep(`neck`, n);
  if (w.appEnv.GALLIUM_DRIVER === "llvmpipe") {
    s.check(`${where}: the flat fretboard, numbers and note markers fit the slot and clear the controls`, n?.ok === true, JSON.stringify(n));
    return n;
  }
  if (n?.mode !== "3d") {
    s.check(`${where}: the 3D neck is up (to measure it)`, false, JSON.stringify({ mode: n?.mode, phase: n?.phase, error: n?.error }));
    return n;
  }
  s.check(`${where}: the neck is framed on its slot and clear of the BEAT row, Watch / Sound and the coach's note`, n.ok,
    `drift ${n.drift} px; board ${JSON.stringify(n.drawn)}; beats ${JSON.stringify(n.beats)}; overlaps ${n.overlaps.join(", ") || "none"}; dots below the BEAT row ${n.dotBelow.length}`);
  return n;
}

/** The Session bar's input chip now: its state, its word, its box. */
const chipNow = (d) => d.exec(`const c = document.querySelector('[data-testid="session-input-chip"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { state: c.dataset.state ?? null, word: c.querySelector('.session-input-chip-word')?.innerText?.trim() ?? c.innerText.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, t: Date.now() };`).catch(() => null);

/**
 * Finding 18's chip over time: `n` reads `everyMs` apart from now, pictures
 * at the reads named in `shotsAt` (indexes). Returns { samples, words, minW, maxW, noSignalAt }.
 */
async function chipOverTime(s, d, n, everyMs, { shotsAt = [], tag = "chip" } = {}) {
  const t0 = Date.now();
  const samples = [];
  for (let i = 0; i < n; i++) {
    const c = await chipNow(d);
    if (c) samples.push({ ...c, ms: c.t - t0 });
    if (shotsAt.includes(i)) await s.shot(`${tag}-${i}`).catch(() => {});
    await new Promise((r) => setTimeout(r, everyMs));
  }
  const widths = samples.map((c) => c.w);
  const words = [...new Set(samples.map((c) => c.word))];
  const noSignal = samples.filter((c) => c.state === "quiet" || /No signal/i.test(c.word));
  return { samples: samples.map((c) => `${c.ms}ms ${c.state}/${c.word} ${c.w}x${c.h}`), words, minW: widths.length ? Math.min(...widths) : null, maxW: widths.length ? Math.max(...widths) : null, noSignalAt: noSignal.map((c) => c.ms) };
}

/** Findings 2 and 3 on a result screen: the extra-notes count and the held stretch agree with the store and each other. */
async function checkNumbers(s, d, row, { held = true } = {}) {
  const nums = await resultNumbers(d).catch(() => null);
  if (!nums || !row) return;
  s.keep("numbers", { metric: nums.metric, headline: nums.headline, facts: nums.facts, kick: nums.kick, note: nums.note.slice(0, 4) });
  const extras = row.facts?.measures?.extras;
  const ex = extrasAgree(nums, extras, "en", row.facts?.measures?.pass);
  s.check("findings 2 and 28: one extra-notes count per stretch (the judged bars' on the headline, the Take's on the fact line, the note one of them, named)", ex.ok, JSON.stringify(ex.seen));
  // r24: the bracket on the strip covers exactly the bars "Measured on bars X to Y" names
  // (none when the words name none); "room to spare" never beside a slipped or thin bar outside them.
  const strip = await d.exec(`
    // The cells only: the row (ol.coach-bars-row) carries data-measured="" too.
    const cells = [...document.querySelectorAll('.coach-bars-row [data-measured]')].map((el) => ({ n: Number(((el.getAttribute('aria-label') || el.innerText).match(/\\d+/) || [NaN])[0]), m: el.getAttribute('data-measured') }));
    const all = [...document.querySelectorAll('button[aria-label^="Bar "]')].map((b) => ({ n: Number(b.getAttribute('aria-label').match(/^Bar (\\d+)/)?.[1]), state: b.getAttribute('aria-label') }));
    const kick = [...document.querySelectorAll('*')].map((e) => e.childElementCount === 0 ? e.innerText : '').find((x) => /BAR BY BAR/i.test(x ?? '')) ?? null;
    return { cells, all, kick };`).catch(() => null);
  if (strip) {
    const named = /Measured on bars (\d+) to (\d+)/i.exec(nums.headlineText ?? "");
    const want = named ? Array.from({ length: Number(named[2]) - Number(named[1]) + 1 }, (_, i) => Number(named[1]) + i) : [];
    const got = strip.cells.map((c) => c.n);
    s.keep("bracket", { named: named?.[0] ?? null, cells: strip.cells, stripHead: strip.kick });
    s.check("r24: the strip's bracket covers exactly the bars the words name", JSON.stringify(got) === JSON.stringify(want), `named ${named?.[0] ?? "none"}; bracket over ${got.join(",") || "none"}`);
    if (want.length) s.check("r24: the strip's heading says what the bracket is", /measured/i.test(strip.kick ?? "") || /measured/i.test(await d.text()), strip.kick);
    const text = await d.text();
    if (/room to spare/i.test(text)) {
      const outside = strip.all.filter((b) => !want.includes(b.n) && /slipped|too few/i.test(b.state));
      s.check("r24: \"room to spare\" only when no bar outside the measured stretch slipped", !outside.length, outside.map((b) => b.state).join("; "));
    }
  }
  if (held) {
    const h = heldAgrees(nums);
    if (h.applies) s.check("finding 3: \"N bars in a row held\" = the underlined bars, none slipped or thin, and the note's \"across N bars\" agrees", h.ok, JSON.stringify(h.seen));
  }
}

export default {
  name: "practice-day",
  title: "A practice day: Today, the coach before and after Takes, a loop, the recap, Today and Progress again",
  covers: "Today's line and plan; the ready note; good / slipped / sloppy Takes and their notes (finding, bar strip, fact line); Loop the first bar; Go again / Next; the recap; Today after; Progress",
  minutes: 16,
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
      // Finding 18 (a): the chip in the first two seconds of placement's first screen.
      await inSession(d);
      const first = await chipOverTime(s, d, 20, 100, { shotsAt: [0, 10, 19], tag: "pill-start" });
      s.keep("pillStart", first);
      // Finding 18 (d): the guitarist is silent here, so by the rule the chip says No signal until it hears something.
      s.keep("pillStartSilent", { words: first.words, noSignalAt: first.noSignalAt });
      await d.waitText(/Start take/, 30000);
      const here = await w.exerciseHere();
      if (!here) throw new Error("no shipped Exercise on the first Take screen");
      const t0 = Date.now() - 1000;
      // (a) after the count-in and (b) its width while the guitarist plays: 40 reads 150 ms apart from Start take.
      let during = null;
      const r = await w.playGood(here.exercise, { journey: J, during: async () => { during = await chipOverTime(s, d, 40, 150, { shotsAt: [2, 30], tag: "pill-take" }); } });
      s.keep("pillTake", during);
      if (during?.samples.length) s.check("finding 18 (b): the chip keeps its width while the level moves", during.maxW - during.minW <= 1, `min ${during.minW} px, max ${during.maxW} px; words ${during.words.join(", ")}`);
      const after = await chipNow(d);
      s.keep("pillResult", after);
      s.check("finding 18 (c): on the result of a heard Take the chip reads Listening", !!after && after.state !== "quiet", JSON.stringify(after));
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("placement Take passes and is saved as placement", PASSED.test(r.text) && row?.passed === 1 && row?.facts?.role === "placement",
        `${linesFrom(r.text, /PASS|HELD|catch/i)}; role ${row?.facts?.role}`);
      s.keep("exercise", here.exercise.title);
      // Finding 19 on the placement result: the numbers of findings 2 and 3, and one Take's numbers on every line.
      await checkNumbers(s, d, row);
      const nums = await resultNumbers(d).catch(() => null);
      if (nums && row) {
        const one = oneTakeAgrees(nums, row, here.exercise.passBars ?? []);
        s.check("finding 19: the headline, the ticks and the fact line are one Take's numbers, each stretch named", one.ok, JSON.stringify(one.seen));
      }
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
      // Finding 18 (a) on today's Session: the guitarist noodles from the press of Start
      // (a guitar that is sounding as the Session opens); the chip must go from
      // Starting to Listening without a "No signal" in between. (Placement, above,
      // is the silent case, (d): there "No signal" is the rule.)
      const noodling = w.player.noodle(4, { everyMs: 250 }).catch(() => {});
      await d.clickText(/^Start(\n|$)/);
      await inSession(d);
      const first = await chipOverTime(s, d, 20, 100, { shotsAt: [0, 10, 19], tag: "pill-start" });
      await noodling;
      s.keep("pillStart", first);
      s.check("finding 18 (a): with the guitar sounding, the Session's first screen never says No signal in its first two seconds", first.noSignalAt.length === 0, `words ${first.words.join(", ")}; No signal at ${first.noSignalAt.join(", ") || "never"} ms`);
      s.keep("block", await w.settle().then((t) => linesFrom(t, /Warm-up|Start take|Start warm-up|Find|Step/i, 6)));
    });

    let take = null;
    await J.step("ready-before-a-take", {
      press: "Skip any warm-up or timed block until a Take's ready screen",
      expect: "The ready screen: the Exercise, its tempo, \"Start take\" with the tempo on the stepper, the coach line (why this, the cue), the honest line about what it can hear",
    }, async (s) => {
      const where = await nextTakeOrRecap(d, w);
      if (where !== "take") throw new Error(`no Take in today's plan (reached ${where})`);
      take = await w.exerciseHere();
      if (!take) throw new Error("no shipped Exercise on the Take screen");
      const text = await w.settle();
      s.keep("exercise", `${take.path.id}/${take.exercise.id} ${take.exercise.title}`);
      s.check("the coach says what it can and cannot hear", /I'm listening for|can't hear/i.test(text), linesFrom(text, /listening for|can't hear/i, 1));
      const stepperBpm = await readyBpm(d, 5000).catch(() => null);
      s.check("the stepper shows the tempo", Number.isFinite(stepperBpm) && /Start take/.test(text), `stepper ${stepperBpm} BPM`);
      // The control for finding 5: the first ready screen was always fine.
      await checkNeck(s, d, w, "the first ready screen");
    });

    const t0 = Date.now() - 1000;
    let good;
    await J.step("good-take-result", {
      press: "Start take; the guitarist plays a good Take (1.5 ms of scatter)",
      expect: "The result: \"Pass mark met\" / \"Passed\", the coach's note (what decided it, the bar strip, one fact line: N of N notes heard, extras), \"Was this grade fair?\", Go again with the stepper at the next rung",
    }, async (s) => {
      let during = null;
      good = await w.playGood(take.exercise, { journey: J, during: async () => { during = await chipOverTime(s, d, 40, 150, { shotsAt: [2, 30], tag: "pill-take" }); } });
      s.keep("pillTake", during);
      if (during?.samples.length) s.check("finding 18 (b): the chip keeps its width while the level moves", during.maxW - during.minW <= 1, `min ${during.minW} px, max ${during.maxW} px; words ${during.words.join(", ")}`);
      const pill = await chipNow(d);
      s.keep("pillResult", pill);
      s.check("finding 18 (c): on the result of a heard Take the chip reads Listening", !!pill && pill.state !== "quiet", JSON.stringify(pill));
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
      await checkNumbers(s, d, row);
      s.check("the Take ended by itself", good.endedItself);
      s.check("the next button is Go again (the stepper up a rung) or Next", /Go again|Next/.test(good.text), linesFrom(good.text, /Go again|Next/, 1));
    });

    let slipped;
    await J.step("slipped-take-result", {
      press: "Go again; the guitarist slips the tune's first bar on every other round (±60 ms)",
      expect: "The note names the place: \"Bar 1 of the tune slipped on N of M rounds\" (or the pattern), the direction if measured, the bar strip marks the slipped bars, \"Loop the first bar\" is offered beside the tempo controls",
    }, async (s) => {
      slipped = await w.playTake(take.exercise, "slipped", { startRe: /^Go again/, bpmRe: /Go again/ });
      const row = w.takesSince(t0).at(-1);
      s.keep("take", AppWorld.takeSummary(row));
      s.check("the note names where it slipped", /slipped on \d+ of \d+ rounds|caught you on \d+ of \d+ rounds|Bar \d+: slipped/i.test(slipped.text),
        linesFrom(slipped.text, /slipped|caught you/i, 2));
      s.check("a loop of the place is offered", (await d.buttons()).some((b) => /Loop (the first bar|bar|bars)/.test(b)), (await d.buttons()).filter((b) => /Loop/.test(b)).join("; "));
      s.check("the target is called the pass mark, never \"the bar\"", !/(clears|meets|under|over) the bar\b/i.test(slipped.text));
      await checkNumbers(s, d, row);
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
      s.check("the Session is back on a ready or result screen", /Go again|Start take|Next/.test(text), linesFrom(text, /Go again|Start take|Next/, 1));
      s.keep("afterLine", linesFrom(text, /In the loop/i, 1));
      await checkNeck(s, d, w, "after Stop the loop (1 of 3)");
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
      const pill = await chipNow(d);
      s.keep("pillResult", pill);
      s.check("finding 18 (c): on the result of a heard Take the chip reads Listening", !!pill && pill.state !== "quiet", JSON.stringify(pill));
      s.check("the clean tempo did not move", w.cleanTempo(`${take.path.id}/${take.exercise.id}`) === clean);
      await checkNumbers(s, d, row);
      J.lastRow = row;
      // Finding 6 on the result: the evenness it prints is the store's (evennessOf).
      const ev = evennessOfRow(row);
      s.keep("evenness", { store: ev, onScreen: evennessOnPage(r.text) });
      if (ev !== null && evennessOnPage(r.text).length) s.check("finding 6: the result's evenness is the stored Take's", evennessOnPage(r.text).every((n) => n === ev), JSON.stringify(s.data.evenness));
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
      press: "Next (whatever moves the Session forward from here)",
      expect: "The Session's next block, or the end of the Session",
    }, async (s) => {
      const hit = await d.clickText(/^Finish the Session$/, { timeoutMs: 1500 }).catch(() => null);
      if (!hit) await clickNext(d);
      s.keep("pressed", hit ?? "Next");
      await w.settle();
      const pill = await chipNow(d);
      s.keep("pill", pill);
      s.check("finding 18 (c): the next screen after heard Takes reads Listening", !pill || pill.state !== "quiet", JSON.stringify(pill));
      if (await d.exec(`return document.querySelector('[data-testid="session-take"]')?.dataset.phase === 'ready'`).catch(() => false)) {
        await checkNeck(s, d, w, "after Move on (1 of 3)");
        J.mainMoveOn = 1;
      } else s.keep("neck", "no Take's ready screen after Move on (a timed block or the recap)");
    });

    await J.step("recap", {
      press: "Skip the remaining blocks (Next) and press Finish the Session",
      expect: "\"Session done\": what moved, when things come back, \"Did today's grades feel fair?\", \"Next session, N min\", Back to Today; no streak talk (DESIGN 6.1: never a streak)",
    }, async (s) => {
      const text = await finishSession(d, w);
      s.check("the recap is shown", /SESSION DONE/i.test(text), linesFrom(text, /Session done/i, 4));
      s.check("the recap asks whether today's grades felt fair", /Did today's grades feel fair\?/.test(text));
      const next = await d.waitText(/Next session, \d+ min/i, 5000).then(() => true, () => false);
      s.check("the recap offers the next Session", next, linesFrom(await d.text(), /Next session/i, 1));
      s.keep("streakShown", /Streak/i.test(text) ? linesFrom(text, /Streak/i, 2) : null);
      s.check("finding 7: no streak on the recap", !/streak/i.test(text), linesFrom(text, /streak/i, 2));
      // Finding 6: the recap's evenness is the last Take's, coloured as met only when it met the pass mark.
      const ev = evennessOfRow(J.lastRow);
      const rec = await d.exec(`const el = document.querySelector('[data-testid="session-recap-number"]'); return el ? { text: el.innerText.replace(/\\s+/g, ' '), met: el.querySelector('b')?.dataset.met !== undefined } : null`).catch(() => null);
      s.keep("recapNumber", { ...rec, store: ev });
      if (rec && /even/i.test(rec.text)) {
        s.check("finding 6: the recap's evenness is the stored Take's", evennessOnPage(rec.text).every((n) => n === ev), JSON.stringify(s.data.recapNumber));
        const mark = J.lastRow?.facts?.measures?.pass?.checks?.find((c) => c.metric === "timingEvenness");
        // score/pass.rs BarCheck: { metric, min, measured, held }; "held" is whether it met its pass mark.
        const met = mark ? (typeof mark.held === "boolean" ? mark.held : typeof mark.min === "number" && typeof mark.measured === "number" ? mark.measured >= mark.min : null) : null;
        if (met !== null) s.check("finding 6: the recap's number is in the pass colour only when it met the pass mark", rec.met === met, `coloured ${rec.met}, met ${met}`);
      }
    });

    await J.step("today-after", {
      press: "Back to Today",
      expect: "Today reflects what just happened (the line, the plan's reasons); nothing says \"first\"",
    }, async (s) => {
      await d.clickText(/^Back to Today$|^Done$/, { timeoutMs: 10000 });
      const text = await d.waitText(/How long have you got/, 20000).then(() => w.settle());
      s.check("Today is back", /How long have you got/.test(text));
      s.keep("top", text.split("\n").filter(Boolean).slice(0, 14).join(" / "));
      const ev = evennessOfRow(J.lastRow);
      s.keep("evenness", { store: ev, onScreen: evennessOnPage(text) });
      if (evennessOnPage(text).length) s.check("finding 6: Today's evenness is the stored Take's", evennessOnPage(text).every((n) => n === ev), JSON.stringify(s.data.evenness));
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
      // A clean tempo needs eight bars in a row at the pass mark; with none stored the screen must say so.
      s.check("Progress shows the clean tempo the store holds", clean ? new RegExp(`\\b${clean}\\b`).test(text) : /No clean tempo yet/i.test(text), `${clean}`);
      // r25: "No clean tempo yet: it needs 8 bars in a row at the pass mark, your best is N." N = the
      // longest stored pass.heldBars over this Exercise's passed Takes.
      const rows = w.takesSince(0).filter((r) => r.exercise_id === take.exercise.id && r.caught);
      const best = Math.max(0, ...rows.map((r) => (r.passed ? r.facts?.measures?.pass?.heldBars ?? 0 : 0)));
      const line = /No clean tempo yet[^.]*\./.exec(text)?.[0] ?? null;
      s.keep("cleanLine", { line, storeBest: best, rows: rows.map((r) => `${r.bpm}:${r.passed}:${r.facts?.measures?.pass?.heldBars}`) });
      const said = /your best is (\d+)/.exec(line ?? "");
      if (said) s.check("r25: \"your best is N\" is the stored Takes' longest held stretch", Number(said[1]) === best, `said ${said[1]}, store ${best}`);
      const ev = evennessOfRow(J.lastRow);
      s.keep("evenness", { store: ev, onScreen: evennessOnPage(text) });
      s.check("finding 6: Progress's evenness is the stored Take's (the same number as the result, the recap and Today)", evennessOnPage(text).length > 0 && evennessOnPage(text).every((n) => n === ev), JSON.stringify(s.data.evenness));
      s.check("finding 7: no streak on Progress", !/streak/i.test(text), linesFrom(text, /streak/i, 2));
      // Finding 22: this journey never uses a tool, so Tool runs lists nothing (a Session is not a Tool run).
      s.keep("toolRuns", linesFrom(text, /Tool runs/i, 4));
      s.check("finding 22: no Tool run from a Session", /Tool runs[\s\S]{0,300}Nothing here yet/i.test(text) || !/BPM · \d+|· \d+ BPM/.test(linesFrom(text, /Tool runs/i, 4)), linesFrom(text, /Tool runs/i, 4));
    });

    // Finding 5, twice more each way: the ready screen after "Stop the loop" and
    // after "Move on". A new Session from Today; a loop from the ready screen,
    // stopped; then a Take and Move on, until each way has been seen three times.
    J.neck = { loop: 1, moveOn: J.mainMoveOn ?? 0 };
    let round = 0;
    // A 15-minute Session from Today (two Takes or more, so Move on lands on a ready screen).
    const newSession = async () => {
      if (/SESSION DONE/i.test(await d.text())) await d.clickText(/^Back to Today$|^Done$/, { timeoutMs: 10000 });
      if (!(await d.exec(`return /How long have you got/.test(document.body.innerText)`))) await d.clickText(/^Today$/);
      await d.waitText(/How long have you got/, 15000);
      await d.clickText(/^15$/);
      await w.settle();
      await d.clickText(/^Start(\n|$)/);
      await inSession(d);
    };
    while ((J.neck.loop < 3 || J.neck.moveOn < 3) && round < 8 && !J.aborted) {
      round += 1;
      await J.step(`neck-session-${round}`, {
        press: "Back to a Take's ready screen: from the recap or Today, 15 minutes, Start; skip timed blocks",
        expect: "A Take's ready screen",
      }, async (s) => {
        if (!(await d.exec(`return !!document.querySelector('[data-testid="session-exit"]')`))) await newSession();
        let where = await nextTakeOrRecap(d, w);
        if (where === "recap" || where === "finish") {
          if (where === "finish") await finishSession(d, w);
          await newSession();
          where = await nextTakeOrRecap(d, w);
        }
        if (where !== "take") throw new Error(`no Take's ready screen (${where})`);
        J.here = await w.exerciseHere();
        s.keep("exercise", J.here ? J.here.exercise.title : null);
        // Finding 18 (d): a ready screen the guitarist has not played on yet in this Session (none in a new one).
        s.keep("pillBeforePlaying", await chipNow(d));
      });
      if (!J.here) {
        J.note(`neck round ${round}: the Exercise on screen is not one the guitarist knows; skipped it.`);
        await clickNext(d, 5000).catch(() => {});
        continue;
      }
      while (J.neck.loop < 3 && !J.aborted) {
        const k = J.neck.loop + 1;
        const ok = await J.step(`neck-after-loop-${k}`, {
          press: "Loop the first bar (if the ready screen has none: a Take that slips first, then its result's loop); let it go round; Stop the loop",
          expect: "Back on the ready screen; the neck in its slot, above the BEAT row, clear of Watch / Sound and the coach's note",
        }, async (s) => {
          const loopRe = /^Loop (the first bar|bar \d+|bars \d+ and \d+)$/;
          let hit = await d.clickText(loopRe, { timeoutMs: 3000 }).catch(() => null);
          if (!hit) {
            // A fresh ready screen offers no loop until a Take has slipped: play one that does.
            const r = await w.playTake(J.here.exercise, "slipped");
            s.keep("slippedFirst", linesFrom(r.text, /slipped|caught you|HELD/i, 2));
            hit = await d.clickText(loopRe, { timeoutMs: 8000 }).catch(() => null);
          }
          if (!hit) {
            s.keep("neck", "no loop button, even after a Take that slipped");
            J.neck.noLoop = true;
            return;
          }
          await d.waitText(/Stop the loop/i, 20000);
          await w.env.waitFor(async () => (await d.invoke("get_state").catch(() => null))?.isPlaying, "the loop to play", 15000).catch(() => {});
          await d.clickText(/^Stop the loop$/, { timeoutMs: 10000 });
          await w.settle();
          J.neck.loop = k;
          await checkNeck(s, d, w, `after Stop the loop (${k} of 3)`);
        });
        if (!ok || J.neck.noLoop) break;
      }
      J.neck.noLoop = false;
      if (J.neck.moveOn < 3 && !J.aborted && J.here) {
        const k = J.neck.moveOn + 1;
        await J.step(`neck-after-move-on-${k}`, {
          press: "Start take; the guitarist plays a good Take; Next",
          expect: "The next Take's ready screen; the neck in its slot, above the BEAT row, clear of Watch / Sound and the coach's note",
        }, async (s) => {
          // From the ready screen: a good Take, then Move on. If the screen is still a result
          // (the loop above returns to the ready screen), Go again plays it.
          const onReady = await d.exec(`return document.querySelector('[data-testid="session-take"]')?.dataset.phase === 'ready'`).catch(() => false);
          await w.playGood(J.here.exercise, { journey: J, tries: 2, again: !onReady });
          await clickNext(d);
          await w.settle();
          const ready = await d.exec(`return document.querySelector('[data-testid="session-take"]')?.dataset.phase === 'ready'`).catch(() => false);
          if (!ready) {
            s.keep("neck", "Move on led to a timed block or the recap, not a Take's ready screen");
            return;
          }
          J.neck.moveOn = k;
          J.here = await w.exerciseHere();
          await checkNeck(s, d, w, `after Move on (${k} of 3)`);
        });
      }
    }
    J.note(`Finding 5: the ready screen measured after Stop the loop ${J.neck.loop} time(s), after Move on ${J.neck.moveOn} time(s) (the first of each in the main flow).`);

    await J.step("close", { press: "Close the window", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
