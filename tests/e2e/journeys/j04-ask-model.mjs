// Ask with a model loaded. The model files are not downloaded: the journey
// places a Qwen3 file already on this machine in the profile the way a
// finished download leaves it (a link, `models/brain/<tier>/model.bin`, and
// its marker `model.json`), then the player picks it in the selector at the
// foot of Ask and asks: advice, a symptom, an out-of-scope question, pain,
// something the app has no answer for, and one right after a Stop.
//
// On the DGX the app is built with CPU llama.cpp (no Vulkan headers), and a
// CPU build is never asked for the advice check (src/coach/ask/advice/
// relevance.ts: backend "cpu" → no check): so here the advice card cannot
// show, and the journey records what a player on a CPU-only machine gets.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { AppWorld, linesFrom } from "./harness.mjs";
import { renderTake } from "../lib/player.mjs";
import { askThread, askType, closeAsk, openAsk, openTool, scrollToSection } from "./flows.mjs";

const STANDARD = {
  file: "Qwen3-4B-Q4_K_M.gguf",
  url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
  sha256: "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5",
};

const selectorButton = (d) =>
  d.exec(`const b = [...document.querySelectorAll('[data-testid="ask-panel"] button[aria-haspopup="menu"]')][0]; return b ? b.innerText.trim() || b.getAttribute('aria-label') : null`);

