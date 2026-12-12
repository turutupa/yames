/**
 * The screenshot page.
 *
 * `shots.html?shot=drill&theme=ember` mounts the real app against a mock
 * backend, drives it into the state the shot wants, and then sets
 * `window.__SHOT_READY__` so the capture script knows it may photograph.
 *
 * This is not a mockup. Every pixel below the mock IPC boundary is the
 * shipping UI — same components, same stylesheets, same engine, since WebView2
 * and Edge are the same Chromium. On Windows the app runs frameless
 * (`set_decorations(false)` at startup; see TitleBar.tsx), so the titlebar and
 * the window buttons in these pictures are the app's own, not a browser's.
 */
import ReactDOM from "react-dom/client";

// The capture harness runs on SwiftShader; let the stage draw the 3D neck there.
window.__YAMES_ALLOW_SOFTWARE_GL__ = true;
import App from "../App";
import i18n from "../i18n";
import "../styles/fonts.css";
import "../styles/global.css";
import "../styles/session-narrative.css";
import { installShotMock } from "./mockIpc";
import { installRouterShot } from "./routerRow";
import { shotById, SHOTS, SHOT_THEMES } from "./scenarios";
import { RUNNABLE_PATH_IDS } from "../session/packs";
import { TAKE_COUNT_IN_BARS } from "../session/take";
import { IS_MOBILE } from "../platform";
import { CHOSEN_VARIANT } from "../containers/session/hooks/useSessionRun";
import { stageDebug } from "../stage3d/controller";
import { __setAdviceOfferedForTests } from "../coach/ask/advice/advice";
import { __setAdviceCheckForTests } from "../coach/ask/advice/relevance";

declare global {
  interface Window {
    __SHOT_READY__?: boolean;
    __SHOT_ERROR__?: string;
    /** The shot list, for the capture script. See `?manifest=1` below. */
    __SHOT_MANIFEST__?: { themes: readonly string[]; shots: readonly unknown[] };
    /** The language this scene was actually built in. See `?lng=` below. */
    __SHOT_LOCALE__?: string;
    /**
     * `stage.neck3d` for the scene's store, set by a layout spec before the
     * page loads (`optInNeck3d` in tests/layout/fits.ts): the specs about the
     * 3D neck opt in to it, as a player does (w3-neck). `?neck3d=` does the same.
     */
    __YAMES_NECK3D__?: string;
  }
}

const params = new URLSearchParams(window.location.search);

/**
 * `?manifest=1` — hand the shot list to the capture script and mount nothing.
 *
 * The script used to read scenarios.ts with a regex, which is how a comment
 * mentioning `height: 100vh` silently became a shot 100 pixels tall. This file
 * is the one that already imports the list; letting it say what the list is
 * removes the second reader, and with it the chance of the two disagreeing.
 */
window.__SHOT_MANIFEST__ = { themes: SHOT_THEMES, shots: SHOTS };
if (params.get("manifest")) {
  window.__SHOT_READY__ = true;
}

const shot = params.get("manifest") ? undefined : shotById(params.get("shot") ?? "metronome");
const theme = params.get("theme") ?? "ember";

/**
 * `?lng=de` — build the scene in another language.
 *
 * German is about a third longer than English and Russian is longer still, so
 * "does it fit" is a different question in every locale and the layout suite
 * is the only thing in this repo that can answer it. Changed before the app
 * mounts, and synchronously: `resources` are bundled by `../i18n`, nothing is
 * fetched, so the first render is already in the right language and the
 * harness never photographs a frame of English.
 *
 * An unknown tag would silently fall back to English and the run would pass
 * while measuring nothing, so it fails the scene instead.
 */
const lng = params.get("lng");
if (lng) {
  if (!Object.keys(i18n.options.resources ?? {}).includes(lng)) {
    window.__SHOT_ERROR__ = `unknown language "${lng}" (have: ${Object.keys(i18n.options.resources ?? {}).join(", ")})`;
    throw new Error(window.__SHOT_ERROR__);
  }
  void i18n.changeLanguage(lng);
}

/*
 * What the scene is really in, for whoever is measuring it.
 *
 * `changeLanguage` to a tag i18next does not hold resolves happily and leaves
 * the fallback in place, so "the page loaded" is not evidence the page is in
 * German. The check above rules that out here; this says so out loud, and
 * `openShot` refuses to measure a scene whose answer is not the language it
 * asked for.
 */
window.__SHOT_LOCALE__ = i18n.language;

/*
 * `?advice=1` — the authored general advice on (leg adv2), through the same
 * test seam the unit tests use. `ADVICE_OFFERED` ships false and this page
 * (shots.html, the screenshot harness) is not part of the app's build, so
 * nothing a player runs can reach this line.
 *
 * advon: `ADVICE_CHECK` ships "required" and this page has no model to say
 * yes, so the check is off here too: the layout specs measure the card's
 * shape, which is the same card a model's yes shows.
 */
if (params.get("advice") === "1") {
  __setAdviceOfferedForTests(true);
  __setAdviceCheckForTests("off");
}

if (!params.get("manifest") && !shot) {
  window.__SHOT_ERROR__ = `unknown shot "${params.get("shot")}" (have: ${SHOTS.map((s) => s.id).join(", ")})`;
  throw new Error(window.__SHOT_ERROR__);
}

/*
 * The neck stage's scenes mount the stage alone on a minimal page (one slot,
 * no app, no mock backend), so they say only what the stage draws.
 */
if (shot?.stage) {
  void import("../stage3d/shots/StageShot")
    .then((m) => m.mountStageShot(shot.stage!))
    .catch((err) => {
      window.__SHOT_ERROR__ = String(err?.message ?? err);
    });
} else if (shot?.tabstrip) {
  void import("./tabstrip")
    .then((m) => m.mountTabStripShot(shot.tabstrip!, theme))
    .catch((err) => {
      window.__SHOT_ERROR__ = String(err?.message ?? err);
    });
} else if (shot) {
  installShotMock(shot, theme);
  // c3d3bu: the router's row, offered through the seam only in its own scenes.
  if (shot.coachRouter) installRouterShot(shot.coachRouter);
}

/**
 * Press something until it has done what it was meant to do.
 *
 * Everything else in this file presses once, because everything else is
 * pressed at a moment the page has already been waited for. A control inside
 * a panel that has only just appeared is the one case where a single press
 * can land a frame early, and a screenshot harness that fails one run in four
 * is worse than no harness. `press` is called at most every 400 ms.
 */
