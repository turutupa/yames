/**
 * The coach's tools, hosted: the one `CoachToolHost` (`src/coach/tools/host.ts`),
 * built in `MainWindow` by one call (leg t1a1).
 *
 * Built ONCE, on the first render, and never again: every member reads the
 * latest values through a ref, so the object (and anything holding it) is the
 * same across the window's re-render on every beat. `useCoachToolHost.test.tsx`
 * renders it through a run of beats and holds the identity.
 *
 * t1a1 wired where the player is and going somewhere (the `go` tools); t1a2
 * wired the `confirm` tools' doors: the Session's actions, Today's minutes,
 * focus and swaps, the jams and presets (behind the window's unsaved-work
 * gate), the click, and the safe settings' own setters. c4a1 wired `goal` /
 * `setGoal` and the `coachSuggestions` setting to the coach's stored keys
 * (`src/coach/store.ts`: `coach.goal`, `coach.suggestions`), read once on
 * mount; until that read has finished they answer "notWiredYet". `loopAsk` /
 * `loopBars` reach the Session's loop through `startLoop(bars)` since leg
 * lb1. No member is a stub any more.
 *
 * Review fixes (t1a2b): band volume is read and written as the STORED choice
 * (`bandChoice`, `"auto"` for none, put back as `null`); `sounding(target)`
 * knows Settings is an overlay and reads the mode under it; a load reports
 * `"asked"` when the unsaved-work question opened instead.
 */
import { useEffect, useRef } from "react";
import type { Jam } from "../../jam/types";
import {
  BAND_VOLUME_AUTO,
  notWiredHost,
  setCoachToolHost,
  SETTINGS_SECTIONS,
  type CoachToolHost,
  type SafeSettingKey,
  type SafeSettingOption,
  type SafeSettingValue,
} from "../../coach/tools/host";
import { coachUndoRunning } from "../../coach/tools/run";
import {
  coachGoalKnown,
  coachStored,
  coachStoredLoaded,
  coachStoredUnread,
  loadCoachStored,
  saveGoal,
  saveSuggestions,
} from "../../coach/store";
import i18n, { getLanguages } from "../../i18n";
import { listPresets as listPresetsIpc, storeSave } from "../../ipc";
import { findExercise } from "../../session/packs";
import { addRecipeToMyExercises, undoAddedRecipe } from "../../session/myExerciseDoor";
import { finisherOn, finisherState, finisherStored, loadFinisher, setFinisherToday, undoFinisherPress } from "../../session/finisherToday";
import { bigAction, loopAsked, tempoNudges } from "../../session/runner";
import { gradedRungs } from "../../session/ladder";
import { THEMES } from "../../themes";
import type { Preset, Subdivision, VoiceMode } from "../../types";
import type { MainView } from "../main-window/MainHeader";
import type { PathsPlace } from "../main-window/hooks/usePathsPlace";
import type { PracticeView } from "../session/highway/runwayModel";
import type { SessionRun } from "../session/hooks/useSessionRun";
import { noteAskJamTake, noteAskLoad } from "./askTools";
import { notePinsTakeChanged } from "./pinShape";
import type { PresetApplied } from "./coachPresetLoad";

/** The safe settings the window holds (the rest are the Session's, or the hook's own: the language). */
export type CoachToolSettingsInput = {
  theme: string;
  /** The `set_theme` IPC, as Settings calls it. */
  setTheme: (theme: string) => void;
  /** The count-in switch of the transport on screen (`countInIsOn`). */
  countIn: boolean;
  /** `MainWindow.toggleCountIn`: it writes where the screen keeps it (the jam, the setlist, the song, the click). */
  toggleCountIn: () => void;
  coachVoice: VoiceMode;
  setCoachVoice: (mode: VoiceMode) => void;
  /** Voice can be turned on: a model tier is on and a voice is installed (Settings' own condition). */
  voiceAvailable: boolean;
};

