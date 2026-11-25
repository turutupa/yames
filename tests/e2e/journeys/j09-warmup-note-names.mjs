import { readFileSync } from "node:fs";
import { askType, clickInAsk, closeAsk, openAsk } from "./flows.mjs";

const key = "coach.warmupNoteNames";
const preferenceRequest = "Could you please show me note names in fixed-do for my guitar warm-ups?";
const scaleRequest = "Give me the first three notes of a C-major warm-up.";
const today = /How long have you got/;
const answerSelector = '[data-testid="ask-warmup-scale-notes"]';
const openingSelector = '[data-testid="warmup-opening-notes"]';
const release = JSON.parse(readFileSync(new URL("../../../src-tauri/tauri.conf.json", import.meta.url), "utf8")).version;

async function verifyScale(s, w, d, expected) {
  await openAsk(d);
  await askType(d, w, scaleRequest);
  const shown = await d.exec("return document.querySelectorAll(arguments[0]).item(0)?.innerText.trim() ?? null", [answerSelector]);
  s.check(`Ask answers with ${expected}`, shown === expected, shown);
}

async function startWarmup(d) {
  await d.clickText(/^10$/, { selector: '[data-testid="today"] button' });
  const planned = await d.waitFor(`return !!document.querySelector('[data-testid="today-plan"] [data-role="warmUp"][data-first]')`);
  if (!planned) throw new Error("The ten-minute Today plan did not start with a warm-up");
  await d.clickTestId("today-start");
  await d.waitText(/Start warm-up/);
  const loaded = await d.waitFor(`return !!document.querySelector('[data-testid="session-timed"][data-kind="metronome"][data-phase="timedReady"][data-view]')`);
  if (!loaded) throw new Error("The warm-up never loaded its playable pattern");
}

// Observe the receipt and return directly to the reader of settings.json.
// A delayed poll or a screenshot here could conceal a missing explicit store flush.
async function remember(d) {
  return d.execAsync(`
    const done = arguments[arguments.length - 1];
    const thread = document.querySelector('[data-testid="ask-thread"]');
    const button = Array.from(thread.querySelectorAll('button')).find(b => b.innerText.trim() === 'Remember this for my warm-ups' && !b.disabled);
    if (!button) return done(false);
    const observer = new MutationObserver(() => {
      if (!Array.from(thread.querySelectorAll('[role="status"]')).some(el => el.innerText === 'I’ll use fixed-do note names in your warm-ups.')) return;
      clearTimeout(timer);
      observer.disconnect();
      done(true);
    });
    const timer = setTimeout(() => { observer.disconnect(); done(false); }, 8000);
    observer.observe(thread, { childList: true, subtree: true, characterData: true });
    button.click();`);
}

