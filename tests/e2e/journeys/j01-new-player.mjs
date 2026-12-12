// A brand-new player: a fresh profile, the wizard from its first screen to
// Today, then the first Session's offer and "What do you play?" where it
// applies (Today, with the practice reminder set; Settings → Coach).
import { AppWorld, linesFrom } from "./harness.mjs";
import { renderTake } from "../lib/player.mjs";
import { inSession, scrollToSection } from "./flows.mjs";

/** Set an <input> the way typing does, so React sees it. */
const setInput = (d, testid, value) =>
  d.exec(
    `const el = document.querySelector('[data-testid="${testid}"]'); if (!el) return false;
     const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
     set.call(el, arguments[0]); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
     return true;`,
    [value],
  );

/** Which wizard screen is up, from its heading. */
function wizardScreen(text) {
  const table = [
    ["welcome", /Set me up \(about two minutes\)/],
    ["instrument", /What do you play\?/],
    ["grading", /Should Yames listen to your playing and grade it\?/],
    ["input", /How will I hear you\?/],
    ["hear", /Hear it work/],
    ["coach", /Practice coach/],
    ["start", /Where do you start\?/],
    ["sound", /Sound & look/],
    ["hands", /Hands stay on the instrument/],
    ["ready", /You're ready/],
  ];
  return table.find(([, re]) => re.test(text))?.[0] ?? null;
}

export default {
  name: "new-player",
  title: "A brand-new player: the wizard, Today for the first time, the first Session's offer, \"What do you play?\"",
  covers: "wizard (welcome, instrument with nothing checked, grading, input skipped, coach Off, where to start, sound & look, keys, ready); Today's first line; Settings → Coach reminder and the instrument question there; Today's instrument question, its receipt, Undo, Not now; the first Session's ready screen",
  minutes: 5,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w) {
    let d;
    await J.step("first-launch", {
      press: "Launch on an empty profile (nothing seeded)",
      expect: "The wizard's welcome: \"Set me up (about two minutes)\" and \"Just the metronome\"; nothing else on top (no \"What's new\" for a new install)",
    }, async (s) => {
      d = await w.launch();
      const text = await w.settle();
      s.check("the wizard opens by itself", /Set me up/.test(text));
      s.check("no \"What's new\" over a first install", !/What's new in/.test(text), linesFrom(text, /What's new/, 2));
    });

    await J.step("welcome-set-me-up", { press: "Set me up (about two minutes)", expect: "Step 1: \"What do you play?\": Electric Guitar, Acoustic Guitar, Bass; none checked" }, async (s) => {
      // A real pointer click (WebDriver's Element Click), so focus rings behave as for a mouse.
      await d.clickTextNative(/^Set me up/, { timeoutMs: 5000 }).catch(async (e) => {
        J.note(`A pointer click (WebDriver Element Click) could not press "Set me up" (${e.message.split("\n")[0]}); pressed by script instead, so the focus-ring check below is not a mouse's.`);
        await d.clickText(/^Set me up/);
      });
      const text = await d.waitText(/What do you play\?/, 15000).then(() => w.settle());
      s.check("the first step asks what you play", /What do you play\?/.test(text));
      const cards = await d.exec(`return [...document.querySelectorAll('.onboarding-instrument button[aria-pressed]')].filter((r) => r.getBoundingClientRect().width > 0)
        .map((r) => ({ label: (r.getAttribute('aria-label') || r.innerText || '').trim().split('\\n')[0], pressed: r.getAttribute('aria-pressed') }))`);
      s.keep("cards", cards);
      s.check("three cards: Electric Guitar, Acoustic Guitar, Bass", ["Electric", "Acoustic", "Bass"].every((n) => cards.some((c) => c.label.includes(n))), cards.map((c) => c.label).join(", "));
      s.check("none is checked", cards.length > 0 && cards.every((c) => c.pressed !== "true"), cards.map((c) => `${c.label}=${c.pressed}`).join(", "));
      const focus = await d.exec(`const a = document.activeElement; return a ? { text: (a.innerText || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 40), visible: a.matches(':focus-visible') } : null`);
      s.keep("focus", focus);
      s.check("opened with the mouse, no card shows a focus ring", !(focus?.visible && /Guitar|Bass/.test(focus.text)), JSON.stringify(focus));
    });

    await J.step("instrument-next-unchecked", { press: "Next, with nothing checked", expect: "It moves on; nothing calls the fallback a choice" }, async (s) => {
      await d.clickText(/^Next$/);
      const text = await w.settle();
      s.check("Next moved on with nothing checked", !/What do you play\?/.test(text), linesFrom(text, /Step \d+ of/, 2));
    });

    // Walk the rest of the wizard, one screen at a time, whatever its order.
    const seen = [];
    for (let i = 0; i < 12; i++) {
      const text = await w.settle();
      const screen = wizardScreen(text);
      if (!screen || seen.includes(screen) && screen !== "ready") break;
      seen.push(screen);
      if (screen === "grading") {
        const nextDisabled = () => d.exec(`const b = [...document.querySelectorAll('button')].find((x) => x.innerText.trim() === 'Next'); return b ? (b.disabled || b.getAttribute('aria-disabled') === 'true') : null`);
        await J.step("wizard-grading", { press: "Read; then \"Yes, grade my playing\"", expect: "Neither answer chosen at first; Next waits for one. Yes opens \"How will I hear you?\" in the same step" }, async (s) => {
          s.check("Next waits until an answer is chosen", (await nextDisabled()) === true);
          await s.shot("before");
          await d.clickTextNative(/^Yes, grade my playing/, { timeoutMs: 5000 }).catch(() => d.clickText(/^Yes, grade my playing/));
          await d.waitText(/How will I hear you\?/, 10000);
          s.keep("nextAfterYes", { disabled: await nextDisabled() });
        });
        await J.step("wizard-input-heard", {
          press: "Play a few notes into the input (the virtual guitar, 3 s)",
          expect: "The meter moves; \"Got it. Yames can hear you.\"; Next is enabled",
        }, async (s) => {
          const playing = w.player.noodle(4);
          const heard = await d.waitText(/Got it\. Yames can hear you\./, 20000).then(() => true, () => false);
          await s.shot("meter");
          await playing;
          s.check("the wizard hears the guitar", heard);
          s.check("Next is enabled once heard", (await nextDisabled()) === false);
          if (heard) await d.clickText(/^Next$/);
          else await d.clickText(/^Skip, I'll set this up later$/);
        });
        seen.push("input");
      } else if (screen === "input") {
        await J.step("wizard-input", { press: "Read; then \"Skip, I'll set this up later\"", expect: "Microphone / Direct input, the device list, a meter; a way to skip" }, async (s) => {
          await s.shot("before");
          const t = await d.text();
          s.keep("devices", linesFrom(t, /Input device/i, 3));
          await d.clickText(/^Skip, I'll set this up later$|^Skip$/);
        });
      } else if (screen === "hear") {
        await J.step("wizard-hear-it-work", {
          press: "Start; the guitarist plays one note on each of the eight beats after the count-in",
          expect: "\"Starting in 4…\", \"Beat n of 8\", \"Scoring…\", then the eight beats as dots: what was heard, nothing invented",
        }, async (s) => {
          await s.shot("before");
          const notes = [0, 960, 1920, 2880].map((tick) => ({ tick, midi: 52, dur: 480 }));
          const take = renderTake({ bpm: 90, notes, barTicks: 3840, exerciseBars: 1, bars: 2, style: "good", seed: 3 });
          const playing = w.player.playOnCountIn(take).catch((e) => ({ error: e.message }));
          await d.clickText(/^Start$/);
          const heard = await playing;
          s.keep("player", { clicksHeard: heard?.clicksHeard, endedBy: heard?.endedBy, error: heard?.error });
          const t = await d.waitText(/Your eight beats|Didn't hear anything|Try again/, 30000).then(() => w.settle());
          s.check("the result shows the beats heard", !/Didn't hear anything/.test(t), linesFrom(t, /Hear it work/, 6));
          await s.shot("result");
          await d.clickText(/^Next$/, { timeoutMs: 5000 }).catch(() => d.clickText(/^Skip$/));
        });
      } else if (screen === "coach") {
        await J.step("wizard-coach", {
          press: "Read; Off; Next",
          expect: "Off / Standard model / Studio model; Off says \"No download. The coach answers from your Takes and Paths.\"; the line on what a model adds",
        }, async (s) => {
          const t = await d.text();
          await s.shot("before");
          s.check("Off says what it gives", /No download\. The coach answers from your Takes and Paths\./.test(t));
          s.check("the step says what a model really adds", /A Session's notes and Ask's answers stay the app's own/.test(t));
          s.keep("tiers", linesFrom(t, /Standard model/, 4));
          await d.clickText(/^Off/);
          await d.clickText(/^Next$/);
        });
      } else if (screen === "ready") {
        await J.step("wizard-ready", { press: "Read the summary", expect: "\"You're ready\": Path, Instrument (\"Not chosen yet\"), sound, theme, control, input (\"Not set up\"), grading; Start my Session" }, async (s) => {
          const t = await d.text();
          s.check("the summary does not call the fallback instrument a choice", /Not chosen yet/.test(t) || !/Electric guitar/i.test(linesFrom(t, /Instrument/, 2)), linesFrom(t, /Instrument/, 2));
          s.check("grading reads as chosen", /Grades my playing/.test(t), linesFrom(t, /Grading/, 2));
        });
        break;
      } else {
        await J.step(`wizard-${screen}`, { press: "Read; Next (or Skip where there is no Next)", expect: "The wizard's next step" }, async (s) => {
          await s.shot("before");
          await d.clickText(/^Next$/, { timeoutMs: 3000 }).catch(() => d.clickText(/^Skip$/, { timeoutMs: 3000 }));
        });
      }
    }

    await J.step("today-first", {
      press: "Start my Session (it starts the first Session: w3-setup D), then leave it",
      expect: "The first Session opens; leaving it, Today: \"Your first session\", the line \"Your first Session finds where you start. Nothing to prepare.\", the minutes, the plan (\"Find your level\"); no \"What do you play?\" yet (it needs the reminder)",
    }, async (s) => {
      await d.clickText(/^Start my Session$/);
      await inSession(d);
      s.check("the first Session opened from the wizard", true);
      await d.leaveSession();
      const text = await d.waitText(/How long have you got/, 30000).then(() => w.settle());
      s.check("Today says it is the first session", /first session/i.test(text), linesFrom(text, /first session/i, 2));
      s.check("the line says what the first Session does", /Your first Session finds where you start/i.test(text), linesFrom(text, /finds where you start/i, 1));
      s.keep("settings", w.settings());
    });

    await J.step("settings-coach", {
      press: "Settings (rail), the Practice Coach tab",
      expect: "Suggestions On / Only when I ask; Practice reminder Off / On; Coach model Off / Standard / Studio; no \"What do you play?\" while the reminder is Off",
    }, async (s) => {
      await d.clickText(/^Settings$/);
      await w.settle();
      s.keep("section", await scrollToSection(d, /^Practice Coach$/i));
      const text = await w.settle();
      s.check("the reminder row is there", /Practice reminder/.test(text));
      s.check("Suggestions: On / Only when I ask", /Only when I ask/i.test(text));
      s.check("the model choice is there", /Coach model/.test(text));
    });

    await J.step("settings-reminder-on", {
      press: "Practice reminder: On; set the time to 00:01 (already past today)",
      expect: "The time and seven day buttons; with no instrument ever picked, \"What do you play?\" with Electric Guitar, Acoustic Guitar, Bass and no \"Not now\"",
    }, async (s) => {
      await d.clickTestId("coach-reminder-on");
      await d.waitFor(`return !!document.querySelector('[data-testid="coach-reminder-time"]')`, 5000);
      s.check("the time could be set", await setInput(d, "coach-reminder-time", "00:01"));
      const text = await w.settle();
      s.check("Settings asks what you play", /What do you play\?/.test(text), linesFrom(text, /What do you play/, 4));
      s.check("no \"Not now\" in Settings", !linesFrom(text, /What do you play/, 6).includes("Not now"));
      s.keep("reminder", w.settings()["coach.reminder"] ?? Object.fromEntries(Object.entries(w.settings()).filter(([k]) => /remind/i.test(k))));
    });

    await J.step("today-with-reminder", {
      press: "Today (rail)",
      expect: "\"Your reminder: practice at 12:01 AM.\" and under it \"What do you play?\" with the three answers and a quieter \"Not now\"",
    }, async (s) => {
      await d.clickText(/^Today$/);
      const text = await d.waitText(/How long have you got/, 15000).then(() => w.settle());
      s.check("Today mentions the reminder", /Your reminder:/.test(text), linesFrom(text, /Your reminder/, 1));
      s.check("Today asks what you play", /What do you play\?/.test(text), linesFrom(text, /What do you play/, 5));
    });

    await J.step("today-pick-bass", {
      press: "Bass",
      expect: "\"Saved: bass. The tools listen for a bass; …\" with Undo; the reminder line names bass",
    }, async (s) => {
      await d.clickText(/^Bass$/);
      const text = await d.waitText(/Saved: bass/, 10000).then(() => w.settle());
      s.check("the receipt says what changes", /Saved: bass\./.test(text), linesFrom(text, /Saved: bass/, 1));
      s.check("Undo is offered", (await d.buttons()).some((b) => /Undo/.test(b)));
      s.check("the reminder now names bass", /Your reminder: bass at/.test(text), linesFrom(text, /Your reminder/, 1));
      s.keep("instrument", w.settings().instrument);
    });

    await J.step("today-undo", { press: "Undo", expect: "The question is back; the instrument is not stored as chosen" }, async (s) => {
      await d.clickText(/^Undo$/);
      const text = await w.settle();
      s.check("the question is back", /What do you play\?/.test(text));
      s.keep("instrument", w.settings().instrument ?? null);
    });

    await J.step("today-not-now", {
      press: "Not now",
      expect: "\"Not asked here for seven days, then once more. Settings → Coach → Practice reminder asks it too.\" with Undo",
    }, async (s) => {
      await d.clickIn(/What do you play\?/, /^Not now$/);
      const text = await w.settle();
      s.check("the Not now receipt", /Not asked here for seven days/.test(text), linesFrom(text, /Not asked here/, 1));
    });

    await J.step("first-session-offer", {
      press: "5 minutes; read the plan",
      expect: "The plan's first row is \"Find your level\" on the first Path's first Exercise; Start",
    }, async (s) => {
      await d.clickText(/^5$/);
      const text = await w.settle();
      s.check("the plan places a new player", /Find your level/i.test(text), linesFrom(text, /What's in it/i, 6));
    });

    await J.step("first-session-ready", {
      press: "Start",
      expect: "The placement's ready screen: \"New here? A short climb…\", the honest line about what the coach can hear, \"Start take\" with the tempo on the stepper",
    }, async (s) => {
      await d.clickText(/^Start(\n|$)/);
      await inSession(d);
      const text = await d.waitText(/Start take|Just play/, 30000).then(() => w.settle());
      s.check("the climb is explained", /short climb|Find your level/i.test(text), linesFrom(text, /climb|Find your level/i, 2));
      s.check("the coach says what it can hear", /listening for|can't hear/i.test(text), linesFrom(text, /listening for|can't hear/i, 1));
    });

    await J.step("leave", { press: "Exit; Close", expect: "Back on Today; the app closes" }, async () => {
      await d.leaveSession();
      await d.waitText(/How long have you got/, 15000);
      await w.quit();
    });
  },
};