export type CoachToolHostInput = {
  view: MainView;
  /**
   * `useTabRouting`'s mode: the view, except under Settings, where it is the
   * mode Settings covers (what plays under it). Left out: the view.
   */
  mode?: MainView;
  /** `useTabRouting`'s, the rail's. */
  setView: (view: MainView) => void;
  pathsPlace: PathsPlace;
  session: SessionRun;
  /** The instrument id the player chose (`"bass"`, `"electric-guitar"`, …). */
  instrument: string;
  jams: readonly Jam[];
  /**
   * `useJamSession().loadJam` behind the window's unsaved-work gate
   * (`guarded`): `"asked"` when the gate's question opened instead.
   */
  loadJam: (jam: Jam) => "done" | "asked";
  /** The engine plays (the click, a jam's band, a song). */
  isPlaying: boolean;
  /** A jam take is being written (`useJamTakes().recording`; leg chip1b). Left out: no. */
  jamTakeRunning?: boolean;
  /** The engine's speed ramp runs (the Drill's, `state.speedRamp.active`; leg chip1c). Left out: no. */
  speedRampRunning?: boolean;
  /** The tool screens' tempo, and `handleBpmChange` (clamped; on the jam tab it edits the jam). */
  tempo: number;
  setTempo: (bpm: number) => void;
  subdivision: Subdivision;
  /** The `set_subdivision` IPC. */
  setSubdivision: (subdivision: Subdivision) => void;
  /**
   * `handleLoadPreset` behind the unsaved-work gate, the preset re-read from
   * the store first (one deleted since is not applied): `"asked"` when the
   * gate's question opened instead. `applied` hears how it went once the
   * preset has been applied (`coachPresetLoad.ts`): true: every step applied;
   * false: gone or unreadable, nothing applied; "failed": a step failed.
   */
  loadPreset: (preset: Preset, applied?: (ok: PresetApplied) => void) => "done" | "asked";
  settings: CoachToolSettingsInput;
  /** The saved presets (the `list_presets` IPC). A test passes its own. */
  listPresets?: () => Promise<Preset[]>;
};

/**
 * When Settings opens it scrolls itself to the top on its own timer, so one
 * early scroll is overwritten: the same three nudges `MainWindow`'s
 * "Pick a voice" detour uses.
 */
const SCROLL_NUDGES_MS = [80, 260, 520];

const PRACTICE_VIEWS: readonly PracticeView[] = ["neck", "runway", "tab"];

/** The screens `handleLoadPreset` opens (an older store may hold neither). */
const isPresetView = (view: unknown): view is "beat" | "drill" => view === "beat" || view === "drill";
const ON_OFF: readonly SafeSettingOption[] = [
  { value: false, names: ["off"] },
  { value: true, names: ["on"] },
];
/** Suggestions: on, or "Only when I ask" (DESIGN 6.6), which the tool words as off. */
const SUGGESTIONS_OPTIONS: readonly SafeSettingOption[] = [
  { value: false, names: ["off", "only when I ask", "when I ask", "asked"] },
  { value: true, names: ["on"] },
];

/** `coach.suggestions` read, and read without a failure: only then is "from" in a proposal true. */
const suggestionsKnown = () => coachStoredLoaded() && !coachStoredUnread("suggestions");

