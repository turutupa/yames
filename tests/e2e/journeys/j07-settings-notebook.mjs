// Settings as a player meets them (every tab, Practice Coach in detail), the
// Notebook, and My exercises: one made from Ask ("Hear it", "Add it", Undo)
// and found again on Paths.
import { AppWorld, linesFrom } from "./harness.mjs";
import { askType, clickInAsk, closeAsk, openAsk, placementYesterday, scrollToSection, settingsSections } from "./flows.mjs";

const playing = async (d) => !!(await d.invoke("get_state").catch(() => ({}))).isPlaying;

export default {
  name: "settings-notebook",
  title: "Settings (every tab, Practice Coach in detail), the Notebook, My exercises with Hear it",
  covers: "Settings tabs; Practice Coach: Suggestions, Practice reminder, Coach model (a tier not on disk opens its download, cancelled); Practice: Grade my playing; the Notebook (under five Takes; Add a goal); Ask \"make me an a minor pentatonic exercise\": preview, Hear it, Stop, Add it, Undo, Add it again; Paths → My exercises, Hear it, Add to today",
  minutes: 6,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w) {
    w.seedReturning();
    w.size = [1280, 960];
    await placementYesterday(J, w);
    const d = await w.launch({ ready: /How long have you got/ });
    await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});

    await J.step("settings-open", { press: "Settings (rail)", expect: "Settings: one page of sections" }, async (s) => {
      await d.clickText(/^Settings$/);
      await w.settle();
      J.sections = await settingsSections(d);
      s.keep("sections", J.sections);
      s.check("Settings has its sections", J.sections.length >= 6, J.sections.join(", "));
    });

    for (const section of J.sections ?? []) {
      const slug = section.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      await J.step(`settings-${slug}`, { press: `Scroll to ${section}`, expect: `${section}'s rows, in the same layout as the other sections` }, async (s) => {
        await scrollToSection(d, new RegExp(`^${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
        await w.settle();
        const t = await d.exec(
          `const re = new RegExp(arguments[0]); const h = [...document.querySelectorAll('h2, h3')].find((el) => re.test(el.innerText.trim()));
           const box = h?.closest('section') ?? h?.parentElement; return box ? box.innerText : document.body.innerText`,
          [`^${section.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`],
        );
        const tab = section.toLowerCase();
        s.keep("rows", t.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 30).join(" / ").slice(0, 900));
        if (tab === "practice") s.check("Grade my playing: Grade me / Just play / Ask me", /Grade me/.test(t) && /Just play/.test(t) && /Ask me/.test(t), linesFrom(t, /Grade my playing/, 4));
        if (tab === "practice coach") {
          s.check("Suggestions: On / Only when I ask", /Only when I ask/i.test(t));
          s.check("Practice reminder: Off / On", /Practice reminder/.test(t));
          s.check("Coach model: Off / Standard / Studio", /Coach model/.test(t) && /Standard/.test(t) && /Studio/.test(t));
          s.keep("answers", linesFrom(t, /Answers|answers from your Takes/i, 3));
        }
      });
    }

    await J.step("settings-coach-standard", {
      press: "Practice Coach → Coach model: Standard (not on disk)",
      expect: "A tier not on disk opens \"Download AI Model\" with its size; nothing downloads without its own press",
    }, async (s) => {
      await scrollToSection(d, /^Practice Coach$/i);
      await d.clickText(/^Standard$/, { timeoutMs: 5000 });
      const t = await w.settle();
      s.check("a download dialog, not a download", /Download/i.test(t), linesFrom(t, /Download AI Model|Download/i, 4));
      await s.shot("dialog");
      s.keep("dialog", await d.exec(`return document.querySelector('[role=dialog]')?.innerText ?? null`));
      // The dialog's own Cancel (never the window's Close, which quits the app).
      await d.clickText(/^Cancel$|^Not now$/, { timeoutMs: 5000, selector: "[role=dialog] button, [aria-modal=true] button, .modal button" })
        .catch(() => d.clickText(/^Cancel$/, { timeoutMs: 3000 }));
      await w.settle();
      s.check("nothing was downloaded", w.filesUnder("models").every((f) => f.bytes === 0), JSON.stringify(w.filesUnder("models")));
    });

    await J.step("notebook", {
      press: "Close Settings; Ask the coach → the Notebook tab",
      expect: "\"What I've noticed\" and \"What you're working toward\"; with fewer than five Takes \"I need five Takes before I say anything here. Takes so far: 1\"",
    }, async (s) => {
      await d.clickText(/^Today$/);
      await openAsk(d);
      await d.clickText(/^Notebook$/, { selector: '[data-testid="ask-tabs"] button, [role=tab]' });
      const t = await w.settle();
      s.check("What I've noticed", /What I've noticed/i.test(t));
      s.check("What you're working toward", /What you're working toward/i.test(t));
      s.check("under five Takes it says so", /I need five Takes before I say anything here/.test(t), linesFrom(t, /five Takes/, 1));
    });

    await J.step("notebook-add-goal", {
      press: "Add a goal",
      expect: "\"What are you working toward?\" with \"A song\", \"A tempo\", … and \"Save\"",
    }, async (s) => {
      await d.clickText(/^Add a goal$/);
      const t = await w.settle();
      s.check("the goal question", /What are you working toward\?/i.test(t));
      s.keep("choices", linesFrom(t, /What are you working toward\?/, 8));
      await d.clickText(/^Just playing$/, { timeoutMs: 4000 }).catch(() => {});
      await d.clickText(/^Save$/, { timeoutMs: 4000 }).catch(() => {});
      await w.settle();
    });

    await J.step("ask-make-exercise", {
      press: "Paths; Ask (Ask tab); type \"make me an a minor pentatonic exercise\", Send",
      expect: "A preview with a small neck, \"Add it\" and a row of buttons starting with \"Hear it\"; nothing added yet",
    }, async (s) => {
      await closeAsk(d);
      await d.clickText(/^Paths$/);
      await w.settle();
      await openAsk(d);
      await d.clickText(/^Ask$/, { selector: '[data-testid="ask-tabs"] button, [role=tab]', timeoutMs: 3000 }).catch(() => {});
      const said = await askType(d, w, "make me an a minor pentatonic exercise");
      s.keep("thread", said);
      s.check("a preview with a neck", await d.exec(`return !!document.querySelector('[data-testid="ask-make-preview"]') && !!document.querySelector('[data-testid="ask-make-neck"]')`));
      const btns = await d.exec(`return [...document.querySelectorAll('[data-testid="ask-panel"] button')].map((b) => b.innerText.trim()).filter(Boolean)`);
      s.keep("buttons", btns);
      s.check("Hear it and Add it", btns.includes("Hear it") && btns.some((b) => /^Add it/.test(b)), btns.join(", "));
    });

    await J.step("ask-hear-it", { press: "Hear it", expect: "It plays once; the button reads \"Stop\"" }, async (s) => {
      await clickInAsk(d, /^Hear it$/);
      const on = await w.env.waitFor(() => playing(d), "Hear it to play", 8000).then(() => true, () => false);
      s.check("it plays", on);
      s.check("the button reads Stop", await d.exec(`return [...document.querySelectorAll('[data-testid="ask-panel"] button')].some((b) => b.innerText.trim() === 'Stop')`));
    });

    await J.step("ask-hear-stop", { press: "Stop", expect: "It stops; the button reads Hear it again" }, async (s) => {
      await clickInAsk(d, /^Stop$/);
      const off = await w.env.waitFor(async () => !(await playing(d)), "Hear it to stop", 8000).then(() => true, () => false);
      s.check("it stopped", off);
    });

    await J.step("ask-add-it", { press: "Add it", expect: "\"Added … to My exercises.\" with Undo" }, async (s) => {
      await d.clickTestId("ask-proposal-go").catch(() => clickInAsk(d, /^Add it/));
      const t = await d.waitText(/Added .* to My exercises\./, 8000).then(() => d.text(), () => d.text());
      s.check("the receipt", /Added .* to My exercises\./.test(t), linesFrom(t, /Added/, 1));
      s.check("Undo", await d.exec(`return !!document.querySelector('[data-testid="ask-undo"]')`));
    });

    await J.step("paths-my-exercises", {
      press: "Close Ask; look at Paths",
      expect: "A \"My exercises\" section now, with the exercise: \"Hear it\" and \"Add to today\"",
    }, async (s) => {
      await closeAsk(d);
      const t = await w.settle();
      s.check("My exercises on Paths", /My exercises/i.test(t), linesFrom(t, /My exercises/i, 4));
      s.check("Hear it and Add to today there", (await d.buttons()).some((b) => /Hear it/.test(b)) && (await d.buttons()).some((b) => /Add to today/.test(b)));
    });

    await J.step("my-exercises-hear-it", { press: "Hear it (on Paths)", expect: "It plays; Stop stops it" }, async (s) => {
      await d.clickIn(/My exercises/i, /^Hear it$/);
      const on = await w.env.waitFor(() => playing(d), "Hear it", 8000).then(() => true, () => false);
      s.check("it plays", on);
      await s.shot("playing");
      await d.clickText(/^Stop$/, { timeoutMs: 5000 }).catch(() => {});
    });

    await J.step("close", { press: "Close", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