export default {
  name: "warmup-note-names",
  title: "Ask remembers fixed-do note names for warm-ups until the player removes the preference",
  covers: "Offer, Skip, explicit save, native settings on disk, cold launches, C-major answers, a real Today warm-up and Notebook removal",
  minutes: 2,
  async run(J, w) {
    w.seedReturning({ language: "en", "whatsNew.seenVersion": release });
    w.size = [1280, 960];
    let d = await w.launch({ ready: today });

    async function relaunch(s) {
      const oldSession = d.id;
      const oldWorld = await d.exec("return performance.timeOrigin");
      await w.quit();
      d = await w.launch({ ready: today });
      s.check("A fresh app opened in the same profile", d.id !== oldSession && (await d.exec("return performance.timeOrigin")) > oldWorld);
    }

    await J.step("offer-and-skip", {
      press: "Ask for fixed-do warm-ups, choose Skip, then ask for the first three notes of C major",
      expect: "The offer and Skip leave the preference unset. Ask answers in letters.",
    }, async (s) => {
      s.check("The private profile starts without a preference", !Object.hasOwn(w.settings(), key));
      await openAsk(d);
      const response = await askType(d, w, preferenceRequest);
      s.check("Ask offers a choice before remembering", response.includes("I can show fixed-do note names in your warm-ups."));
      s.check("The offer leaves the settings key absent", !Object.hasOwn(w.settings(), key));
      await clickInAsk(d, /^Skip$/);
      await d.waitText(/Preference dismissed\./);
      s.check("Skip leaves the settings key absent", !Object.hasOwn(w.settings(), key));
      await verifyScale(s, w, d, "C, D, E");
    });

    await J.step("cold-after-skip-and-remember", {
      press: "Quit and reopen Yames, ask for fixed-do warm-ups again, then choose Remember this for my warm-ups",
      expect: "The skipped request stayed off disk. The confirmed value is on disk as soon as Ask reports success.",
    }, async (s) => {
      await relaunch(s);
      s.check("The skipped preference remains absent after reopening", !Object.hasOwn(w.settings(), key));
      await openAsk(d);
      await askType(d, w, preferenceRequest);
      const acknowledged = await remember(d);
      const settings = w.settings();
      s.check("Ask acknowledged the explicit save", acknowledged);
      s.check("The native settings file already contains the confirmed value", settings[key] === "fixed-do");
      s.check("The native settings contain neither typed request", ![preferenceRequest, scaleRequest].some(line => JSON.stringify(settings).includes(line)));
    });

    await J.step("cold-fixed-do-warmup", {
      press: "Quit and reopen Yames, ask for the first three notes of C major, then start the ten-minute Today plan",
      expect: "Ask gives Do, Re, Mi. The warm-up shows its first three played attacks in fixed-do.",
    }, async (s) => {
      await relaunch(s);
      await verifyScale(s, w, d, "Do, Re, Mi");
      await closeAsk(d);
      await startWarmup(d);
      await d.waitText(/Opening notes ·/);
      const opening = await d.exec("return document.querySelector(arguments[0])?.innerText.trim() ?? ''", [openingSelector]);
      const attacks = opening.replace(/^Opening notes · /, "").split(", ");
      const fixedDo = /^(Do|Re|Mi|Fa|Sol|La|Si)[♭♯]*$/;
      s.check("The loaded warm-up shows three fixed-do attacks", opening.startsWith("Opening notes · ") && attacks.length === 3
        && attacks.every(chord => chord.split(" + ").every(note => fixedDo.test(note))), opening);
    });

    await J.step("forget-in-notebook", {
      press: "Exit the Session, open Ask and its Notebook tab, then click Forget this preference",
      expect: "Notebook shows letter names again and the saved fixed-do preference is cleared on disk.",
    }, async (s) => {
      await d.leaveSession();
      await d.waitText(today);
      await openAsk(d);
      await d.clickTestId("ask-tab-notebook");
      await d.waitText(/Fixed-do solfège \(Do, Re, Mi\)/);
      await d.clickText(/^Forget this preference$/, { selector: '[data-testid="notebook"] button' });
      await d.waitText(/Letter names \(C, D, E\)/);
      s.check("Notebook removed the stored value", w.settings()[key] === null);
    });

    await J.step("cold-after-forget", {
      press: "Quit and reopen Yames, ask for the first three notes of C major, open Notebook, then start the ten-minute Today plan again",
      expect: "Ask and Notebook use letters, and the loaded warm-up omits the fixed-do line.",
    }, async (s) => {
      await relaunch(s);
      s.check("The preference is still cleared on disk", w.settings()[key] === null);
      await verifyScale(s, w, d, "C, D, E");
      await d.clickTestId("ask-tab-notebook");
      await d.waitText(/Letter names \(C, D, E\)/);
      s.check("Notebook offers to enable fixed-do again", await d.exec(`return Array.from(document.querySelectorAll('[data-testid="notebook"] button')).some(b => b.innerText.trim() === 'Use fixed-do solfège' && !b.disabled)`));
      await closeAsk(d);
      await startWarmup(d);
      s.check("The loaded warm-up has no fixed-do opening notes", await d.exec("return !document.querySelector(arguments[0])", [openingSelector]));
    });
  },
};