export function buildCoachToolHost(latest: { readonly current: CoachToolHostInput }): CoachToolHost {
  const session = () => latest.current.session;
  const pathOf = (pathId: string) => {
    const path = session().paths.find((p) => p.id === pathId);
    // The tools resolve against these same Paths first: a miss here is a Path that just went.
    if (!path) throw new Error(`no Path ${pathId}`);
    return path;
  };
  const exerciseOf = (pathId: string, exerciseId: string) => {
    const path = pathOf(pathId);
    const hit = findExercise(path, exerciseId);
    if (!hit) throw new Error(`no Exercise ${exerciseId} on ${pathId}`);
    return { path, ...hit };
  };

  // The presets live in the store, behind an IPC call; the host reads a copy,
  // fetched on mount and again at every read, so a preset saved a moment ago
  // is there by the press.
  let presets: Preset[] | null = null;
  const refreshPresets = () => {
    void (latest.current.listPresets ?? listPresetsIpc)()
      .then((list) => {
        presets = list;
      })
      .catch(() => {});
  };

  const safeSetting = (key: SafeSettingKey): SafeSettingValue | "notWiredYet" => {
    const { settings } = latest.current;
    switch (key) {
      case "theme":
        return settings.theme;
      case "language":
        return i18n.resolvedLanguage ?? i18n.language;
      case "practiceView":
        return session().practiceView;
      case "bandVolume":
        // The stored choice, not `bandVolume` (derived for the screen on show).
        return session().bandChoice ?? BAND_VOLUME_AUTO;
      case "countIn":
        return settings.countIn;
      case "coachVoice":
        return settings.coachVoice === "voice";
      case "coachSuggestions":
        // `coach.suggestions` (c4a1): on, or "Only when I ask" (off). Not read yet, or its read failed
        // (c4a1b): unknown, so no proposal "from" a value nobody read.
        return suggestionsKnown() ? coachStored().suggestions === "on" : "notWiredYet";
    }
  };

  return {
    ...notWiredHost(),
    sounding: (target) => {
      const { isPlaying, view } = latest.current;
      // The mode playing: under Settings, the one it covers (`useTabRouting`).
      const mode = latest.current.mode ?? view;
      // A Session's own sound is not this: the Session refuses the tools that leave it.
      if (!isPlaying || mode === "session") return null;
      // Settings is an overlay, and the mode playing is where the sound already is: neither stops it.
      if (target !== undefined && (target === "settings" || target === mode)) return null;
      return mode === "jam" ? "band" : mode === "songs" ? "song" : "click";
    },
    previewPlan: (change) => session().previewPlan(change),
    startToday: (at) => {
      const started = at === null ? session().actions.startToday() : session().actions.startTodayAt(at);
      return started === "held" ? "held" : "done";
    },
    // The Step page's Play has no tempo: `play_exercise` says where it starts, and passes null.
    playExercise: (pathId, exerciseId) => {
      const { path, step, exercise } = exerciseOf(pathId, exerciseId);
      session().actions.playExercise(path, step, exercise);
      return "done";
    },
    tempo: () => (session().run.phase !== "idle" ? session().run.bpm : latest.current.tempo),
    setTempo: (bpm) => {
      // In a Session the tempo is a rung, moved by `nudgeTempo`; this is the tool screens'.
      if (session().run.phase !== "idle") throw new Error("setTempo in a Session");
      latest.current.setTempo(bpm);
      return "done";
    },
    nudgeTempo: (direction) => {
      if (direction === "slower") session().actions.slower();
      else session().actions.faster();
      return "done";
    },
    nudges: () => {
      const can = tempoNudges(session().run, session().exercise);
      return { slower: can.slower, faster: can.faster };
    },
    // Leg w3-askoff (Ask with the model Off): a graded rung several steps away, as that many
    // Slower / Faster presses through the Session's own doors (each one a rung, as the reducer
    // moves it), so nothing new reaches the run. Only between Takes, on an Exercise, never a Test out.
    setRung: (bpm) => {
      const { run, exercise } = session();
      if (!exercise || (run.phase !== "ready" && run.phase !== "result")) return "notWiredYet";
      const rungs = gradedRungs(exercise);
      if (!rungs.includes(bpm)) return "notWiredYet";
      const can = tempoNudges(run, exercise);
      const down = bpm < run.bpm;
      if (down ? !can.slower : !can.faster) return "notWiredYet";
      const presses = rungs.filter((r) => (down ? r < run.bpm && r >= bpm : r > run.bpm && r <= bpm)).length;
      for (let i = 0; i < presses; i += 1) {
        if (down) session().actions.slower();
        else session().actions.faster();
      }
      return presses > 0 ? "done" : "notWiredYet";
    },
    // Leg w3-askoff: the big button, only while it plays the Take (a typed "start" on the ready screen).
    pressStart: () => {
      const { run, exercise } = session();
      if (run.phase !== "ready" || bigAction(run, exercise).kind !== "playTake") return "notWiredYet";
      session().actions.go();
      return "done";
    },
    // The Session's loop of bars as printed (leg lb1): the same check `startLoop(bars)` makes.
    loopAsk: (fromBar, toBar) => {
      const asked = loopAsked(session().run, session().exercise, fromBar, toBar);
      if ("refused" in asked) return { refused: asked.refused };
      const { fromBar: from, toBar: to, bpm, id, variantSeed } = asked.loop;
      return { fromBar: from, toBar: to, bpm, loopId: id, variantSeed: variantSeed ?? null };
    },
    // `startLoop` answers null only when the reducer took the loop (lb1b L4): only then "done".
    loopBars: (fromBar, toBar) => session().actions.startLoop({ fromBar, toBar }) ?? "done",
    // My exercises (leg t2c): the store's one writer, through `myExerciseDoor.ts`.
    addMyExercise: (recipe, addedAt) => addRecipeToMyExercises(recipe, addedAt),
    undoAddedExercise: (key, addedAt) => undoAddedRecipe(key, addedAt),
    // Today's finisher (c5a1b): the key's one writer, by the plan's own clock (`todayNow`,
    // which moves the plan to a new day first, so the press and Today agree on the day).
    // Read by the plan's clock too (c5a1bb, review L2): Today, the Jam row and a proposal agree across midnight.
    finisherToday: () => (finisherState() === "read" ? finisherOn(finisherStored(), session().planClock) : "notWiredYet"),
    makeFinisher: (jamId, title, token) => setFinisherToday({ jamId, title }, token, session().actions.todayNow()),
    undoFinisher: (token) => undoFinisherPress(token),
    findEdge: (pathId, exerciseId) => {
      const { path, step, exercise } = exerciseOf(pathId, exerciseId);
      session().actions.findEdge(path, step, exercise);
      return "done";
    },
    testOut: (pathId, stepId) => {
      const path = pathOf(pathId);
      const step = path.steps.find((s) => s.id === stepId);
      if (!step) throw new Error(`no Step ${stepId} on ${pathId}`);
      session().actions.testOut(path, step);
      return "done";
    },
    swapOptions: (index, choice) => session().actions.swapOptionsAt(index, choice),
    confirmSwap: (index, replacement) => {
      session().actions.confirmSwap(index, replacement);
      return "done";
    },
    undoSwap: (index) => {
      session().actions.undoSwap(index);
      return "done";
    },
    setMinutes: (minutes) => {
      session().setMinutes(minutes);
      return "done";
    },
    setTodayFocus: (focus) => {
      session().setTodayFocus(focus);
      return "done";
    },
    followPath: (pathId, level) => (session().actions.startPath(pathOf(pathId), level) === "cap" ? "cap" : "done"),
    loadJam: (jamId) => {
      const jam = latest.current.jams.find((j) => j.id === jamId);
      if (!jam) throw new Error(`no jam ${jamId}`);
      return latest.current.loadJam(jam) === "asked" ? "asked" : "done";
    },
    presets: () => {
      refreshPresets();
      return presets ? presets.map((p) => ({ id: p.id, name: p.name, ...(isPresetView(p.view) ? { view: p.view } : {}) })) : "notWiredYet";
    },
    loadPreset: (presetId, applied) => {
      const preset = presets?.find((p) => p.id === presetId);
      if (!preset) throw new Error(`no preset ${presetId}`);
      return latest.current.loadPreset(preset, applied) === "asked" ? "asked" : "done";
    },
    clickSubdivision: () => latest.current.subdivision,
    setClickSubdivision: (subdivision) => {
      latest.current.setSubdivision(subdivision);
      return "done";
    },
    safeSetting,
    safeSettingOptions: (key) => {
      switch (key) {
        case "theme":
          return THEMES.map((theme) => ({ value: theme.id, names: [theme.id, theme.name] }));
        case "language":
          return getLanguages().map((lang) => ({ value: lang.code, names: [lang.code, lang.name] }));
        case "practiceView":
          return PRACTICE_VIEWS.map((view) => ({ value: view, names: [view] }));
        case "bandVolume":
          // A level is a percentage (`settings.ts` reads it); the one word is "the app chooses".
          return [{ value: BAND_VOLUME_AUTO, names: [BAND_VOLUME_AUTO] }];
        case "countIn":
          return ON_OFF;
        case "coachVoice":
          return latest.current.settings.voiceAvailable ? ON_OFF : ON_OFF.slice(0, 1);
        case "coachSuggestions":
          return suggestionsKnown() ? SUGGESTIONS_OPTIONS : "notWiredYet";
      }
    },
    setSafeSetting: (key, value) => {
      const { settings } = latest.current;
      switch (key) {
        case "theme":
          settings.setTheme(String(value));
          return "done";
        case "language":
          // As Settings → General does it: the strings now, the choice kept for the next start.
          void i18n.changeLanguage(String(value));
          void storeSave("language", String(value)).catch(() => {});
          return "done";
        case "practiceView":
          session().setPracticeView(value as PracticeView);
          return "done";
        case "bandVolume":
          session().setBandVolume(value === BAND_VOLUME_AUTO ? null : Number(value));
          return "done";
        case "countIn":
          if (Boolean(value) !== settings.countIn) settings.toggleCountIn();
          return "done";
        case "coachVoice": {
          const mode: VoiceMode = value ? "voice" : "silent";
          settings.setCoachVoice(mode);
          void storeSave("coachVoiceMode", mode).catch(() => {});
          return "done";
        }
        case "coachSuggestions":
          if (!suggestionsKnown()) return "notWiredYet";
          saveSuggestions(value ? "on" : "asked");
          return "done";
      }
    },
    // `coach.goal` (c4a1). Until it has been read, and when its read failed (c4a1b, L5), it is
    // unknown, not "no goal": no proposal, since one could replace a goal it never saw.
    goal: () => (coachGoalKnown() ? (coachStored().goal?.text ?? null) : "notWiredYet"),
    setGoal: (text) => {
      if (!coachGoalKnown()) return "notWiredYet";
      // Only a receipt's Undo puts a replaced goal back with its own date (c4a2b, L3).
      if (!saveGoal(text, Date.now(), { restore: coachUndoRunning() })) throw new Error("not a goal the store keeps");
      return "done";
    },
    view: () => latest.current.view,
    pathsAt: () => latest.current.pathsPlace.at,
    paths: () => latest.current.session.paths,
    instrument: () => (latest.current.instrument === "bass" ? "bass" : "guitar"),
    sessionActive: () => latest.current.session.run.phase !== "idle",
    jamTakeRunning: () => latest.current.jamTakeRunning === true,
    setView: (view) => latest.current.setView(view),
    movePaths: (at) => latest.current.pathsPlace.move(at),
    openSettingsSection: (section) => {
      latest.current.setView("settings");
      const id = SETTINGS_SECTIONS[section];
      for (const delay of SCROLL_NUDGES_MS) {
        setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "auto" }), delay);
      }
    },
    plan: () => latest.current.session.plan ?? null,
    minutes: () => latest.current.session.minutes,
    todayFocus: () => latest.current.session.todayFocus,
    progress: () => latest.current.session.progress,
    jams: () => latest.current.jams.map((jam) => ({ id: jam.id, name: jam.name })),
  };
}