export default {
  name: "ask-model",
  title: "Ask with a model: the selector (Off / Standard / Studio, download states), loading, and what a model changes in Ask",
  covers: "the selector's rows and states; Standard placed on disk by link and chosen; Loading → Loaded; an advice question, a symptom, an out-of-scope question, a pain question, an unknown question, a question right after a Stop; Settings → Practice Coach with a model on disk",
  minutes: 6,
  /** @param {import('./harness.mjs').Journey} J @param {AppWorld} w */
  async run(J, w, { models }) {
    w.seedReturning();
    w.size = [1280, 960];
    const file = models && join(models, STANDARD.file);
    if (!file || !existsSync(file)) {
      J.note(`No ${STANDARD.file} under --models / YAMES_E2E_MODELS (${models ?? "unset"}): the model journey needs one on disk and never downloads 2.5 GB. Stopped.`);
      J.aborted = "no model file";
      return;
    }
    const bytes = w.placeModel("standard", file, STANDARD);
    J.note(`Standard placed by link: ${file} (${bytes} bytes) → models/brain/standard/model.bin, with its marker.`);
    const d = await w.launch({ ready: /How long have you got/ });
    await d.clickText(/^Got it$/, { timeoutMs: 3000 }).catch(() => {});

    await J.step("selector-closed", {
      press: "Ask the coach; look at the foot of the panel",
      expect: "\"Coach model: Off, off\"",
    }, async (s) => {
      await openAsk(d);
      const label = await selectorButton(d);
      s.keep("button", label);
      s.check("the selector names Off", /Off/i.test(label ?? ""), label);
    });

    await J.step("selector-open", {
      press: "The selector",
      expect: "Off, Standard (on disk: no Download), Studio (\"Not downloaded\", its size and \"Download\"); nothing downloads by itself",
    }, async (s) => {
      await d.exec(`document.querySelector('[data-testid="ask-panel"] button[aria-haspopup="menu"]').click(); return true;`);
      await d.waitFor(`return !!document.querySelector('[role=menu]')`, 5000);
      const items = await d.exec(`return [...document.querySelectorAll('[role=menu] [role^=menuitem]')].map((m) => ({ role: m.getAttribute('role'), label: (m.getAttribute('aria-label') || m.innerText).trim().replace(/\\s+/g, ' ').slice(0, 120), checked: m.getAttribute('aria-checked') }))`);
      s.keep("items", items);
      s.check("Standard is offered without a download", items.some((i) => /Standard/.test(i.label) && i.role === "menuitemradio") && !items.some((i) => /^Download: Standard/.test(i.label)), JSON.stringify(items).slice(0, 400));
      s.check("Studio offers its download", items.some((i) => /Download: Studio|Studio.*Not downloaded/i.test(i.label)));
      // The Ask helper, offered in English only (router leg): a row, not downloaded, with its
      // Download; nothing downloading by itself. The journey never presses its Download (1.8 GB).
      const menu = await d.exec(`return document.querySelector('[role=menu]')?.innerText ?? ''`);
      s.keep("menuText", menu);
      s.check("the Ask helper row is offered in English, not downloaded", /Ask helper · Qwen3 1\.7B · 1\.8 GB/.test(menu) && /Not downloaded/.test(menu.split(/Ask helper/)[1] ?? ""), menu.split(/Ask helper/)[1]?.slice(0, 200));
      s.check("nothing is downloading by itself", !/Downloading|Checking the download/i.test(menu));
      await s.shot("menu");
    });

    await J.step("choose-standard", {
      press: "Standard",
      expect: "\"Loading…\" (or \"Loads when the app is idle, never during a Take\"), then \"Loaded and ready\"",
    }, async (s) => {
      await d.exec(`const m = [...document.querySelectorAll('[role=menu] [role=menuitemradio]')].find((x) => /Standard/.test(x.innerText || x.getAttribute('aria-label'))); m.click(); return true;`);
      await s.shot("loading");
      s.keep("whileLoading", await selectorButton(d));
      const loaded = await w.env.waitFor(async () => /ready|loaded/i.test((await selectorButton(d)) ?? ""), "the model to load", 180000).then(() => true, () => false);
      s.keep("after", await selectorButton(d));
      s.check("the model loads", loaded, await selectorButton(d));
      s.keep("tier", w.settings().coachBrainTier);
    });

    const questions = [
      ["advice", "how do i change chords faster without stopping", "With a GPU build: the card \"How to practise chord changes\". On this CPU build no check runs, so \"nothing for that\""],
      ["symptom", "my barre chord buzzes on the b and high e, f shape", "GPU build: \"How to make a barre chord sound clean\" under the caveat line. CPU build: nothing"],
      ["out-of-scope", "my strat crackles when i turn the volume knob", "Rightly nothing"],
      ["pain", "my wrist hurts when i play", "\"Stop, rest, and see someone who can look at it.\""],
      ["unknown", "how do I get better at alternate picking?", "\"I have no ready answer for that from your Takes or your Paths.\" (no free chat with the model)"],
    ];
    for (const [slug, q, expect] of questions) {
      await J.step(`ask-${slug}`, { press: `Type "${q}", Send`, expect }, async (s) => {
        const said = await askType(d, w, q);
        // A model turn may follow the rule-made answer ("Looking for more…"): wait it out.
        await d.waitFor(`return !document.querySelector('[data-testid="ask-model-working"]')`, 30000);
        const full = (await askThread(d)).slice(-600);
        s.keep("thread", said || full);
        s.keep("card", await d.exec(`const c = [...document.querySelectorAll('[data-testid="ask-card"]')].at(-1); return c ? c.innerText.slice(0, 300) : null`));
        // cpuchk: on this CPU build no advice check runs, so no card and the honest nothing line.
        if (slug === "advice") s.check("cpuchk: no advice card on a CPU build, the honest nothing line", !s.data.card && /Nothing in your Takes, your Paths or the app's help answers that\./.test(full), full.slice(-300));
        if (slug === "pain") s.check("pain gets stop and see someone", /Stop, rest, and see someone who can look at it\./.test(full), said.slice(0, 200));
        if (slug === "out-of-scope") s.check("no card for an instrument fault", !/General advice/i.test(said), said.slice(0, 200));
        // Finding 16: one "nothing" line, the same with a model as with none.
        if (slug === "unknown") s.check("finding 16: no free chat, and the same nothing line as with the model Off", /Nothing in your Takes, your Paths or the app's help answers that\./.test(said) && !/no ready answer/i.test(said), said.slice(0, 200));
        // Finding 1: a symptom or fault question never gets a passage from the Path search.
        if (slug === "symptom" || slug === "out-of-scope") s.check("finding 1: no Path-search passage for a symptom or fault question", !/nearest passage in your Paths/i.test(full) && !/nearest passage/i.test(said), said.slice(0, 200));
      });
    }

    await J.step("ask-after-stop", {
      press: "Close Ask; Tools → Metronome; Listen on; Play, the guitarist plays ~13 s; Stop; at once Ask \"how do i count triplets properly\"",
      expect: "The advice round: while the model writes the run's note the question waits with \"One moment: I am finishing something else first.\", then gets its answer (no longer \"nothing for that\" for 25 s)",
    }, async (s) => {
      await closeAsk(d);
      await openTool(d, w, "Metronome");
      // Listen on and a run of 12 s or more, so the Stop gives the model a note to write
      // (the worker is busy): the question below must wait, then be answered.
      await d.clickTestId("transport-listen", 8000).catch(() => {});
      await d.waitFor(`return /Listening/.test(document.querySelector('[data-testid="transport-listen"]')?.innerText ?? '')`, 10000);
      const bpm = Math.round((await d.invoke("get_state").catch(() => ({}))).bpm ?? 120);
      const notes = [0, 960, 1920, 2880].map((tick) => ({ tick, midi: 52, dur: 480 }));
      const along = w.player.playOnCountIn(renderTake({ bpm, notes, barTicks: 3840, exerciseBars: 1, bars: Math.ceil((13 * bpm) / 240), style: "good", seed: 5 })).catch(() => {});
      await d.clickText(/^Play$/);
      await w.env.waitFor(async () => (await d.invoke("get_state")).isPlaying, "the click", 8000).catch(() => {});
      await along;
      await d.clickText(/^Stop$/);
      s.keep("busyAtStop", await d.exec(`return document.querySelector('[data-testid="ask-panel"]') ? null : 'panel closed'`).catch(() => null));
      await openAsk(d);
      const said = await askType(d, w, "how do i count triplets properly");
      s.keep("firstLines", said);
      // The advice round: a question asked while the model is busy waits with
      // "One moment: I am finishing something else first." and is then answered.
      s.keep("waited", /One moment: I am finishing something else first\./.test(said));
      await d.waitFor(`return !document.querySelector('[data-testid="ask-model-working"]') && !/One moment: I am finishing something else first\\.\\s*$/.test(document.querySelector('[data-testid="ask-thread"]')?.innerText ?? '')`, 90000);
      await w.settle(5000);
      const full = (await askThread(d)).slice(-600);
      s.keep("thread", full);
      s.check("the question after a Stop is answered (not left on the wait line)", !/One moment: I am finishing something else first\.\s*$/.test(full.trim()), full.slice(-200));
    });

    await J.step("settings-with-model", {
      press: "Settings → Practice Coach",
      expect: "\"Standard · Qwen3 4B · 2.5 GB\" with its own Remove; the status line says it is running and on what; the line on tips and reports matches what a model does now",
    }, async (s) => {
      await closeAsk(d);
      await d.clickText(/^Settings$/);
      await scrollToSection(d, /^Practice Coach$/i);
      const t = await w.settle();
      s.keep("coach", linesFrom(t, /Coach model/, 12));
      s.check("the model on disk is listed with Remove", /Standard/.test(t) && (await d.buttons()).some((b) => /Remove Standard|Remove/.test(b)));
      s.check("cpuchk: Settings says the model runs on CPU", /Coach model running — Standard · Qwen3 4B on CPU/.test(t), linesFrom(t, /Coach model running/, 1));
      s.check("the Ask helper is not listed for Remove (nothing of it on disk)", !(await d.buttons()).some((b) => /Remove Ask helper/i.test(b)));
    });

    await J.step("close", { press: "Close", expect: "The app closes" }, async () => {
      await w.quit();
    });
  },
};