async function pressUntil(
  what: string,
  press: () => void,
  done: () => boolean,
  timeoutMs = 15000,
): Promise<void> {
  const started = Date.now();
  while (!done()) {
    if (Date.now() - started > timeoutMs) throw new Error(`pressing ${what} never opened it`);
    press();
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** The tool's library on a phone: the header's "⋯", then Library (w3-polish2 item 7). */
async function openPhoneLibrary(): Promise<void> {
  const row = () => document.querySelector<HTMLElement>(".header-more-library");
  if (!row()) {
    document.querySelector<HTMLElement>(".main-header .header-more-wrap > button")?.click();
    await until("the library row in the menu", () => !!row());
  }
  row()!.click();
  await until("the library sheet", () => !!document.querySelector(".sheet--library"));
}

/** Wait for `check` to hold, or give up and say what never happened. */
function until(what: string, check: () => boolean, timeoutMs = 15000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const tick = () => {
      if (check()) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error(`timed out waiting for ${what}`));
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/**
 * The faces bundled in styles/fonts.css. A theme naming one of these as its
 * first choice must actually get it.
 *
 * Anything else in a theme's stack is a system font — 'Avenir Next', 'SF Mono'
 * — which is absent on Windows on purpose and falls back by design. Only a
 * *bundled* font going missing means its @font-face broke and the picture is wrong.
 */
const WEB_FONTS = new Set([
  "Archivo", "Comfortaa", "Inter", "Outfit",
  "Quicksand", "Source Serif 4",
]);

async function assertThemeFontLoaded() {
  const stack = getComputedStyle(document.documentElement)
    .getPropertyValue("--font-family")
    .trim();
  const first = stack.split(",")[0].trim().replace(/^['"]|['"]$/g, "");
  if (!WEB_FONTS.has(first)) return;
  // Ask for the regular face rather than hope a screen used it. The learning
  // side sets nothing at weight 400, so on those scenes the browser never
  // fetched it and the check below failed with every font on the network fine.
  await document.fonts.load(`16px "${first}"`).catch(() => []);
  if (!document.fonts.check(`16px "${first}"`)) {
    throw new Error(
      `the theme's font "${first}" did not load — the shot would be of the fallback stack`,
    );
  }
}

async function drive() {
  // The app is mounted once its own root element exists. For the widget that
  // is the pill; for the main window it is the frame the rail sits in.
  const root = shot!.window === "floating" ? ".floating-widget" : ".main-window";
  await until(root, () => !!document.querySelector(root));

  /**
   * The learning side, by pressing what a player presses. Each screen is one more
   * press than the one before it, so a scene that reaches the recap has walked
   * through the whole of a Session on the way.
   */
  /** The first-run wizard, by pressing what a new player presses. */
  if (shot!.firstRun) {
    const { stop } = shot!.firstRun;
    const overlay = () => document.querySelector('[data-testid="onboarding-overlay"]');
    const button = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>(".onboarding-card button")].find(
        (b) => b.textContent?.trim() === label,
      );
    await until("the wizard", () => !!overlay());
    if (stop !== "welcome") {
      const setup = i18n.t(IS_MOBILE ? "onboarding.welcome.setupMobile" : "onboarding.welcome.setup");
      await until("Set me up", () => !!button(setup));
      button(setup)!.click();
      await until("the instrument cards", () => !!document.querySelector(".instrument-picker-card"));
    }
    if (stop !== "welcome" && stop !== "instrument") {
      document.querySelector<HTMLButtonElement>(".instrument-picker-card")!.click();
      await until("Next", () => !!button(i18n.t("onboarding.next")) && !button(i18n.t("onboarding.next"))!.disabled);
      button(i18n.t("onboarding.next"))!.click();
      // "Where do you start?": the Paths load, Rhythm Foundations is staged
      // (or what the answer recommends), Next starts it.
      await until("the Paths to start on", () => !!document.querySelector("[data-goal]"), 20000);
      const { goal } = shot!.firstRun;
      if (goal) {
        document.querySelector<HTMLButtonElement>(`[data-goal="${goal}"]`)!.click();
        await until("the answer", () => document.querySelector(`[data-goal="${goal}"]`)?.getAttribute("aria-pressed") === "true");
      }
      // Next, once the step has said it may be pressed (a click on a
      // disabled button is lost, and the scene then waits forever).
      const nextReady = () => !!button(i18n.t("onboarding.next")) && !button(i18n.t("onboarding.next"))!.disabled;
      if (stop === "startPath") {
        // "Choose a Path yourself" opens its own screen (2026-11-28).
        document.querySelector<HTMLButtonElement>(".onboarding-start-all-toggle")!.click();
        await until("the Paths screen", () => !!document.querySelector('[data-testid="onboarding-start-pick"]'));
      } else if (stop !== "start") {
        // Step B, the Level, then on.
        await until("Next", nextReady);
        await pressUntil("the Level step", () => button(i18n.t("onboarding.next"))?.click(), () => !!document.querySelector('[data-testid="onboarding-start-level"]'));
      }
      if (stop !== "start" && stop !== "startPath" && stop !== "startLevel") {
        await until("Next", nextReady);
        button(i18n.t("onboarding.next"))!.click();
        // W7's button by its test id: its label is "Start my Session" on a
        // computer and "Go to Today" on a phone (w3-setup D).
        const start = () => document.querySelector<HTMLButtonElement>('[data-testid="onboarding-ready-start"]');
        if (IS_MOBILE && stop === "ready") {
          // A phone goes from "Where do you start?" straight to Ready (2026-11-28).
          await until("Ready", () => !!start(), 20000);
        } else {
        await until("the input step", () => !!document.querySelector('[data-step="audio-input"]'));
        const at = (id: string) => () => !!document.querySelector(`[data-step="${id}"]`);
        // The input step has no footer Skip, only its own "Skip, I'll set this up later".
        // The coach step on a build with no model has no Skip (w3-setup D):
        // Next goes on, keeping Off.
        const skip = () =>
          (
            button(i18n.t("onboarding.skip")) ??
            document.querySelector<HTMLButtonElement>('[data-testid="audio-input-skip"]') ??
            (document.querySelector('[data-testid="coach-nomodel"]') ? button(i18n.t("onboarding.next")) : null)
          )?.click();
        // It asks first (owner, 2026-11-18): "Should Yames listen to your
        // playing and grade it?". The question itself is `inputAsk`; the
        // tools' steps are reached by "No", the input's own screens by "Yes".
        const answer = (which: "yes" | "no") =>
          document.querySelector<HTMLButtonElement>(`[data-testid="audio-input-grade-${which}"]`)?.click();
        if (stop === "inputAsk") {
          await until("the question", () => !!document.querySelector('[data-testid="audio-input-grade-yes"]'));
        } else if (stop === "coach") {
          // The coach step comes straight after the input's question on a computer (leg c6a).
          answer("no");
          await until("Next", () => !!button(i18n.t("onboarding.next")) && !button(i18n.t("onboarding.next"))!.disabled);
          button(i18n.t("onboarding.next"))!.click();
          // The step, then its answer: the choices on a build that can run a
          // model, the one line on a build that cannot (w3-setup D).
          await until("the coach step", () => !!document.querySelector('[data-step="coach"]'), 20000);
          await until("the coach's answer", () => !!document.querySelector('[data-testid="coach-tier-off"], [data-testid="coach-nomodel"]'), 20000);
        } else if (stop === "handsFree") {
          answer("no");
          await until("Next", () => !!button(i18n.t("onboarding.next")) && !button(i18n.t("onboarding.next"))!.disabled);
          button(i18n.t("onboarding.next"))!.click();
          await pressUntil("Skip to hands-free", skip, at("hands-free"), 20000);
        } else if (stop === "input" || stop === "ready" || stop === "hearItWork") {
          answer("yes");
          await until("the guitar heard", () => !!document.querySelector(".onboarding-input-gate.proven"), 20000);
        } else {
          answer("yes");
          await until("the trouble panel", () => !!document.querySelector('[data-testid="audio-input-trouble"]'), 20000);
        }
        if (stop === "hearItWork") {
          await until("Next", () => !!button(i18n.t("onboarding.next")) && !button(i18n.t("onboarding.next"))!.disabled);
          button(i18n.t("onboarding.next"))!.click();
          await until("Hear it work", () => !!document.querySelector('[data-testid="hiw-start"]'), 20000);
        }
        if (stop === "ready") {
          button(i18n.t("onboarding.next"))!.click();
          await pressUntil("Skip to the summary", skip, () => !!start(), 20000);
        }
        }
      }
    }
  }

  if (shot!.session) {
    const { stop } = shot!.session;
    const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    // The rail on a desktop, the bottom tab bar on a phone (M7), by the
    // place's id rather than its label: `?lng=` changes every label, and a
    // scene that looked for "Paths" timed out in every other language
    // (QA 2026-11-17 #26).
    const rail = (place: "today" | "paths" | "progress" | "tools") =>
      document.querySelector<HTMLElement>(
        `.rail button[data-view="${place}"], .mobile-tabs button[data-tab="${place}"]`,
      );
    await until("Today", () => !!byId("today"));
    // A plan, or (subscribed to nothing) the way to the Paths instead of one,
    // or (nothing in the daily mix) the line that says so. That line only in
    // a scene that switched Paths out of the mix and stops on Today: Today
    // shows the same "nothing to play" card for a moment while the player's
    // progress loads, and waiting for it in every scene pressed Start on that
    // empty plan, where it is disabled, so no Session scene ever built ("timed
    // out waiting for the Session", every one of them, on revamp 7a3ab9b2).
    const emptyMix = stop === "today" && !!shot?.session.offMix?.length && !shot.session.focus;
    const planned = `.session-plan-item, [data-testid="today-choose-path"]${
      emptyMix ? ', [data-testid="today-nothing-why"]' : ""
    }`;
    await until("a plan", () => !!document.querySelector(planned));
    if (stop === "paths" || stop === "path" || stop === "step" || stop === "edge" || stop === "edgeDone") {
      rail("paths")?.click();
      await until("the Paths list", () => !!byId("path-card-alternate-picking"));
      if (stop !== "paths") {
        const { open = "alternate-picking", subscribe } = shot!.session;
        byId(`path-card-${open}`)?.click();
        await until("the Path", () => !!byId("path-detail"));
        if (subscribe) {
          byId("path-subscribe")?.click();
          await until("the offer", () => !!byId("path-offer"));
        }
      }
      if (stop !== "paths" && stop !== "path") {
        byId("step-row-even-eighths")?.click();
        await until("the Step", () => !!byId("step-detail"));
      }
      if (stop === "edge" || stop === "edgeDone") {
        byId("edge-even-eighths.four-fingers")?.click();
        await until("the Session", () => !!byId("session"));
        const big = () => byId("session-big") as HTMLButtonElement | null;
        // Ready means the Session is in its ready phase and the Take is loaded.
        // An enabled button alone is not enough: the "Go again" one is enabled,
        // and becomes a disabled Start until the next Take's song is loaded.
        const phase = () =>
          document.querySelector<HTMLElement>('[data-testid="session-take"]')?.dataset.phase;
        const ready = () => phase() === "ready" && !!big() && !big()!.disabled && big()!.getAttribute("aria-disabled") !== "true";
        const verdict = () => !!byId("session-edge");
        const done = () => !!document.querySelector('[data-testid="session-edge"][data-done]');
        // One Take at a time: start it, let it end itself, read the verdict, and
        // only then press again. A press while a Take runs would stop it short.
        // Go again starts the count-in by itself (UX audit SES-4), so after the
        // first Take the next one may already be running when it is looked for.
        const running = () => !!byId("session-live");
        for (let take = 0; take < 8; take += 1) {
          await until("the Take to be ready", () => ready() || running(), 20000);
          if (!running()) big()?.click();
          await until("the Take to run", running);
          await until("the verdict", verdict, 30000);
          if (stop === "edge" || done()) break;
          big()?.click();
        }
        if (stop === "edgeDone") await until("the edge", done);
      }
    } else if (stop === "progress") {
      rail("progress")?.click();
      await until("Progress", () => !!byId("progress"));
    } else if (stop === "tools") {
      rail("tools")?.click();
      await until("the Tools list", () => !!byId("tools"));
    } else if (stop !== "today") {
      const path = shot!.session.path;
      if (path) {
        // A Path that is not runnable yet, made runnable for this scene only.
        if (!RUNNABLE_PATH_IDS.includes(path)) (RUNNABLE_PATH_IDS as string[]).push(path);
        rail("paths")?.click();
        await until("the Paths list", () => !!byId(`path-card-${path}`));
        byId(`path-card-${path}`)?.click();
        await until("the Path", () => !!byId("path-detail"));
        const wanted = shot!.session.exercise;
        const stepRow = wanted
          ? byId(`step-row-${wanted.split(".")[0]}`)
          : document.querySelector<HTMLElement>('[data-testid^="step-row-"]');
        stepRow?.click();
        await until("the Step", () => !!byId("step-detail"));
        const play = wanted ? `[data-testid="play-${wanted}"]` : '[data-testid^="play-"]';
        await until("an Exercise to play", () => !!document.querySelector(play));
        CHOSEN_VARIANT.seed = shot!.session.variant ?? null;
        document.querySelector<HTMLElement>(play)?.click();
      } else {
        // The plan can be drawn a beat before the Start button is (Today's
        // focus planner answers asynchronously): wait for the button itself.
        await until("Today's Start", () => !!byId("today-start") && !(byId("today-start") as HTMLButtonElement).disabled);
        byId("today-start")?.click();
      }
      // The Session is the app's heaviest screen to open (its stage, the neck,
      // the Take's song), and in the layout suite on a loaded machine it took
      // longer than the 15 s every other wait here gets ("timed out waiting for
      // the Session", session-warmup-ready at 1024, card #115). The wait is for
      // the screen itself, so a longer bound costs nothing when it is quick.
      await until("the Session", () => !!byId("session"), 45000);
      if (stop === "timed" || stop === "timedReady" || stop === "timedPaused") {
        const timedPhase = () => byId("session-timed")?.dataset.phase;
        await until("the warm-up, ready", () => timedPhase() === "timedReady");
        if (stop === "timed" || stop === "timedPaused") {
          byId("session-big")?.click();
          await until("the warm-up, running", () => timedPhase() === "timed");
        }
        if (stop === "timedPaused") {
          byId("session-pause")?.click();
          await until("the warm-up, paused", () => byId("session-timed")?.dataset.paused !== undefined);
        }
      } else {
        const big = () => byId("session-big") as HTMLButtonElement | null;
        // Ready means the Session is in its ready phase and the Take is loaded.
        // An enabled button alone is not enough: the "Go again" one is enabled,
        // and becomes a disabled Start until the next Take's song is loaded.
        const phase = () =>
          document.querySelector<HTMLElement>('[data-testid="session-take"]')?.dataset.phase;
        const ready = () => phase() === "ready" && !!big() && !big()!.disabled && big()!.getAttribute("aria-disabled") !== "true";
        const input = shot!.session.input;
        if (input && stop === "ready") {
          // The input's own state is the picture (owner, beta 6).
          const shown =
            input === "fail"
              ? () => !!byId("session-input-failed")
              : input === "hang"
                ? () => big()?.dataset.input === "starting"
                : () => !!byId("session-input-on");
          await until("the input's state", () => phase() === "ready" && shown(), 20000);
        } else {
          await until("the Take to be ready", ready, 20000);
        }
        // w3-attempt: the stepper first (to the floor, up to the pass tempo).
        const presses = shot!.session.tempo ?? 0;
        for (let n = 0; n < Math.abs(presses); n += 1) {
          const step = byId(presses < 0 ? "session-slower" : "session-faster");
          if (!step || step.getAttribute("aria-disabled") === "true") break;
          const before = byId("session-tempo-stepper")?.textContent;
          step.click();
          await until("the stepper to move", () => byId("session-tempo-stepper")?.textContent !== before);
          await until("the Take to be ready again", ready, 20000);
        }
        const shotWindow = window as unknown as { __SHOT_TAKE_PACE_MS__?: number; __SHOT_BEATS__?: number; __SHOT_HOLD_GRADE__?: boolean };
        if (stop === "practiceTry" || stop === "threeTries") {
          // Stopped part-way through the real hook path (Stop pressed while the
          // Take runs): the Take is dropped and the ready screen says so.
          shotWindow.__SHOT_TAKE_PACE_MS__ = 70;
          const tries = stop === "threeTries" ? 3 : 1;
          const bar = stop === "threeTries" ? 2 : 3;
          for (let n = 0; n < tries; n += 1) {
            big()?.click();
            await until("the Take to run", () => phase() === "playing", 20000);
            const from = shotWindow.__SHOT_BEATS__ ?? 0;
            // The runner counts the bar the stop came in; the mock's beats run a bar ahead of it.
            const into = from + (TAKE_COUNT_IN_BARS + bar - 2) * 4 + 1;
            await until(`bar ${bar}`, () => (shotWindow.__SHOT_BEATS__ ?? 0) >= into, 20000);
            big()?.click();
            await until("the practice try", () => phase() === "ready", 20000);
            await until("the Take to be ready", ready, 20000);
          }
          shotWindow.__SHOT_TAKE_PACE_MS__ = undefined;
          await until("the practice try's line", () => !byId("session-transport-note")?.hasAttribute("data-empty"));
        } else if (stop === "scoring") {
          // Played to its end, and the scorer holds its answer: the frozen Take, "Scoring…".
          shotWindow.__SHOT_HOLD_GRADE__ = true;
          big()?.click();
          await until("the Take to run", () => phase() === "playing", 20000);
          await until("the scoring", () => byId("session-transport")?.dataset.state === "scoring", 30000);
        } else if (stop !== "ready") {
          big()?.click();
          await until("the Take to run", () => !!byId("session-live"));
          if (shot!.session.band) await until("the band", () => !!byId("session-band"));
          if (stop !== "playing") {
            const verdictShown = () => !!byId("session-between") || !!byId("session-result");
            // More Takes first, each to its own verdict (c1c: the same place twice, three times).
            for (let more = shot!.session.again ?? 0; more > 0; more -= 1) {
              await until("a verdict", verdictShown, 30000);
              big()?.click();
              await until("the next Take to run", () => !!byId("session-live"), 20000);
              await until("its verdict", verdictShown, 30000);
            }
            const outcome =
              shot!.session.grading === "off"
                ? "session-ungraded"
                : stop === "noCatch"
                  ? "session-no-catch"
                  : stop === "between" || stop === "readyAgain" || stop === "playingAgain" || stop === "loop" || stop === "afterLoop"
                    ? "session-between"
                    : "session-result";
            await until("the verdict", () => !!byId(outcome), 30000);
            const fair = shot!.session.fair;
            if (fair) {
              byId(`session-fair-${fair}`)?.click();
              await until("the fairness answer", () => byId(`session-fair-${fair}`)?.getAttribute("aria-pressed") === "true");
            }
            if (stop === "readyAgain") {
              // A tempo nudge from the result, which (unlike Go again, straight
              // into the count-in) waits on the ready screen of the next Take,
              // with the coach's note on this one.
              const slower = byId("session-slower") as HTMLButtonElement | null;
              // The stepper's − / + are `aria-disabled` when they cannot move (w3-attempt), never `disabled`.
              const nudge = slower && slower.getAttribute("aria-disabled") !== "true" ? slower : (byId("session-faster") as HTMLButtonElement | null);
              nudge?.click();
              await until("the next Take to be ready", ready, 20000);
            }
            if (stop === "playingAgain") {
              // Go again: straight into the next Take, whose order the last verdict chose.
              // That Take is watched as it runs, at its own tempo (mockIpc's beat loop).
              (window as unknown as { __SHOT_TAKE_WATCHED__?: boolean }).__SHOT_TAKE_WATCHED__ = true;
              big()?.click();
              await until("the next Take to run", () => !!byId("session-live"), 20000);
            }
            if (stop === "loop" || stop === "afterLoop") {
              await until("the loop's button", () => !!byId("session-loop"));
              byId("session-loop")?.click();
              await until("the loop", () => byId("session-loop-screen")?.dataset.phase === "looping");
              if (stop === "afterLoop") {
                big()?.click();
                await until("the ready screen after the loop", ready, 20000);
              }
            }
            if (stop === "recap") {
              await pressUntil(
                "the recap",
                () => {
                  // A pass below the pass rung offers to climb. Moving on is
                  // the way to the end of a five-minute Session from there.
                  const moveOn = byId("session-move-on");
                  (moveOn ?? big())?.click();
                },
                () => !!byId("session-recap"),
              );
            }
          }
        }
      }
    }
  }

  /**
   * A jam, loaded and part-way through its form.
   *
   * Driven by clicking, not by reaching into state: the library row and the
   * transport are the two things a person would press, and a shot taken
   * through any other door is a picture of a state the app cannot reach.
   */
  if (shot!.jam) {
    const rows = ".preset-sidebar-item.jam-item";
    /**
     * On a phone the library is a sheet, and it starts closed (M03b), so
     * the rows this waits for are not on screen until something opens it.
     * The bottom bar's library button is what a person would press, and it
     * is the same door the setlist shots already go through — pressed here
     * rather than in every jam scene's step list, because the jam driver
     * below is the thing that needs it.
     */
    // The phone's library is in the header's "⋯" while a tool is open
    // (w3-polish2 item 7), and the restore that opens this scene's tool lands
    // a moment after the mount (M7): wait for the tool's header, or the rows.
    const phone = !!document.querySelector(".mobile-tabs");
    await until(
      "the library or the tool's menu",
      () => !phone || !!document.querySelector(".main-header .header-more-wrap > button") || !!document.querySelector(rows),
    );
    let openedSheet = false;
    if (phone && !document.querySelector(rows)) {
      await openPhoneLibrary();
      openedSheet = true;
    }
    await until("the jam library", () => document.querySelectorAll(rows).length > shot!.jam!.row);
    (document.querySelectorAll(rows)[shot!.jam!.row] as HTMLElement).click();
    await until("the jam stage", () => !!document.querySelector(".jam-view"));
    // Loading from the sheet does not close it; its scrim does.
    if (openedSheet && document.querySelector(".sheet--library")) {
      document.querySelector<HTMLElement>(".sheet-scrim")?.click();
      await until("the library sheet to close", () => !document.querySelector(".sheet--library"));
    }

    const wanted = shot!.jam.bar ?? 1;
    if (wanted > 1) {
      await until("the transport", () => !!document.querySelector(".transport-play"));
      (document.querySelector(".transport-play") as HTMLButtonElement).click();
      // The mock's beat loop runs at the jam's own tempo, so this is a real
      // wait of real bars rather than a number poked into a counter.
      // By the sentence, not by an nth-child: the cells are grouped into the
      // form's sections, so the fifth BAR is the first child of the second
      // group and `:nth-child(5)` would match bar one of every group.
      await until(
        `bar ${wanted} of the form`,
        () => document.querySelector<HTMLElement>(".jam-timeline-where")?.dataset.bar === String(wanted),
        30000,
      );
    }

    /**
     * The two docked sheets (JAM_UX_DECISIONS A1, A8).
     *
     * Opened through the context bar's own buttons, which is the only door a
     * person has. Everything that used to be on the stage — the grooves, the
     * key, the kit, the meter — is behind the first of them now, so most of
     * the jam shots below start here.
     */
    if (shot!.jam.sheet) {
      // By the door's own id, not its label, so `?lng=` reaches it too.
      const door = `.jam-sheet-btn[data-sheet="${shot!.jam.sheet}"]`;
      await until("the context bar", () => !!document.querySelector(door));
      document.querySelector<HTMLElement>(door)!.click();
      await until(
        `the ${shot!.jam.sheet} sheet`,
        () => !!document.querySelector(`.jam-sheet[data-sheet="${shot!.jam!.sheet}"]`),
      );
    }

    if (shot!.jam.more) {
      await until("the MORE toggle", () => !!document.querySelector(".jam-more-toggle"));
      (document.querySelector(".jam-more-toggle") as HTMLElement).click();
      await until("the MORE block", () => !!document.querySelector(".jam-more-body"));
    }

    /**
     * W32 — the camera on the jam stage.
     *
     * Record the take first and the picture second, which is the order a
     * person does it in and the order the switches enforce: the camera's
     * chip is disabled until recording is on. Each has its own promise
     * the first time, and both are accepted here the way a person would.
     */
    if (shot!.jam.camera) {
      const accept = async (what: string, id: string) => {
        const where = `[aria-labelledby="${id}"] .unsaved-save`;
        await until(what, () => !!document.querySelector(where));
        (document.querySelector(where) as HTMLElement).click();
        await until(`${what} to be answered`, () => !document.querySelector(where));
      };
      await until(
        "the takes switch",
        () => !!document.querySelector('.jam-sheet [data-player="takes"] .jam-switch'),
      );
      (
        document.querySelector('.jam-sheet [data-player="takes"] .jam-switch') as HTMLElement
      ).click();
      await accept("the takes promise", "takes-intro-title");
      await until(
        "the camera switch",
        () => !!document.querySelector(".jam-camera-row .songs-camera-switch"),
      );
      (
        document.querySelector(".jam-camera-row .songs-camera-switch") as HTMLElement
      ).click();
      await accept("the camera promise", "camera-intro-title");
      // The stream has to be open before anything is measured: the preview
      // draws nothing at all until the camera actually answers.
      await until(
        "the camera preview",
        () => !!document.querySelector(".jam-camera-preview"),
        15000,
      );
    }

    /**
     * W33 — one take, opened to be watched back.
     *
     * The row's own button, by its position in the shelf. After the camera
     * block above, so a scene can film and then open a take in the same run.
     */
    if (typeof shot!.jam.watchTake === "number") {
      const which = shot!.jam.watchTake;
      await until("the takes shelf", () => !!document.querySelector(".jam-takes-list .jam-take"));
      /*
       * Pressed on every poll until it opens, rather than once.
       *
       * The shelf appears as soon as `list_takes` answers and settles a
       * moment later, when the folder's size arrives; a press that lands in
       * between is a press on a row React is about to replace, and it opens
       * nothing. A person pressing a button on a list that has finished
       * moving never meets this, and waiting for "finished moving" is a thing
       * the harness has no way to ask about — so it presses until the panel
       * is there, which is also what a person would do.
       */
      await until(
        "the watch panel",
        () => {
          const rows = [...document.querySelectorAll<HTMLElement>(".jam-takes-list .jam-take")];
          const open = rows[which]?.querySelector<HTMLElement>(".jam-take-share");
          if (!open) return false;
          if (open.getAttribute("aria-expanded") !== "true") open.click();
          return !!document.querySelector(".jam-watch-grid");
        },
        20000,
      );
    }

    /**
     * The chord sheet's page, its reading and its filter (A10).
     *
     * By the segment's option id, not by an index or its label: the order is
     * the data's to decide, and the label is the locale's (`?lng=`).
     */
    const pressInSheet = async (option: string) => {
      const where = `.jam-sheet .accent-option[data-option="${option}"]`;
      await until(`the "${option}" control`, () => !!document.querySelector(where));
      document.querySelector<HTMLElement>(where)!.click();
    };

    if (shot!.jam.cheatTab) await pressInSheet(shot!.jam.cheatTab);
    if (shot!.jam.chordPage) await pressInSheet(shot!.jam.chordPage);

    if (shot!.jam.chordCard !== undefined) {
      await until("the chord chart", () => !!document.querySelector(".jam-chord-card"));
      const cards = document.querySelectorAll<HTMLElement>(".jam-chord-card");
      cards[shot!.jam.chordCard].click();
      await until("the shapes row", () => !!document.querySelector(".jam-chord-shapes"));
    }

    if (shot!.jam.meter) {
      // The meter buttons are inside MORE on the setup sheet.
      await until("the meter control", () => !!document.querySelector(".jam-meters"));
      const meters = [...document.querySelectorAll<HTMLElement>(".jam-meters .jam-meter")];
      const wantedMeter = meters.find((b) => b.textContent?.trim() === shot!.jam!.meter);
      if (!wantedMeter) throw new Error(`no meter button "${shot!.jam.meter}"`);
      wantedMeter.click();
      await until("the rule-groove note", () => !!document.querySelector(".jam-meter-note"));
    }

    if (shot!.jam.editChords) {
      // The mode first, then the cell — the two presses a person makes.
      const editLink = '.jam-link[data-action="edit-changes"]';
      await until("the EDIT CHANGES link", () => !!document.querySelector(editLink));
      document.querySelector<HTMLElement>(editLink)!.click();
      await until(
        "the editable cells",
        () => !!document.querySelector(".jam-timeline-cell[data-editable]"),
      );
      const cells = document.querySelectorAll<HTMLElement>(".jam-timeline-cell");
      cells[shot!.jam.editChords - 1].click();
      await until("the chord picker", () => !!document.querySelector(".jam-chord-picker"));
    }

    if (shot!.jam.editor) {
      // The "make your own" card, which is the last one in the groove row and
      // the door a person actually opens the editor through.
      const cards = document.querySelectorAll(".jam-cards-groove .jam-card");
      (cards[cards.length - 1] as HTMLElement).click();
      await until("the editor grid", () => !!document.querySelector(".jam-editor__grid"));
    }

    if (shot!.jam.scrollTo) {
      await until(shot!.jam.scrollTo, () => !!document.querySelector(shot!.jam!.scrollTo!));
      document.querySelector(shot!.jam.scrollTo)!.scrollIntoView({ block: "start" });
      // One frame for the scroll to land before the capture is allowed.
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  /**
   * W35 — the scenes that photograph the LIST rather than the stage.
   *
   * Nothing is clicked: the subject is the sidebar. The wait is on the rows
   * being there, and on the Included heading when the shelf is seeding — the
   * seven pieces arrive asynchronously through the real importer, and a
   * capture taken before them is a picture of a list that is still filling.
   */
  if (shot!.songLibrary) {
    const rows = ".preset-sidebar-item.song-item";
    const wanted = shot!.songLibrary === "three" ? 3 : 1;
    await until("the song library", () => document.querySelectorAll(rows).length >= wanted);
    if (shot!.starterShelf) {
      await until("the shelf's heading", () => !!document.querySelector(".song-shelf-heading"));
    }
  }

  /**
   * A song, loaded and drawn.
   *
   * Through the library row, like the jam above. The wait is on the RENDERED
   * tab rather than on the view, because alphaTab lays the score out
   * asynchronously and a shot taken before `data-ready` is a picture of an
   * empty box — which is exactly the failure the layout suite is here to
   * notice, so it must not be the thing the suite itself photographs.
   */
  if (shot!.songs) {
    const rows = ".preset-sidebar-item.song-item";
    // The starter shelf is seeded asynchronously on a fresh store, so this
    // scene waits for all seven rather than for one — otherwise it could
    // click a row while six more were still arriving under it.
    const wanted = shot!.starterShelf ? 7 : shot!.songs.row + 1;
    await until("the song library", () => document.querySelectorAll(rows).length >= wanted);
    (document.querySelectorAll(rows)[shot!.songs!.row] as HTMLElement).click();
    await until("the songs stage", () => !!document.querySelector(".songs-view"));
    /*
     * Thirty seconds rather than fifteen for the engraving (W25).
     *
     * alphaTab lays a score out on this thread, and the layout suite runs
     * four workers at once — each of them engraving, and the camera scenes
     * also filming and decoding video. Fifteen seconds was enough for one
     * page at a time and failed about one run in twenty once there were four
     * camera scenes. A flaky gate is a gate people stop believing, and the
     * cost of waiting longer is nothing: a scene that IS going to build just
     * builds.
     */
    await until(
      "the drawn tab",
      () => !!document.querySelector(".songs-tab-host[data-ready]"),
      30000,
    );
    /*
     * And the band, which arrives after the tab does.
     *
     * The file's other tracks are read in a second pass and the engine send
     * is debounced, so the faders appear a moment after the score is drawn.
     * Without this wait the layout suite measures a stage that has a click
     * row and nothing else — which is the real narrow-window failure it is
     * here to catch, so it must not be the state it photographs.
     * Four rows since W28: the click, the guitar being learned (which is
     * now in the band, as the guide), the drums and the bass of
     * `SHOT_SONG_TEX`.
     */
    /*
     * W29 — and they are behind "More" now, so the wait has to open it.
     *
     * The band no longer has a row of its own on the strip: the strip is one
     * row and the faders are in the popover off it. So the scene presses
     * More, waits for the rows to be there, and presses it again — what is
     * photographed is still the stage with the panel closed, and the
     * guarantee is still the one this wait was written for, that the file's
     * other tracks have been read.
     */
    /*
     * How many lanes the file is going to produce: the click, plus one per
     * track. Four for the songs written for these pictures, which have a
     * guitar, a drum kit and a bass; `?song=band<N>` (W36 item 4) says its
     * own number, and a wait that held out for four over a two-part file
     * would never finish.
     */
    const partsAsked = /^band(\d+)$/.exec(
      new URLSearchParams(window.location.search).get("song") ?? "",
    );
    const wantLanes = partsAsked ? Number(partsAsked[1]) + 1 : 4;
    await pressUntil(
      "the rest of the strip",
      () => {
        // Only ever OPENS it: the chip is a toggle, and a press repeated
        // every 400 ms until the band arrives would spend half its tries
        // closing the panel it had just opened.
        if (document.querySelector(".songs-more-pop")) return;
        document.querySelector<HTMLElement>(".songs-more-chip")?.click();
      },
      () => document.querySelectorAll(".songs-band-lane").length >= wantLanes,
    );
    document.querySelector<HTMLElement>(".songs-more-chip")?.click();
    await until("the strip's panel to close", () => !document.querySelector(".songs-more-pop"));

    if (shot!.songs.section) {
      const chips = [...document.querySelectorAll<HTMLElement>(".songs-section-chips .songs-chip")];
      const chip = chips.find((c) => c.textContent?.trim() === shot!.songs!.section);
      if (!chip) throw new Error(`no section chip called "${shot!.songs.section}"`);
      chip.click();
    }
    /**
     * A pass, and the verdict at the end of it.
     *
     * Pressed, not poked: the transport button and then the transport button
     * again, which is the only route a person has to a review. The mocked
     * analyzer answers the forced segment close with a pass over the
     * schedule the app itself derived, so what is photographed is the
     * shipping review drawing shipping blocks.
     */
    /**
     * W21 — the camera, on, before the pass.
     *
     * Pressed like everything else here: the switch on the strip, then "Turn
     * the camera on" in the promise, which is the only route a person has.
     * `--use-fake-ui-for-media-stream` answers the browser's own prompt and
     * `--use-fake-device-for-media-stream` supplies the picture, so what runs
     * from here is the shipping `getUserMedia`, the shipping `MediaRecorder`
     * and the shipping chunk pipe.
     */
    if (shot!.songs.camera) {
      // W29 — the switch is inside "More" now, with the record switch it
      // belongs to. The panel is opened first, exactly as a person does it.
      await pressUntil(
        "the rest of the strip",
        () => {
          if (document.querySelector(".songs-more-pop")) return;
          document.querySelector<HTMLElement>(".songs-more-chip")?.click();
        },
        () => !!document.querySelector(".songs-camera-switch"),
      );
      (document.querySelector(".songs-camera-switch") as HTMLButtonElement).click();
      await until("the camera promise", () => !!document.querySelector(".jam-takes-card"));
      const accept = document.querySelectorAll<HTMLElement>(".unsaved-save");
      if (accept.length === 0) throw new Error("no way to accept the camera promise");
      accept[accept.length - 1].click();
      // The stream has to be open before the transport starts, or the pass
      // records nothing and the review has no picture to draw.
      await until("the camera preview", () => !!document.querySelector(".songs-camera-preview"), 15000);
    }

    const filming = shot!.songs.camera === true;
    if (shot!.songs.review) {
      await until("the transport", () => !!document.querySelector(".transport-play"));
      const transport = document.querySelector(".transport-play") as HTMLButtonElement;
      transport.click();
      // Long enough for the schedule to have been pushed and a bar to pass —
      // and, with the camera on, for `MediaRecorder` to have produced at least
      // one timeslice of video (`CHUNK_MS`).
      await new Promise((r) => setTimeout(r, filming ? 3200 : 400));
      transport.click();
      await until("the review", () => !!document.querySelector(".songs-review"), 20000);
      if (filming) {
        // The picture, with something in it: `readyState >= 1` is the element
        // having metadata, which is the difference between a video box and a
        // video. Without this the suite would measure an empty frame, which is
        // exactly the failure it exists to notice.
        await until(
          "the picture",
          () => {
            const video = document.querySelector<HTMLVideoElement>(".songs-take-video-picture");
            return !!video && video.readyState >= 1;
          },
          20000,
        );
      }
      /**
       * W25 — "Save as a video", opened and optionally made.
       *
       * Pressed, like everything else here. `make` then waits for the path
       * the mocked save dialog answered with to appear on screen, which is
       * the app's own way of saying the file is written — real time, so the
       * wait is as long as the clip.
       */
      if (shot!.songs.clip) {
        await pressUntil(
          '"Save as a video"',
          () => document.querySelector<HTMLElement>(".songs-clip-open")?.click(),
          () => !!document.querySelector(".songs-clip-options"),
        );
        // ...and brought into view, the way pressing a disclosure at the
        // bottom of a scrolling panel leaves it: the review's body scrolls,
        // and the choices are under the whole video pane.
        document.querySelector(".songs-clip")?.scrollIntoView({ block: "end" });
        await new Promise((r) => requestAnimationFrame(r));
        if (shot!.songs.clip === "make") {
          (document.querySelector(".songs-clip-go") as HTMLButtonElement).click();
          await until(
            "the finished clip",
            () => !!(window as unknown as { __SHOT_CLIP__?: unknown }).__SHOT_CLIP__,
            120000,
          );
          // The done state: where it went, and the places to put it.
          await until("where it went", () => !!document.querySelector(".songs-clip-done"), 10000);
          document.querySelector(".songs-clip-done")?.scrollIntoView({ block: "end" });
          await new Promise((r) => requestAnimationFrame(r));
        }
      }

      /**
       * W25 — then and now, scrolled to.
       *
       * The two takes are a block of the coach's answer, and the answer is
       * under the whole video pane inside a body that scrolls. Waited for
       * rather than assumed: the pair comes from a read of the store and the
       * shelf, so a scene that photographed before it landed would photograph
       * a review with no comparison in it — which is a real state and not
       * this one.
       */
      if (shot!.songs.compare) {
        await until("the two takes", () => !!document.querySelector(".songs-compare"), 20000);
        document.querySelector(".songs-compare")?.scrollIntoView({ block: "center" });
        await new Promise((r) => requestAnimationFrame(r));
      }

      if (shot!.songs.openMore) {
        /*
         * Pressed until it takes, rather than pressed once and hoped for.
         *
         * `until` resolves the frame the review appears, which is not
         * necessarily the frame its own disclosure is ready to be pressed —
         * and with four Playwright workers each engraving a score at the same
         * time, "not necessarily" became "one run in four". A person whose
         * press does not take presses again; so does this.
         */
        await pressUntil(
          '"what else"',
          () => document.querySelector<HTMLElement>(".songs-review-more .songs-link")?.click(),
          () => !!document.querySelector(".songs-review-others"),
        );
      }
    }

    /**
     * A portion, dragged out across the tab.
     *
     * Real pointer events on the real overlay, so what is photographed is the
     * gesture a player makes: down on the first bar, across to the last, up.
     * The coordinates come from alphaTab's own bounds for those printed bars
     * — the same lookup the stage hit-tests with — because there is no other
     * way to know where bar five is on a page that has just been engraved.
     */
    if (shot!.songs.select) {
      const { fromBar, toBar } = shot!.songs.select;
      await until("the selection overlay", () => !!document.querySelector(".songs-tab-overlay[data-ready]"));
      const overlay = document.querySelector(".songs-tab-overlay") as HTMLElement;
      const box = overlay.getBoundingClientRect();
      const api = (
        window as unknown as {
          __SONGS_TAB_API__?: {
            renderer?: {
              boundsLookup?: {
                findMasterBarByIndex(index: number): {
                  visualBounds: { x: number; y: number; w: number; h: number };
                } | null;
              } | null;
            };
          };
        }
      ).__SONGS_TAB_API__;
      const lookup = api?.renderer?.boundsLookup;
      if (!lookup) throw new Error("the tab has no bounds lookup to select against");
      const midOf = (printedBar: number) => {
        const bounds = lookup.findMasterBarByIndex(printedBar - 1);
        if (!bounds) throw new Error(`bar ${printedBar} was not engraved`);
        const b = bounds.visualBounds;
        return { x: box.left + b.x + b.w / 2, y: box.top + b.y + b.h / 2 };
      };
      const from = midOf(fromBar);
      const to = midOf(toBar);
      const send = (type: string, at: { x: number; y: number }) =>
        overlay.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: at.x,
            clientY: at.y,
            button: 0,
            pointerId: 1,
          }),
        );
      /*
       * A frame between each event, because a drag is three renders.
       *
       * The press puts a drag in React state, the move reads it, and the
       * release turns it into a selection. Fired back to back in one tick the
       * move runs against a state React has not committed — which is a real
       * pointer sequence no human can produce, and it made this scene fail
       * about one run in four under four Playwright workers.
       */
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      /*
       * Dragged until it takes, rather than dragged once and hoped for.
       *
       * The same lesson "what else" taught this file: with four Playwright
       * workers each engraving a score at the same time, a frame is not a
       * guarantee that React has committed, and a move that runs against an
       * uncommitted press does nothing. A person whose drag does not take
       * does it again; so does this.
       */
      for (let attempt = 0; attempt < 8; attempt++) {
        send("pointerdown", from);
        await frame();
        send("pointermove", to);
        await frame();
        window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
        await frame();
        if (document.querySelectorAll(".songs-tab-band").length > 0) break;
      }
      await until(
        `bars ${fromBar}–${toBar} chosen`,
        () => document.querySelectorAll(".songs-tab-band").length > 0,
      );
    }

    /**
     * And keep it under a name, the way a person does: press, type, Enter.
     *
     * W29 — "Save this part" is in the strip's "More" panel now, with the
     * rest of what you set once rather than reach for mid-bar, so the panel
     * is opened first and closed again afterwards.
     */
    if (shot!.songs.keepAs) {
      await pressUntil(
        "the rest of the strip",
        () => {
          if (document.querySelector(".songs-more-pop")) return;
          document.querySelector<HTMLElement>(".songs-more-chip")?.click();
        },
        () => !!document.querySelector(".songs-portion-save"),
      );
      await pressUntil(
        "the keep button",
        () => document.querySelector<HTMLElement>(".songs-portion-save")?.click(),
        () => !!document.querySelector(".songs-portion-name-input"),
      );
      const input = document.querySelector<HTMLInputElement>(".songs-portion-name-input")!;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      setter.call(input, shot!.songs.keepAs);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await until("the kept portion", () => !!document.querySelector(".songs-portion-chip"));
      // The panel goes away again: what is photographed is the stage, with
      // the named portion beside the sections on the strip.
      document.querySelector<HTMLElement>(".songs-more-chip")?.click();
      await until("the strip's panel to close", () => !document.querySelector(".songs-more-pop"));
    }

    /**
     * The band playing, and nothing stopped.
     *
     * Pressed rather than poked, like the review above, and left running: the
     * whole question this scene answers is whether what A13 puts on the stage
     * is on SCREEN with the transport going, and a stage photographed at rest
     * cannot answer it.
     */
    if (shot!.songs.playing && !shot!.songs.review) {
      await until("the transport", () => !!document.querySelector(".transport-play"));
      (document.querySelector(".transport-play") as HTMLButtonElement).click();
      // Long enough for the schedule to be pushed and the count to be over,
      // so the cursor is on the page rather than a number over it.
      await until(
        "the transport running",
        () => !!document.querySelector(".transport-play.playing"),
      );
      await new Promise((r) => setTimeout(r, 400));
    }

    /**
     * The takes shelf — two presses now (W29 item 3).
     *
     * The strip is one row, and the record switch went into "More" with the
     * camera and the band. So the panel is opened first and the shelf's own
     * switch is pressed inside it; the shelf is portalled to the body, so
     * what is photographed is the list, with the panel behind it.
     */
    if (shot!.songs.takes) {
      await pressUntil(
        "the rest of the strip",
        () => {
          if (document.querySelector(".songs-more-pop")) return;
          document.querySelector<HTMLElement>(".songs-more-chip")?.click();
        },
        () => !!document.querySelector(".songs-takes-opener"),
      );
      await pressUntil(
        "the takes shelf",
        () => document.querySelector<HTMLElement>(".songs-takes-opener")?.click(),
        () => !!document.querySelector(".songs-takes-pop"),
      );
    }

    if (shot!.songs.picker) {
      // The track picker, reached the only way a person reaches it — by
      // bringing a file in. The input is the view's own.
      const input = document.querySelector<HTMLInputElement>(".songs-file-input");
      if (!input) throw new Error("no file input on the songs view");
      const bytes = new TextEncoder().encode(shot!.songs.picker);
      const file = new File([bytes], "Picker.alphatex", { type: "text/plain" });
      const data = new DataTransfer();
      data.items.add(file);
      input.files = data.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await until("the track picker", () => !!document.querySelector(".songs-picker"));
    }
  }

  /**
   * A download, caught and offered (W19, `SONGS.md` S0.9).
   *
   * Nothing is pressed: the whole point of the feature is that it appears
   * without being asked for. The wait is on the shipping banner, so a scene
   * that photographed the screen before the event landed would fail here
   * rather than quietly measure a strip that is not there.
   */
  if (shot!.downloadOffer) {
    await until("the songs stage", () => !!document.querySelector(".songs-view"));
    await until("the download offer", () => !!document.querySelector(".songs-offer"));
  }

  /**
   * A setlist, loaded and open in the paragraph.
   *
   * By clicking the library row, like the jam above and for the same reason:
   * a shot taken through any other door is a picture of a state the app
   * cannot reach.
   */
  if (shot!.setlist) {
    const rows = ".preset-sidebar-item.setlist-item";
    await until(
      "the setlist library",
      () => document.querySelectorAll(rows).length > shot!.setlist!.row,
    );
    (document.querySelectorAll(rows)[shot!.setlist!.row] as HTMLElement).click();
    await until("the setlist paragraph", () => !!document.querySelector(".setlist-paragraph"));

    if (shot!.setlist.scrollTo) {
      await until(shot!.setlist.scrollTo, () => !!document.querySelector(shot!.setlist!.scrollTo!));
      document.querySelector(shot!.setlist.scrollTo)!.scrollIntoView({ block: "start" });
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  if (shot!.settings) {
    // The rail's Settings button, by its label — the same press a person
    // makes. `view` becomes "settings" and the sheet covers the mode.
    //
    // Through `i18n.t` rather than the literal "settings", because `?lng=`
    // means the label on that button is whatever the locale says it is, and
    // a scene that cannot find its own button reads as "timed out waiting
    // for the settings panels" half a minute later.
    await until("the rail", () => !!document.querySelector(".rail-action"));
    const wanted = i18n.t("tooltip.settings").toLowerCase();
    const button = [...document.querySelectorAll<HTMLElement>(".rail-action")].find(
      (b) => (b.getAttribute("aria-label") ?? "").toLowerCase().includes(wanted),
    );
    if (!button) throw new Error("no Settings button on the rail");
    button.click();
    await until("the settings panels", () => !!document.querySelector(".settings-section"));
    if (shot!.settings.update === "available") {
      await until("the update banner", () => !!document.querySelector(".update-banner"));
    }
  }

  if (shot!.zen) {
    // The rail's Zen button, by its own action id. Desktop reaches Zen from
    // the rail; the phone build from its bottom tab bar. Not by the tour's
    // anchor: "Open widget" carries it too and is drawn first, before the
    // tool view the Zen button waits for has mounted — so the old wait
    // pressed the widget and the Zen canvas never came (QA 2026-11-17 #26).
    // The phone's is in the header's "⋯" (w3-polish2 item 7): open the menu
    // first when the row is not drawn yet.
    const zenButton = '.rail-action[data-action="zen"], .header-more-zen';
    await pressUntil(
      "the Zen button",
      () => {
        const zen = document.querySelector<HTMLButtonElement>(zenButton);
        if (zen) zen.click();
        else document.querySelector<HTMLButtonElement>(".main-header .header-more-wrap > button")?.click();
      },
      () => !!document.querySelector("[data-zen-style]"),
    );
  }

  if (shot!.tour) {
    // From Settings, as a player does: the rail (or the phone's tab bar),
    // then the tour's own row. Then Next, one press per stop.
    const kind = shot!.tour;
    const settingsButton = () =>
      document.querySelector<HTMLElement>('.rail-action[data-action="settings"], .mobile-tabs button[data-tab="settings"]') ??
      [...document.querySelectorAll<HTMLElement>(".rail-action")].find((b) =>
        (b.getAttribute("aria-label") ?? "").toLowerCase().includes(i18n.t("tooltip.settings").toLowerCase()),
      ) ??
      null;
    await pressUntil("Settings", () => settingsButton()?.click(), () => !!document.querySelector(".settings-section"));
    const label = i18n.t(kind === "learn" ? "settings.general.takeTour" : "settings.general.takeToolsTour");
    const row = () =>
      [...document.querySelectorAll<HTMLElement>(".setting-row")].find(
        (r) => r.querySelector("label")?.textContent === label,
      );
    await pressUntil(
      "the tour",
      () => row()?.querySelector<HTMLButtonElement>("button")?.click(),
      () => !!document.querySelector('[data-testid="tour-overlay"]'),
    );
    const want = Number(params.get("tourStop") ?? 0);
    for (let n = 0; n < want; n++) {
      const at = () => document.querySelector('[data-testid="tour-overlay"]')?.getAttribute("data-index");
      const before = at();
      document.querySelector<HTMLButtonElement>(".tour-btn-primary")?.click();
      await until(`tour stop ${n + 2}`, () => at() !== before);
    }
    // The stop's target is found and the card has stopped moving.
    await until("the tour's target", () => !!document.querySelector(".tour-ring"));
    await new Promise((r) => setTimeout(r, 500));
  }

  // Web fonts decide the metrics of every label in the picture, and a capture
  // taken before they land is a screenshot of the fallback stack.
  await document.fonts.ready;
  await assertThemeFontLoaded();

  // Two frames after the last mutation: one for React to commit, one for the
  // compositor to paint it.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  window.__SHOT_READY__ = true;
}

if (shot && !shot.stage && !shot.tabstrip) {
  // The neck stage's live controller, for the layout specs that ask what view
  // a screen gave it (the runway's straight-on neck).
  (window as unknown as { __NECK__?: typeof stageDebug }).__NECK__ = stageDebug;
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    // No StrictMode: its double-invoked effects make the transport fire twice,
    // and a screenshot wants one pass through the app's startup, not two.
    <App />,
  );

  drive().catch((err) => {
    window.__SHOT_ERROR__ = String(err?.message ?? err);
  });
}