export function useCoachToolHost(input: CoachToolHostInput): CoachToolHost {
  const latest = useRef(input);
  latest.current = input;
  const host = useRef<CoachToolHost | null>(null);
  if (host.current === null) host.current = buildCoachToolHost(latest);
  const built = host.current;
  useEffect(() => {
    // The presets' first copy, so the first `load_preset` finds them.
    built.presets();
    // The coach's stored keys (read only; nothing is written until a press).
    void loadCoachStored().catch(() => {});
    // Today's finisher (c5a1b): read only, so a proposal can say what it replaces.
    void loadFinisher();
    setCoachToolHost(built);
    return () => setCoachToolHost(null);
  }, [built]);
  // A jam take is a Take for a chip's Undo (leg chip1c, review chip1b MEDIUM): spent at its
  // start, drawn as plain lines at its end; once per flip, never per beat.
  const jamTakeRunning = input.jamTakeRunning === true;
  useEffect(() => {
    noteAskJamTake(jamTakeRunning);
    notePinsTakeChanged();
  }, [jamTakeRunning]);
  // A speed ramp moves the tempo with no press (review chip1b LOW 4): no chip Undo outlives its start.
  const speedRampRunning = input.speedRampRunning === true;
  useEffect(() => {
    if (speedRampRunning) noteAskLoad();
  }, [speedRampRunning]);
  return built;
}
