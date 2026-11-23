// Ask with no model (the selector on Off): opened from Today, Paths, the
// Metronome and a Session; typed commands that act, each receipt and its
// Undo; fact cards; questions it cannot answer; the way back; and that a
// typed change waits for a press.
import { AppWorld, linesFrom } from "./harness.mjs";
import { Driver } from "../lib/webdriver.mjs";
import { askOpen, askThread, askType, clickInAsk, closeAsk, inSession, nextTakeOrRecap, openAsk, openTool, placementYesterday } from "./flows.mjs";

const engineBpm = async (d) => Math.round((await d.invoke("get_state").catch(() => ({}))).bpm ?? NaN);

export default {
  name: "ask-off",
  title: "Ask with no model: from four screens, typed commands, receipts and Undo, fact cards, what it cannot answer",
  covers: "Ask from Today, Paths, the Metronome and a Session; open paths / Back to Today; start today; chip Slower (acts, Undo); typed slower (offer, Not now); 80; am I improving; what changed; what is a loop?; no grading please; play some music; an out-of-scope question; Ask during a Take; where did I slip after a Take; the footer's model button",
  minutes: 8,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w) {
    w.seedReturning();
    w.size = [1280, 960];
    await placementYesterday(J, w);
    const d = await w.launch({ ready: /How long have you got/ });
    await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});

    await J.step("today-open-ask", {
      press: "Today; \"Ask the coach\" at the foot of the left rail",
      expect: "Ask opens as a dock beside Today (1280 px wide): \"What do you want to know?\", up to four chips for this screen, the input, and at the foot \"Coach model: Off\"",
    }, async (s) => {
      await openAsk(d);
      const text = await w.settle();
      s.check("the empty state asks what you want to know", /What do you want to know\?/.test(text));
      const chips = await d.exec(`return [...document.querySelectorAll('[data-testid="ask-panel"] button')].map((b) => b.innerText.trim()).filter(Boolean)`);
      s.keep("panelButtons", chips);
      const selector = await d.exec(`const b = document.querySelector('[data-testid="ask-panel"] button[aria-haspopup="menu"]'); return b ? { text: b.innerText.trim(), label: b.getAttribute('aria-label') } : null`);
      s.keep("selector", selector);
      s.check("the foot names the model choice (TEST-TOMORROW §5: \"Coach model: Off, off\")", /Coach model/i.test(selector?.text ?? "") , JSON.stringify(selector));
      const where = await d.exec(`const p = document.querySelector('[data-testid="ask-panel"]'); const r = p.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width), role: p.getAttribute('role') }`);
      s.keep("panel", where);
      s.check("the panel is 380 px wide (DESIGN 3.2)", Math.abs(where.w - 380) <= 4, `${where.w} px`);
    });

    await J.step("today-type-open-paths", {
      press: "Type \"open paths\", Send",
      expect: "Paths opens; the thread says \"Opened Paths\" with \"Back to Today\"",
    }, async (s) => {
      const said = await askType(d, w, "open paths");
      s.keep("thread", said);
      const page = await d.text();
      s.check("Paths is on screen", /Paths/.test(page) && !/How long have you got/.test(page));
      s.check("the receipt says what happened", /Opened Paths/.test(said), said.slice(0, 200));
      s.check("the way back names the screen typed on", (await d.buttons()).some((b) => /Back to Today/.test(b)));
    });

    await J.step("paths-ask-chips", {
      press: "Look at Ask on Paths (it stays open)",
      expect: "The context line now says Paths; a divider in the thread; chips for this screen",
    }, async (s) => {
      const text = await w.settle();
      s.keep("context", await d.exec(`return document.querySelector('[data-testid="ask-context"]')?.innerText ?? null`));
      s.check("Ask is still open", await askOpen(d));
      s.keep("thread", (await askThread(d)).slice(-300));
      s.keep("top", linesFrom(text, /Paths/, 4));
    });

    await J.step("back-to-today", { press: "Back to Today", expect: "Today again; the receipt shows it was undone" }, async (s) => {
      await d.clickText(/^Back to Today$/);
      const text = await d.waitText(/How long have you got/, 10000).then(() => w.settle());
      s.check("Today is back", /How long have you got/.test(text));
      s.keep("thread", (await askThread(d)).slice(-200));
    });

    await J.step("today-type-start-today", {
      press: "Type \"start today\", Send",
      expect: "An offer, not an action: \"Start today's N minutes: …\" with a Start button and \"Not now\"; nothing starts until pressed",
    }, async (s) => {
      const said = await askType(d, w, "start today");
      s.keep("thread", said);
      const inSessionNow = await d.exec(`return !!document.querySelector('[data-testid="session-exit"]')`);
      s.check("typing did not start the Session", !inSessionNow);
      s.check("an offer with a button", await d.exec(`return !!document.querySelector('[data-testid="ask-proposal"]')`), said.slice(0, 200));
      // Finding 13: "1 part", never "1 parts" (the offer, and Today's plan head beside it).
      const page = await d.text();
      s.check("finding 13: no \"1 parts\" (the offer or Today)", !/\b1 parts\b/i.test(said) && !/\b1 parts\b/i.test(page), linesFrom(said, /part/i, 1));
    });

    await J.step("today-not-now", { press: "Not now", expect: "\"Not now: nothing was changed.\"" }, async (s) => {
      await d.clickTestId("ask-proposal-not-now");
      const t = await w.settle();
      s.check("the offer says nothing changed", /Not now: nothing was changed\./.test(t));
    });

    await J.step("today-am-i-improving", {
      press: "Type \"am I improving\", Send",
      expect: "A fact card from the stored Takes, marked \"Measured\"; with one Take it says how many it has to go on",
    }, async (s) => {
      const said = await askType(d, w, "am I improving");
      s.keep("thread", said);
      // Finding 11 was judged not a defect: the cards read the Exercise on screen, and Today has
      // none. Here the honest line is expected; the cards are asked in the Session below.
      s.keep("card", await d.exec(`return document.querySelectorAll('[data-testid="ask-card"]').length > 0`));
      s.check("a card, or an honest line saying what it lacks", s.data.card || /Nothing in your Takes|no ready answer|not enough|only one|one Take/i.test(said), said.slice(0, 300));
    });

    await J.step("today-what-changed", { press: "Type \"what changed\", Send", expect: "A fact card about the last Take against the one before, or an honest \"not enough\"" }, async (s) => {
      const said = await askType(d, w, "what changed");
      s.keep("thread", said);
      s.check("an answer came", said.length > "what changed".length + 5, said.slice(0, 300));
    });

    await J.step("today-what-is-a-loop", {
      press: "Type \"what is a loop?\", Send",
      expect: "\"A loop plays a bar or two of the Exercise round and round, slowly, until you stop it. Nothing in a loop is graded or kept.\"",
    }, async (s) => {
      const said = await askType(d, w, "what is a loop?");
      s.keep("thread", said);
      s.check("the app's help answers", /A loop plays a bar or two/.test(said), said.slice(0, 300));
    });

    await J.step("today-no-grading", {
      press: "Type \"no grading please\", Send",
      expect: "\"That one is yours. The coach never changes whether you're graded. …\" with \"Show me in Settings\"",
    }, async (s) => {
      const said = await askType(d, w, "no grading please");
      s.keep("thread", said);
      s.check("the coach says it is the player's", /That one is yours/.test(said), said.slice(0, 300));
      s.check("Show me in Settings is offered", (await d.buttons()).some((b) => /Show me in Settings/.test(b)));
      // Finding 16: the app's own answers carry one label (the loop's answer said "Worked out by the app", this one "The app").
      s.check("finding 16: no bare \"The app\" source label", !said.split("\n").some((l) => l.trim() === "The app"), said.slice(0, 300));
      s.keep("grading", w.settings()["session.grading"]);
    });

    await J.step("today-play-some-music", {
      press: "Type \"play some music\", Send",
      expect: "No exercise starts: \"Nothing in your Takes, your Paths or the app's help answers that.\" (TEST-TOMORROW §4)",
    }, async (s) => {
      const said = await askType(d, w, "play some music");
      s.keep("thread", said);
      const st = await d.invoke("get_state").catch(() => ({}));
      s.check("nothing plays", !st.isPlaying);
      s.check("it says it has nothing", /Nothing in your Takes|no ready answer|nothing for that/i.test(said), said.slice(0, 300));
    });

    await J.step("today-out-of-scope", {
      press: "Type \"how do i memorise a speech\", Send",
      expect: "Rightly nothing: an honest \"nothing for that\" line, no card",
    }, async (s) => {
      const said = await askType(d, w, "how do i memorise a speech");
      s.keep("thread", said);
      s.check("no card for an out-of-scope question", !/General advice/i.test(said), said.slice(0, 300));
    });

    await J.step("today-buzz", {
      press: "Type \"my barre chord buzzes on the b and high e, f shape\", Send",
      expect: "With no model: the honest nothing line, never a passage from the Path search (finding 1)",
    }, async (s) => {
      const said = await askType(d, w, "my barre chord buzzes on the b and high e, f shape");
      s.keep("thread", said);
      s.check("finding 1: no Path-search passage for a symptom question", !/nearest passage/i.test(said), said.slice(0, 300));
      s.check("the nothing line", /Nothing in your Takes, your Paths or the app's help answers that\./.test(said), said.slice(0, 300));
    });

    await J.step("metronome-open", {
      press: "Close Ask; Tools (rail) → Metronome; open Ask",
      expect: "Ask on the Metronome: its chips (Slower, Faster, …); the click is not playing",
    }, async (s) => {
      await closeAsk(d);
      await openTool(d, w, "Metronome");
      await openAsk(d);
      const chips = await d.exec(`return [...document.querySelectorAll('[data-testid="ask-panel"] button')].map((b) => b.innerText.trim()).filter(Boolean)`);
      s.keep("panelButtons", chips);
      s.check("a Slower chip", chips.includes("Slower"), chips.join(", "));
      J.bpm0 = await engineBpm(d);
      s.keep("engineBpm", J.bpm0);
    });

    await J.step("metronome-chip-slower", {
      press: "Press the chip \"Slower\"",
      expect: "It changes at once: \"Tempo 120 → … BPM\" with \"Undo\" (10 s)",
    }, async (s) => {
      await clickInAsk(d, /^Slower$/);
      await d.waitFor(`return !!document.querySelector('[data-testid="ask-receipt"]')`, 5000);
      const t = await askThread(d);
      const now = await engineBpm(d);
      s.keep("engineBpm", now);
      s.check("the tempo changed at once", now < J.bpm0, `${J.bpm0} -> ${now}`);
      s.check("the receipt names the change", new RegExp(`Tempo ${J.bpm0} → ${now} BPM`).test(t), linesFrom(t, /Tempo/, 1));
      s.check("Undo is offered", await d.exec(`return !!document.querySelector('[data-testid="ask-undo"]')`));
    });

    await J.step("metronome-undo", { press: "Undo", expect: "The tempo is back; the receipt says it was undone" }, async (s) => {
      await d.clickTestId("ask-undo");
      await d.waitFor(`return !!document.querySelector('[data-testid="ask-undone"]')`, 5000);
      const now = await engineBpm(d);
      s.check("the tempo is back", now === J.bpm0, `${now}`);
      s.keep("thread", (await askThread(d)).slice(-200));
    });

    await J.step("metronome-type-slower", {
      press: "Type \"slower\", Send",
      expect: "An offer, not an action: \"Slower: 120 → … BPM\" with \"Set the tempo\" and \"Not now\"; the tempo has not moved",
    }, async (s) => {
      const said = await askType(d, w, "slower");
      s.keep("thread", said);
      s.check("typing did not change the tempo", (await engineBpm(d)) === J.bpm0);
      s.check("the offer names the change", /Slower: \d+ → \d+ BPM/.test(said), said.slice(0, 200));
      s.check("its button says what it does", (await d.buttons()).some((b) => /Set the tempo/.test(b)));
    });

    await J.step("metronome-not-now", { press: "Not now", expect: "\"Not now: nothing was changed.\"; the tempo has not moved" }, async (s) => {
      await d.clickTestId("ask-proposal-not-now");
      const t = await askThread(d);
      s.check("nothing changed", /Not now: nothing was changed\./.test(t) && (await engineBpm(d)) === J.bpm0);
    });

    await J.step("metronome-type-80", {
      press: "Type \"80\", Send; then the offer's button",
      expect: "\"Tempo 120 → 80 BPM\" offered; pressed, the tempo is 80, with a receipt and Undo",
    }, async (s) => {
      const said = await askType(d, w, "80");
      s.keep("offer", said);
      s.check("typing 80 did not set it yet", (await engineBpm(d)) === J.bpm0);
      await s.shot("offer");
      await d.clickTestId("ask-proposal-go");
      await d.waitFor(`return !!document.querySelector('[data-testid="ask-receipt"]')`, 5000);
      s.check("pressed, the tempo is 80", (await engineBpm(d)) === 80, `${await engineBpm(d)}`);
      s.check("Undo is offered", await d.exec(`return !!document.querySelector('[data-testid="ask-undo"]')`));
    });

    await J.step("session-ask-ready", {
      press: "Close Ask; Today; Start; on the Take's ready screen press the bar's \"Ask\"",
      expect: "Ask as a drawer over the picture, never over the controls; its context is the Session (\"ready for Take 1\"); chips for the Exercise",
    }, async (s) => {
      await closeAsk(d);
      await d.clickText(/^Today$/);
      await d.waitText(/How long have you got/, 10000);
      await d.clickText(/^Start(\n|$)/);
      await inSession(d);
      const where = await nextTakeOrRecap(d, w);
      if (where !== "take") throw new Error(`no Take to stand before (${where})`);
      J.take = await w.exerciseHere();
      await openAsk(d);
      await w.settle();
      s.keep("context", await d.exec(`return document.querySelector('[data-testid="ask-context"]')?.innerText ?? null`));
      const cover = await d.exec(`const p = document.querySelector('[data-testid="ask-panel"]').getBoundingClientRect();
        const big = document.querySelector('[data-testid="session-big"]')?.getBoundingClientRect();
        const exit = document.querySelector('[data-testid="session-exit"]')?.getBoundingClientRect();
        const over = (r) => r && !(r.right <= p.left || r.left >= p.right || r.bottom <= p.top || r.top >= p.bottom);
        return { panel: [Math.round(p.left), Math.round(p.width)], bigCovered: over(big), exitCovered: over(exit) }`);
      s.keep("cover", cover);
      s.check("the drawer covers neither the big button nor Exit (DESIGN 3.3)", !cover.bigCovered && !cover.exitCovered, JSON.stringify(cover));
    });

    await J.step("session-type-loop", {
      press: "Type \"loop bars 1 to 2\", Send",
      expect: "\"Loop bars 1 to 2 at … BPM, until you stop it\" with \"Loop it\"; nothing plays yet",
    }, async (s) => {
      const said = await askType(d, w, "loop bars 1 to 2");
      s.keep("thread", said);
      s.check("an offer to loop", /Loop bars? 1/.test(said), said.slice(0, 200));
      s.check("nothing plays until pressed", !(await d.invoke("get_state").catch(() => ({}))).isPlaying);
      await d.clickTestId("ask-proposal-not-now").catch(() => {});
      await closeAsk(d);
    });

    await J.step("session-ask-during-take", {
      press: "Start take; while it runs press \"Ask\" (the bar's button, or the ? key)",
      expect: "During a Take: no panel; one static label \"Ask opens after this Take\"; after the Take, the result",
    }, async (s) => {
      const t0 = Date.now() - 1000;
      const r = await w.playTake(J.take.exercise, "good", {
        during: async () => {
          await d.waitFor(`return document.querySelector('[data-testid="session-take"]')?.dataset.phase === 'playing'`, 15000);
          const hit = await d.clickText(/^Ask$/, { timeoutMs: 1500 }).catch(() => null);
          // No Ask in the bar while a Take runs (DESIGN 3.4): the player presses the Ask key,
          // Shift+? (Settings → Hotkeys), as a real chord: Shift held, then "?".
          if (!hit) {
            await d.exec(`document.activeElement?.blur?.(); return true;`);
            await d.pressChord([Driver.SHIFT, "?"]);
          }
          await d.waitFor(`return /Ask opens after this Take/.test(document.body.innerText)`, 3000);
          s.keep("duringTake", { label: await d.exec(`return /Ask opens after this Take/.test(document.body.innerText)`), panel: await askOpen(d) });
          await s.shot("during-take");
        },
      });
      s.keep("take", AppWorld.takeSummary(w.takesSince(t0).at(-1)));
      s.check("no panel opened during the Take", s.data.duringTake?.panel === false, JSON.stringify(s.data.duringTake));
      s.check("the bar said Ask opens after this Take", s.data.duringTake?.label === true);
      s.keep("afterTake", { panelOpen: await askOpen(d), result: linesFrom(r.text, /TAKE \d/, 3) });
    });

    await J.step("session-where-did-i-slip", {
      press: "Ask (open it if it is not); type \"where did I slip\", Send",
      expect: "A card from the Take just played, marked \"Measured: the app read this off your own Takes.\"",
    }, async (s) => {
      await openAsk(d);
      const said = await askType(d, w, "where did I slip");
      s.keep("thread", said);
      s.check("a card answers from the Take", await d.exec(`return document.querySelectorAll('[data-testid="ask-card"]').length > 0`), said.slice(0, 300));
      s.check("it says where it comes from", /Measured/i.test(said), linesFrom(said, /Measured/i, 1));
    });

    // Finding 11, asked where the fact cards can answer: a Session screen with an
    // Exercise on it and at least two Takes of it (yesterday's placement, the Take above).
    for (const [slug, q] of [["session-am-i-improving", "am I improving"], ["session-what-changed", "what changed"]]) {
      await J.step(slug, {
        press: `Type "${q}", Send (on the result of the Exercise's second Take)`,
        expect: "A fact card from the stored Takes of this Exercise, marked \"Measured\"",
      }, async (s) => {
        const takes = w.rows("SELECT COUNT(*) AS n FROM path_takes WHERE exercise_id = ?", J.take.exercise.id)[0]?.n ?? 0;
        s.keep("takesOfThisExercise", takes);
        const count = () => d.exec(`return document.querySelectorAll('[data-testid="ask-card"]').length`);
        const before = await count();
        const said = await askType(d, w, q);
        s.keep("thread", said);
        s.check(`at least two Takes of ${J.take.exercise.title} are stored`, takes >= 2, `${takes}`);
        s.check("a new fact card answers", (await count()) > before && !/Nothing in your Takes|no ready answer/i.test(said), said.slice(0, 300));
      });
    }

    await J.step("session-leave", { press: "Close Ask; Exit (Leave)", expect: "Back on Today" }, async () => {
      await closeAsk(d);
      await d.leaveSession();
      await d.waitText(/How long have you got/, 15000);
    });

    await J.step("close", { press: "Close", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
