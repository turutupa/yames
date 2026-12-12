/**
 * What the screenshots are OF.
 *
 * One file, shared by the page that renders a shot and the script that
 * captures it, so the two can never disagree about what `?shot=drill` means.
 */
import type { CheatTab, ChordPage } from "../containers/jam/ChordSheet";

/**
 * Every theme in src/themes.ts, in that file's order.
 *
 * The dark themes come first and the light ones after, and the grouping is the
 * point: a swatch row that reads dark, dark, light, light, dark makes you hunt.
 * scenarios.test.ts asserts this matches `THEMES` element for element, not
 * just as a set — appending to the end rather than inserting into the right
 * group is exactly how it went wrong.
 */
export const SHOT_THEMES = [
  // dark
  "mono",
  "obsidian",
  "velvet",
  "neon",
  "aurora",
  "ash",
  "ember",
  // light
  "ivory",
  "arctic",
  "sand",
  "lavender",
  "prism",
  "manuscript",
] as const;

export type ShotTheme = (typeof SHOT_THEMES)[number];

/** What the mocked scorer reports for one Session Take. */
/** `nearMiss`: 83% against a bar of 85, the result the fairness question is for. */
/** `passSlip`: a pass in which the tune's first bar still slipped (bars 1 and 5), for P1's scene. */
/** `passWindow`: a pass measured on bars 2 onwards, bar 1 and the last bar slipped outside them (e2e finding 24). */
export type TakeRecipe = "pass" | "below" | "nearMiss" | "noCatch" | "passSlip" | "passWindow";

export interface Shot {
  /** `?shot=` value, and the folder under docs/img/. */
  id: string;
  /** `<theme>-<suffix>.webp` — the names the site and README already use. */
  suffix: string;
  /** Which of the app's two windows to mount. */
  window: "main" | "floating";
  /** The tab to open on. Absent for the widget, which has no tabs. */
  tab?: "beat" | "drill" | "jam" | "setlist" | "songs";
  /**
   * The learning side, driven to one screen by pressing what a player presses.
   *
   * `seed` is what the practice store holds, `take` is what the mocked analyzer
   * reports, and `stop` is the screen to photograph. A scene with this set opens
   * on Today; every other scene opens on its tool, as a player with "open on my
   * last tool" does, so none of them changed when Today became the front door.
   */
  session?: {
    /**
     * `three`: subscribed to three Paths (Alternate Picking, Sweep Picking and
     * Blues, made runnable for the scene), each played in the last days.
     * `none`: played Alternate Picking once, then unsubscribed from it, so no
     * Path is subscribed (QA 2026-11-17 #7).
     */
    /** `slipped`: `returning`, its last Take with per-bar figures in which the tune's first bar slipped (Today's line). */
    /**
     * The companion's seeds (c4b4; `companionSeed` in mockIpc.ts), one proactive
     * card each: `week` the look-back (three Sessions last week), `plateau` the
     * question, `milestone` the first Exercise passed yesterday, `levelDone` a
     * Level finished yesterday (its milestone, and the Path suggestion on Paths).
     */
    seed: "first" | "returning" | "back" | "three" | "none" | "ungraded" | "slipped" | "notebook" | "week" | "plateau" | "milestone" | "levelDone" | "noClean";
    /**
     * c5a2: a Songs passage of the library's first song came due three days
     * ago (`list_due`), bars 2 to 4 as played; Today's line names it.
     */
    songDue?: boolean;
    /** Today's focus (`session.todayFocus`): "mix" or a Path's id. Absent: the mix. */
    focus?: string;
    /** Paths switched out of the daily mix (`session.offMix`). */
    offMix?: string[];
    /** My exercises as stored (`myExercises`): `{ recipe, addedAt }` rows. */
    myExercises?: unknown[];
    /** t2e: recipe keys added to today (`myExercises.today`, stamped with today's day). */
    chosenToday?: string[];
    /** c5a1b: today's finisher, the starter jam with this index (`coach.finisher`, stamped with today's day). */
    finisherJam?: number;
    /** Paths unsubscribed from (`session.unsubscribed`), on top of what the seed says. */
    unsubscribed?: string[];
    /** On a result, answer "Was this grade fair?" before the photograph. */
    fair?: "yes" | "no";
    /**
     * After the first Take's verdict, press the big button ("Go again") this
     * many more times, each Take to its verdict (`take` as a list gives each
     * its recipe): the second and third time at the same place (c1c).
     */
    again?: number;
    minutes?: 5 | 10 | 15 | 20;
    /** One recipe for every Take, or one per Take in order, the last repeating. */
    take?: TakeRecipe | TakeRecipe[];
    stop:
      | "today"
      | "ready"
      | "playing"
      | "between"
      | "result"
      | "noCatch"
      /** One Take played, then the same again: the ready screen of a later Take, with the coach's note on the last one. */
      | "readyAgain"
      /** The Takes played, then Go again: the next Take running, with the order the last one chose (c4c). */
      | "playingAgain"
      /** After the Takes, "Loop the first bar" pressed: the loop running (c1c). */
      | "loop"
      /** The loop stopped again: back on the ready screen of the same Exercise. */
      | "afterLoop"
      /** A timed step (the warm-up), up and waiting for its Start. */
      | "timedReady"
      /** A timed step after its Start: the clock and the click running. */
      | "timed"
      | "recap"
      | "paths"
      | "path"
      | "step"
      | "progress"
      /** The Tools list, opened from the rail's Tools door. */
      | "tools"
      /** Find my edge from the Step page, after its first Take. */
      | "edge"
      /** Find my edge, Taken until it has found the edge. */
      | "edgeDone"
      /** w3-attempt: a Take started and stopped in bar 3, back on the ready screen as a practice try. */
      | "practiceTry"
      /** w3-attempt: three Takes stopped in bar 2 at one tempo: "Three tries at 80 · try 75?". */
      | "threeTries"
      /** w3-attempt: a Take played to its end, the scorer not answering: the frozen Take, "Scoring…". */
      | "scoring"
      /** A timed step paused after its Start. */
      | "timedPaused";
    /**
     * Presses of the stepper on the ready screen before anything else (w3-attempt):
     * negative is −, positive +. -20 is "down to the floor" on any ladder.
     */
    tempo?: number;
    /** With `path` and `exercise`: the tempo the player set on it last time (`chosenTempo.ts`). */
    remembered?: number;
    /**
     * Neck or runway on the Take screen: what the `practiceView` setting holds
     * (plans/tasks/mvp/RUNWAY.md). Absent is the app's default: since wave 3
     * (w3-neck) the runway on a desktop, the tab on a phone.
     */
    practiceView?: "neck" | "runway" | "tab";
    /**
     * The view a desktop player of this scene has chosen, when the scene is
     * also a phone's (which keeps its own default, the tab). The Take scenes
     * written while the neck was the desktop's default pin it here, so their
     * specs go on measuring the screen they were written for (w3-neck).
     */
    deskView?: "neck" | "runway" | "tab";
    /**
     * Seed `stage.neck3d` (the player's opt-in to the 3D neck, `stage3d/prefs.ts`).
     * The neck is flat unless asked for; `?neck3d=on` on any scene does the same.
     */
    neck3d?: "on" | "off" | "auto";
    /**
     * Play this Path's first Exercise from its Step page instead of starting
     * Today's plan. The harness makes it runnable for the scene, so a Theory
     * Take can be photographed before any Theory Path ships as runnable.
     */
    path?: "blues-pentatonics" | "sweep-picking" | "alternate-picking" | "legato" | "rhythm-foundations" | "metal-rhythm" | "know-the-neck" | "scales-and-modes" | "tapping" | "funk-lines" | "triads" | "chords-in-a-key" | "arpeggios-over-changes" | "first-chords";
    /** With `path`: play this Exercise rather than the first Step's first. */
    exercise?: string;
    /** With `exercise`: play this variant of it (an index into its variants), not the Exercise as written. */
    variant?: number;
    /** With `stop: "path"`: open this Path rather than Alternate Picking. */
    open?: string;
    /** With `stop: "path"`: press Subscribe on it (the offer to add what it builds on). */
    subscribe?: true;
    /** With `exercise`: it plays over the band, so wait for the band before the photograph. */
    band?: boolean;
    /**
     * The input misbehaving (owner, beta 6): `hang` never answers (Android's
     * dialog left open), `fail` is refused with no device at all, `missing` is
     * a selected interface that is not there by that name (the default opens).
     */
    /** `listed`: the "missing" scene's two devices, and the default one opens (w3-int). */
    input?: "hang" | "fail" | "missing" | "listed";
    /**
     * Settings → Practice → "Grade my playing": on, off, or ask at the ready
     * screen. Absent is "on", a graded player, as every scene was before it.
     */
    grading?: "on" | "off" | "ask";
    /** A guitar playing into the input: the level meter has something to show. */
    signal?: true;
  };
  /**
   * The Jam tab, with a jam actually on it.
   *
   * The tab opens empty — a jam is loaded by clicking one in the library, and
   * nothing about the shot can be told from the empty state. `row` is which
   * library row to click, `bar` is which bar of the form to photograph: the
   * mode's whole subject is moving through a form, and bar one of chorus one
   * is the one bar that says nothing about it.
   */
  /**
   * The Songs tab, with a song drawn on it.
   *
   * Same shape as `jam`, and for the same reason: the tab opens on a library
   * and a shot of the library says nothing about the mode. `section` presses
   * one of the section chips; `picker` is alphaTex to bring in through the
   * file input, which is the only door the track picker has.
   */
  songs?: {
    row: number;
    section?: string;
    picker?: string;
    /**
     * Play a pass, stop it, and photograph the verdict.
     *
     * The harness presses the transport, hands the mocked analyzer a pass
     * built from the schedule the app actually sent it, and presses stop —
     * so the review in the picture is the shipping component drawing the
     * shipping blocks, not a mock-up of one. The three recipes are the three
     * shapes a review takes (`review/reviewFixtures.ts`):
     *
     *   `rushing`  — a tendency, with a loop as its fix
     *   `missed`   — a passage lost on every pass, three goes to step through
     *   `clean`    — praise that names bars and a count of goes
     *   `improved` — the passage is better than it was, which is the one
     *                finding that offers to show you the difference (W25)
     *
     * `openMore` opens "what else", which is the one part of A4 a screenshot
     * of the headline alone cannot show.
     */
    review?: "rushing" | "missed" | "clean" | "improved";
    openMore?: boolean;
    /**
     * W21 — turn the camera on before the pass, and film it.
     *
     * Chromium's `--use-fake-device-for-media-stream` gives the page a real
     * `MediaStream` from a synthetic camera and
     * `--use-fake-ui-for-media-stream` answers the permission prompt, so this
     * scene records with the shipping `MediaRecorder`, streams the chunks the
     * shipping way, and shows the shipping review playing a real video
     * element — no camera, no person, no mock of anything but the disk.
     *
     * Only meaningful with `review`: the picture belongs to a pass, and a
     * pass is what the review is about.
     */
    camera?: boolean;
    /**
     * W25 — open "Save as a video" on the review, and optionally make one.
     *
     * `"open"` presses the button and photographs the choices: which bars,
     * which way up, marks on or off, and how long it will take. `"make"` goes
     * on to press Make the video and waits for the file — which runs the
     * shipping compositor, the shipping `canvas.captureStream()` and the
     * shipping `MediaRecorder` in real time, so it is only worth doing in a
     * test that is going to look at the bytes afterwards.
     *
     * Only meaningful with `review`: a clip is made out of a take, and a take
     * is what the review is about.
     */
    clip?: "open" | "make";
    /**
     * W25 — then and now (addendum 11).
     *
     * Puts one earlier run at these bars in the store and its recording on
     * the shelf, so the coach's `improved` finding has a pair to offer. Only
     * meaningful with `review: "improved"`, which is the one finding that
     * offers to show the difference.
     */
    compare?: boolean;
    /**
     * Press play and photograph the stage with the transport running.
     *
     * The state A13 is about: every control you might reach for mid-passage
     * has to be on screen WHILE the band is playing, and a picture of a
     * stopped stage cannot say whether it is. Pressed, not poked — the
     * transport button, the way a person starts.
     *
     * Ignored when `review` is set: that recipe presses play itself, and
     * what it photographs is the stop.
     */
    playing?: boolean;
    /** Open the takes shelf — it is a popover now, not a section. */
    takes?: boolean;
    /**
     * Choose a portion, by dragging across the tab.
     *
     * Printed bar numbers, 1-based, the way a person would say them. Dragged
     * rather than poked: the band, the handles and the strip's sentence all
     * come from one selection, and a scene that set the state directly would
     * photograph a state the pointer might not actually be able to reach.
     */
    select?: { fromBar: number; toBar: number };
    /** Save the chosen portion under this name before the capture. */
    keepAs?: string;
  };
  /**
   * A download that has just finished, offered on the Songs screen (S0.9).
   *
   * Driven the way the real thing is: the app starts the watch when Songs
   * opens, the mocked backend answers that a file has arrived, and the
   * shipping banner draws itself. Its own flag rather than a field of
   * `songs` because it is not about a song being loaded — the offer appears
   * over the empty state too, which is the screen most players will meet it
   * on.
   */
  downloadOffer?: boolean;
  /**
   * The shelf Yames ships with, seeded into the library (W19, S0.9).
   *
   * Every other Songs scene has it turned OFF — `mockIpc` writes the "already
   * seeded" flag into the store — because seven extra library rows would
   * change which song row 0 is and quietly re-point every songs shot at a
   * different piece. This is the one scene that lets the seeding run.
   */
  starterShelf?: boolean;
  /**
   * What the song library holds, for the scenes that are about the LIST (W35).
   *
   * Every other Songs scene gets the one song the stage is about, which is
   * what `row: 0` opens. These two are pictures of the sidebar:
   *
   *   "three"      three songs of the player's own. With `starterShelf` as
   *                well, the Included heading is under them — and folded,
   *                because a player with songs of their own is what folds it.
   *   "longTitle"  one song with a title far wider than the panel, which is
   *                the case the row has to ellipsise rather than wrap.
   */
  songLibrary?: "three" | "longTitle";
  jam?: {
    row: number;
    bar?: number;
    /**
     * "Hear what I play" is on and the input listens (detection M7): the
     * mock answers `harmony_start` and sends one reading, so the line under
     * the chord is drawn. `"unsure"` sends a reading with no key and no chord.
     */
    heard?: "heard" | "unsure";
    /** Open the groove editor drawer before the capture. */
    editor?: boolean;
    /**
     * Turn "Edit changes" on and open the picker on this bar (1-based).
     *
     * Pressed rather than poked, like everything else here: the EDIT CHANGES
     * link and then the cell, which is the only route a person has.
     */
    editChords?: number;
    /**
     * Pick this meter before the capture, by its label ("7/8").
     *
     * A jam in seven is the one picture that says the mode is not four-four
     * only, and it cannot be reached from a starter jam any other way.
     */
    meter?: string;
    /** Scroll this selector to the top of the stage — the screen is taller
     *  than a window, and the band and the practice tools live below the
     *  fold of the one the chord is in. */
    scrollTo?: string;
    /**
     * Open one of the two docked sheets first (JAM_UX_DECISIONS A1, A8).
     *
     * The playing screen is five blocks now, and everything else — grooves,
     * key, kit, meter, takes — is behind the "Set up" button in the context
     * bar. The chord sheet is behind "Chords". Pressed rather than poked,
     * like the library row above.
     */
    sheet?: "setup" | "chords";
    /**
     * Expand the arrangement's breakdown disclosure (`.jam-more-toggle`), which
     * only a Song or Endless arrangement has. The meter and the takes used to
     * be behind a MORE block and are not any more: they are on the sheet.
     */
    more?: boolean;
    /**
     * Turn Record the take AND the camera on, and wait for the picture.
     *
     * Pressed rather than poked, like everything else here: the two
     * switches are in the takes group of the setup sheet and a person has
     * no other way to reach them. Chromium's fake device stands in for a
     * camera (`playwright.config.ts` passes the two flags), so the scene
     * arms the shipping code and gets a real `MediaStream`.
     */
    camera?: boolean;
    /**
     * Open a take's "Watch it back" panel, by its row in the shelf (W33).
     *
     * Pressed rather than poked, like everything else here: the button is on
     * the row and a person has no other way in. The shelf is inside the setup
     * sheet's takes group, so this goes with `sheet: "setup"`.
     */
    watchTake?: number;
    /** Tap this chord on the chord sheet (0-based) to expand its shapes. */
    chordCard?: number;
    /**
     * The cheat sheet's two switches, and nothing else — there is nothing
     * else. `cheatTab` picks chords or scales; `chordPage` thins the chart
     * to the key or opens it to all twelve. Pressed rather than poked, like
     * everything else here: the controls are on the sheet and a person has
     * no other way to reach them.
     */
    cheatTab?: CheatTab;
    chordPage?: ChordPage;
  };
  /**
   * The Setlist tab, with a setlist actually on it.
   *
   * Same shape as `jam` above and for the same reason: the tab opens empty,
   * and a setlist is loaded by clicking one in the library. `row` is which
   * library row to click.
   */
  setlist?: {
    row: number;
    /** Scroll this selector to the top of the stage. */
    scrollTo?: string;
  };
  /**
   * Open Settings, and optionally hand the updater something to report.
   *
   * Settings is a sheet over whatever mode is showing rather than a fifth
   * tab, so it is reached the way a person reaches it: the rail's own
   * button. `update: "available"` makes the mocked updater answer with a
   * pending version, which is the only way to photograph the install
   * banner — and the only way to measure it against the panel below, which
   * it spent a release overlapping by four pixels.
   */
  settings?: { update?: "available" };
  /**
   * The coach model selector's world (ms1): a build that can run a model,
   * nothing on disk, both tiers allowed. The mocked download answers a
   * press with progress at 42% and a pause with "cancelled", the way Rust
   * does. The scene itself only opens the window: the spec opens the coach
   * panel and the selector, and presses Download, as a person would.
   *
   * ms2's worlds, the same build: `bothOnDisk` (both tiers side by side),
   * `lowStorage` (3.1 GB free: Studio does not fit, Standard only just),
   * `paused` (1.2 GB of Studio kept from before; Cancel removes it), and
   * `checking` (a press answers with the checksum stage at 60%).
   * ms2b: `olderCopy`, both on disk and an older copy of Studio (5.0 GB) left
   * in the old place, which Settings → Coach lists with its own Remove.
   */
  coachModel?: "notDownloaded" | "bothOnDisk" | "lowStorage" | "paused" | "checking" | "olderCopy";
  /**
   * Leg c3d3bu: the router's row in the selector, offered through the test
   * seam (`src/shots/routerRow.ts`) in one of its states. Beside a
   * `coachModel` world; nothing else in the app offers the router.
   */
  coachRouter?:
    | "notDownloaded"
    | "downloading"
    | "onDisk"
    | "warming"
    | "ready"
    | "unloading"
    | "failed"
    | "loading"
    | "waiting"
    | "checking"
    | "noRoom"
    | "notOnThisDevice"
    | "paused";
  /**
   * The first-run wizard, over a store with no player in it (MVP, 2026-11-16).
   *
   * `welcome` is W0; `input` is W5 with a guitar heard through the mocked
   * interface; `inputSilent` is W5 after six seconds of an open stream that
   * hears nothing (the "nothing heard yet" checks); `inputNone` is W5 on a
   * machine with no input device at all; `ready` is W7, after the input was
   * heard and the rest skipped.
   */
  /** The stored instrument, for the guitar-first note on Today (drums, say). */
  instrument?: string;
  firstRun?: {
    stop:
      | "welcome"
      /** W1, before anything is picked: what a new player first sees. */
      | "instrument"
      /** "Where do you start?": Rhythm Foundations staged, or what `goal` recommends. */
      | "start"
      /** "Choose a Path", opened from it (2026-11-28). */
      | "startPath"
      /** The Level in the Path staged (2026-11-28). */
      | "startLevel"
      /** W5's question, "Should Yames listen to your playing and grade it?" (2026-11-18). */
      | "inputAsk"
      | "input"
      | "inputSilent"
      | "inputNone"
      /** W6 "Hear it work", before its Take: the input heard, then Next (w3-setup D). */
      | "hearItWork"
      /** W3, reached by skipping the steps before it. */
      | "handsFree"
      /** W4, the coach's one question (leg c6a): reached by answering W5's question "No". */
      | "coach"
      | "ready";
    /** "What do you want most right now?", answered on the start step (`startRecommendation.ts`). */
    goal?: "basics" | "harmony" | "technique" | "speed";
    /**
     * A fresh install's store: no `theme` key, so the first run puts the app
     * in its first-load theme (Ember), whatever `?theme=` asked for.
     */
    fresh?: boolean;
  };

  /**
   * A version newer than this build's, already known.
   *
   * Only the phone build from yames.app can draw anything from it
   * (`SAYS_WHEN_NEWER`, M11), and only that build ever asks. Seeded rather
   * than asked for, so the harness stays offline and the picture is the same
   * every time it is taken.
   *
   * Its own field rather than one inside `settings`, because `settings` also
   * means "drive into Settings through the rail" — and a phone has no rail.
   */
  newerVersion?: string;
  /** Enter Zen once the app has mounted. */
  zen?: boolean;
  /**
   * Open a tour from Settings, the way a player does, and walk it to its
   * stop. The stop is the page's `?tourStop=` (0-based, default 0), so one
   * scene covers every stop; the layout suite walks them all.
   */
  tour?: "learn" | "tools";
  /**
   * Which Zen visual. Read from the store by `FullscreenView`, which defaults
   * to "focus" — a deliberately empty screen, and not the one the files are
   * named after.
   */
  zenStyle?: string;
  /** Start the transport. Zen is a visual of a running metronome. */
  playing?: boolean;
  /**
   * Fields merged over `speedRamp` before the app mounts.
   *
   * A stopped drill draws a dash where the tempo goes — deliberately, since
   * "the '80' this used to show was a tempo nothing was sounding" (DrillView).
   * Correct, and a poor picture: the screen's whole subject is a climb, and a
   * stopped one has not climbed. A snapshot of a ramp part-way up needs no
   * animation and no waiting — it is just the state the app would be in.
   */
  ramp?: Record<string, number | boolean | string>;
  /** CSS pixels. Doubled by the capture's device scale factor. */
  width: number;
  height: number;
  /**
   * Build the scene at this size, then narrow to `width`×`height` (W25).
   *
   * The scenes here are driven the way a person drives the app — a library
   * row is CLICKED — and below about 900 px the rail collapses and there is
   * no library to click, so a scene born at 480 px never finishes building.
   * `tests/layout/fits.ts` has always done this; a shot of the smallest
   * window the app opens needs the same, and it is the truer test anyway: a
   * window is a thing people drag.
   */
  buildAt?: { width: number; height: number };
  /**
   * Capture only this element's box rather than the viewport.
   *
   * The floating widget is a transparent window with the pill drawn inside
   * it, so a viewport capture would be mostly empty space.
   */
  clip?: string;
  /**
   * Milliseconds to let the shot settle after it reports ready.
   *
   * Everything here is deterministic except the Zen visuals, which are
   * animations with no natural resting frame — they get long enough to have
   * drawn something worth looking at.
   */
  settleMs: number;
  /**
   * The neck stage alone (`src/stage3d/`), on a minimal page with one slot:
   * no app, no mock backend. `whole` is the hero angle, `zoom` a practice
   * zoom with notes and the overview strip, `pluck` the same caught while a
   * string rings. `?nogl=1` on any of them draws the SVG fallback instead.
   */
  stage?: "whole" | "zoom" | "pluck" | "flat" | "played";
  /**
   * The Session's tab strip alone (`containers/session/tabstrip/`), in the
   * chosen theme, drawing a real Exercise from a Path pack. See
   * `src/shots/tabstrip.tsx` for what each kind holds.
   */
  tabstrip?: "preview" | "follow" | "playing" | "dense" | "paused";
}

/**
 * The four shots.
 *
 * 1400×900 for the window, not the 1400×1050 the old assets were. The app's
 * layout changed under the rail redesign: the controls sit in a column that
 * ends well above 1050, so a 4:3 frame spent its bottom fifth on empty
 * background. 14:9 is the tallest frame the metronome screen actually fills.
 * `docs/style.css` and `docs/site.js` carry the same ratio — they must agree
 * or the cards jump as the images load.
 */
/**
 * Mock 17's recipe key (`recipeKey`), written out so the harness loads no
 * generator; `src/session/chosenToday.test.ts` holds it equal (t2e).
 */
export const MOCK_17_KEY = "v1-box-a-minorpentatonic-s61-f5-eighths-3b-upandback";

export const SHOTS: Shot[] = [
  {
    id: "metronome",
    suffix: "metronome",
    window: "main",
    tab: "beat",
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    // The coach model selector (ms1): `tests/layout/coach-model.spec.ts`.
    id: "coach-model",
    suffix: "coach-model",
    window: "main",
    tab: "beat",
    coachModel: "notDownloaded",
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  // ms2's selector scenes, the same spec.
  ...(["bothOnDisk", "lowStorage", "paused", "checking"] as const).map((coachModel) => ({
    id: `coach-model-${coachModel}`,
    suffix: `coach-model-${coachModel}`,
    window: "main" as const,
    tab: "beat" as const,
    coachModel,
    width: 1400,
    height: 900,
    settleMs: 400,
  })),
  // c3d3bu: the router's row, offered through the harness's seam only.
  ...(
    [
      "notDownloaded",
      "downloading",
      "onDisk",
      "warming",
      "ready",
      "unloading",
      "failed",
      // c3d3g-ui: the states that had no scene (review c3d3bu L8).
      "loading",
      "waiting",
      "checking",
      "noRoom",
      "notOnThisDevice",
      "paused",
    ] as const
  ).map((coachRouter) => ({
    id: `coach-router-${coachRouter}`,
    suffix: `coach-router-${coachRouter}`,
    window: "main" as const,
    tab: "beat" as const,
    coachModel: "notDownloaded" as const,
    coachRouter,
    width: 1400,
    height: 900,
    settleMs: 400,
  })),
  {
    // ms2b: Settings → Coach with an older copy of a model on disk.
    id: "coach-model-olderCopy",
    suffix: "coach-model-olderCopy",
    window: "main",
    tab: "beat",
    coachModel: "olderCopy",
    settings: {},
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "drill",
    suffix: "drill",
    window: "main",
    tab: "drill",
    // Six steps up a sixteen-step climb: the readout has a tempo in it, the
    // chart has a played half and a remaining half, and the numbers agree
    // with the plan sentence above them.
    ramp: { active: true, currentStep: 5, currentBpm: 85, barsInStep: 2 },
    playing: true,
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "zen",
    suffix: "cosmos",
    window: "main",
    tab: "beat",
    zen: true,
    zenStyle: "cosmos",
    playing: true,
    width: 1400,
    height: 900,
    settleMs: 2600,
  },
  {
    id: "jam",
    suffix: "jam",
    window: "main",
    tab: "jam",
    // The slow blues, part-way through its fifth bar: the chord has changed
    // to the IV, the strip and the shapes row have followed it, and the
    // timeline is lit somewhere other than the start.
    // No `playing` — the transport is pressed after the jam is loaded, the
    // way a person presses it. Starting the click before the jam was on the
    // stage would count bars against no form at all.
    jam: { row: 0, bar: 5 },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-heard",
    suffix: "jam-heard",
    window: "main",
    tab: "jam",
    // The same jam with "Hear what I play" on: the key and the chord heard,
    // one quiet line under the chord. Never a note inside or outside the key.
    jam: { row: 0, bar: 5, heard: "heard" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-heard-unsure",
    suffix: "jam-heard-unsure",
    window: "main",
    tab: "jam",
    jam: { row: 0, bar: 5, heard: "unsure" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-band",
    suffix: "jam-band",
    window: "main",
    tab: "jam",
    // The lower half: the band's rows with the bass's notes for this bar, the
    // practice tools, the grooves, and the key and kit.
    jam: { row: 0, bar: 5, scrollTo: ".jam-band" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-editor",
    suffix: "jam-editor",
    window: "main",
    tab: "jam",
    // The groove editor, docked under a jam that is still playing. The way
    // in is the last card of the groove row, which lives on the setup sheet.
    jam: { row: 0, bar: 3, sheet: "setup", editor: true },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-camera",
    suffix: "jam-camera",
    window: "main",
    tab: "jam",
    // The stage with the camera armed: the little mirror in a corner of
    // it, and the setup sheet's takes group with both switches on. What
    // the layout suite measures on this scene is that the mirror covers
    // neither the chord nor the form's bar grid.
    jam: { row: 0, sheet: "setup", camera: true },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-watch",
    suffix: "jam-watch",
    window: "main",
    tab: "jam",
    // W33 — a take opened to be watched back: the picture, the form going by
    // under it, the transport and the three things you can then do with it,
    // all inside the setup drawer's 320px cap. The first fixture take is the
    // filmed one.
    jam: { row: 0, sheet: "setup", watchTake: 0 },
    width: 1400,
    height: 900,
    settleMs: 500,
  },
  {
    id: "jam-watch-nopicture",
    suffix: "jam-watch-nopicture",
    window: "main",
    tab: "jam",
    // ...and the same panel on a take with no picture, which is most takes:
    // the timeline is then the whole view.
    jam: { row: 0, sheet: "setup", watchTake: 2 },
    width: 1400,
    height: 900,
    settleMs: 500,
  },
  {
    id: "jam-watch-midform",
    suffix: "jam-watch-midform",
    window: "main",
    tab: "jam",
    // ...and the take the engine stamped at bar eight of the form, which is
    // what pressing record while the band is already going produces. The
    // grid's first seven cells are bars nobody played.
    jam: { row: 0, sheet: "setup", watchTake: 1 },
    width: 1400,
    height: 900,
    settleMs: 500,
  },
  {
    id: "jam-setup",
    suffix: "jam-setup",
    window: "main",
    tab: "jam",
    // The setup sheet, docked to the right with the playing screen dimmed
    // behind it: the vibe tiles, the drummer, the form and the band — the
    // half of the mode you touch once and then leave alone for an hour.
    jam: { row: 0, sheet: "setup" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-changes",
    suffix: "jam-changes",
    window: "main",
    tab: "jam",
    // The timeline in edit mode with the picker open on bar 5 — the one
    // screen that says the changes are yours rather than the form's. EDIT
    // CHANGES lives on the setup sheet; the cells it unlocks are on the
    // playing screen behind it, which is the point of a docked sheet.
    jam: { row: 0, sheet: "setup", editChords: 5 },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-seven",
    suffix: "jam-seven",
    window: "main",
    tab: "jam",
    // A jam in 7/8: the meter control, and the sentence saying the groove
    // does not fit it so the drummer plays the rule. Both are inside MORE
    // now, which is where a thing true of one jam in twenty belongs.
    jam: { row: 0, sheet: "setup", meter: "7/8", scrollTo: ".jam-meters" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-mix",
    suffix: "jam-mix",
    window: "main",
    tab: "jam",
    // The band's three rows with their volume sliders, and the keys row's
    // comping style.
    jam: { row: 0, bar: 5, scrollTo: ".jam-band" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-chords",
    suffix: "jam-chords",
    window: "main",
    tab: "jam",
    // The chord sheet, open over a jam that is playing: the key's chords as
    // one basic shape each, and every way to play the first of them expanded
    // underneath. The playing screen is NOT dimmed behind it, which is the
    // difference between a cheat sheet and a dialog (A8).
    jam: { row: 0, bar: 5, sheet: "chords", chordCard: 0 },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-chords-colours",
    suffix: "jam-chords-colours",
    window: "main",
    tab: "jam",
    // The In key page at Colours: the sus, add9, 6 and 9 chords of the key,
    // gathered under the degree each belongs to. The page that says the sheet
    // knows more than seven chords (A10).
    jam: { row: 0, bar: 5, sheet: "chords", cheatTab: "scales" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-chords-power",
    suffix: "jam-chords-power",
    window: "main",
    tab: "jam",
    // Every degree as a power chord — I5, IV5, V5 — with the real two-note
    // grips under them. A rock jam opens here without being asked.
    jam: { row: 0, bar: 5, sheet: "chords", cheatTab: "scales", chordPage: "all" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-chords-all",
    suffix: "jam-chords-all",
    window: "main",
    tab: "jam",
    // The poster: twelve roots down the side, all sixteen chord types
    // across the top in their three bands, with the filter on so the gaps
    // draw the shape of the key. The printed card the owner had in front of
    // them — "that's what i want to build".
    jam: { row: 0, bar: 5, sheet: "chords", chordPage: "all" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "jam-zen",
    suffix: "jam-zen",
    window: "main",
    tab: "jam",
    // Zen over a jam: the chord and the beat, nothing else.
    jam: { row: 0, bar: 5 },
    zen: true,
    zenStyle: "focus",
    width: 1400,
    height: 900,
    settleMs: 1200,
  },
  {
    id: "jam-takes",
    suffix: "jam-takes",
    window: "main",
    tab: "jam",
    // The shelf inside MORE: three takes of the slow blues. The section is
    // the only place in the app that keeps a file, so the picture has to show
    // what that looks like rather than an empty heading.
    jam: { row: 0, sheet: "setup", scrollTo: ".jam-takes" },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    id: "setlist-jam",
    suffix: "setlist-jam",
    window: "main",
    tab: "setlist",
    // A routine that ends with ten minutes of playing: three plain steps and
    // a jam step, which is the whole argument for JAM_MODE §8.5 in one
    // screenshot.
    setlist: { row: 0 },
    width: 1400,
    height: 900,
    settleMs: 400,
  },
  {
    // Settings with an update pending. Not a screenshot for the site — the
    // layout suite is what opens it — but it lives here because this is
    // where "what the app can be put into" is written down.
    id: "settings-update",
    suffix: "settings-update",
    window: "main",
    tab: "beat",
    settings: { update: "available" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // The first run (MVP). Not on the site: the layout suite opens them.
  ...(["welcome", "instrument", "start", "startPath", "startLevel", "inputAsk", "input", "inputSilent", "inputNone", "hearItWork", "handsFree", "coach", "ready"] as const).map(
    (stop): Shot => ({
      id: `firstrun-${stop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
      suffix: `firstrun-${stop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
      window: "main",
      firstRun: { stop },
      width: 1400,
      height: 900,
      settleMs: 300,
    }),
  ),
  // A fresh install's first screen: no theme stored, so it opens in Ember.
  {
    id: "firstrun-welcome-fresh",
    suffix: "firstrun-welcome-fresh",
    window: "main",
    firstRun: { stop: "welcome", fresh: true },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // The start step answered, and the summary it leads to, for three players:
  // a beginner, one who wants harmony, one who wants cleaner picking.
  ...(["basics", "harmony", "technique"] as const).flatMap((goal): Shot[] => [
    {
      id: `firstrun-start-${goal}`,
      suffix: `firstrun-start-${goal}`,
      window: "main",
      firstRun: { stop: "start", goal },
      width: 1400,
      height: 900,
      settleMs: 300,
    },
    {
      id: `firstrun-start-level-${goal}`,
      suffix: `firstrun-start-level-${goal}`,
      window: "main",
      firstRun: { stop: "startLevel", goal },
      width: 1400,
      height: 900,
      settleMs: 300,
    },
    {
      id: `firstrun-ready-${goal}`,
      suffix: `firstrun-ready-${goal}`,
      window: "main",
      firstRun: { stop: "ready", goal },
      width: 1400,
      height: 900,
      settleMs: 300,
    },
  ]),
  // The learning side. Not on the site yet: the layout suite is what opens them.
  {
    id: "today-first",
    suffix: "today-first",
    window: "main",
    session: { seed: "first", stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    // Find my level, played through (UX audit TODAY-3): pass at 75%, pass at the
    // pass tempo, miss at 120%. The result says where the player starts.
    id: "today-first-climb",
    suffix: "today-first-climb",
    window: "main",
    session: { seed: "first", minutes: 5, take: ["pass", "pass", "below"], stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    // Guitar first: a drummer's Today, with the note at the top.
    id: "today-drums",
    suffix: "today-drums",
    window: "main",
    instrument: "drums",
    session: { seed: "first", stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-returning",
    suffix: "today-returning",
    window: "main",
    // The Session its Start opens is on the Neck, as when this scene was written (w3-neck).
    session: { seed: "returning", minutes: 15, stop: "today", deskView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    // The Notebook (leg c4a2, mock 10): two noticed lines and a goal.
    id: "notebook",
    suffix: "notebook",
    window: "main",
    session: { seed: "notebook", minutes: 15, stop: "today" },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-no-paths",
    suffix: "today-no-paths",
    window: "main",
    session: { seed: "none", stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-back",
    suffix: "today-back",
    window: "main",
    session: { seed: "back", stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    // Today's line (c1b2a, mock 01): the last Take's first bar slipped
    // yesterday, and today's plan starts on that Exercise.
    id: "today-line",
    suffix: "today-line",
    window: "main",
    session: { seed: "slipped", minutes: 15, stop: "today" },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    // c5a2: the same line, then a due Songs passage (judgement call 18).
    id: "today-line-song-due",
    suffix: "today-line-song-due",
    window: "main",
    session: { seed: "slipped", minutes: 15, stop: "today", songDue: true },
    width: 1440,
    height: 900,
    settleMs: 400,
  },
  {
    // The Step page's line (c1b2a): the same history, on the Step whose
    // Exercise slipped (Alternate Picking, Even eighths).
    id: "step-line",
    suffix: "step-line",
    window: "main",
    session: { seed: "slipped", stop: "step" },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-ready",
    suffix: "session-ready",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // Fingers on the dots, the order as a path (the owner, 2026-11-18): the
  // Take's ready screen for a sweep, a one-string four-finger drill and a box lick.
  {
    id: "session-neck-sweep",
    suffix: "session-neck-sweep",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "sweep-picking", exercise: "four-strings.c-four" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-fingers",
    suffix: "session-neck-fingers",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-box",
    suffix: "session-neck-box",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "blues-pentatonics", exercise: "box-one.first-lick" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The Paths added on mvp-paths-content (plans/paths/NEW_PATHS.md): one ready
  // neck each, for a person to look at the fingers on.
  {
    id: "session-neck-legato",
    suffix: "session-neck-legato",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "legato", exercise: "rolls.roll-up" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-rhythm",
    suffix: "session-neck-rhythm",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "rhythm-foundations", exercise: "eighths.fifth-tune" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-metal",
    suffix: "session-neck-metal",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "metal-rhythm", exercise: "chug-and-chord.chug-riff" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-know",
    suffix: "session-neck-know",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "know-the-neck", exercise: "triads.c-three-places" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-scales",
    suffix: "session-neck-scales",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "scales-and-modes", exercise: "movable-major.two-octaves" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-tapping",
    suffix: "session-neck-tapping",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "tapping", exercise: "first-taps.tap-pull-hammer" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-triads",
    suffix: "session-neck-triads",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "triads", exercise: "four-chords.low" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // A key-moved Exercise in two of its keys (card #79): the variant's own
  // how-to, its key and frets on the second line, in the HOW fold.
  {
    id: "session-variant-e",
    suffix: "session-variant-e",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "triads", exercise: "three-chords.stay-put-keys", variant: 1 },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-variant-bb",
    suffix: "session-variant-bb",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "triads", exercise: "three-chords.stay-put-keys", variant: 2 },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-variant-runway",
    suffix: "session-variant-runway",
    window: "main",
    // A mechanics Path: a theory Take has no runway and shows the neck since
    // w3-neck, so the triads key-move here no longer reached the runway.
    session: { seed: "returning", stop: "ready", practiceView: "runway", path: "funk-lines", exercise: "second-pair.bm-vamp", variant: 2 },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-variant-playing",
    suffix: "session-variant-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "triads", exercise: "three-chords.stay-put-keys", variant: 1 },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-chords",
    suffix: "session-neck-chords",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "chords-in-a-key", exercise: "the-minors.one-six-two-five" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-arpeggios",
    suffix: "session-neck-arpeggios",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "arpeggios-over-changes", exercise: "nearest-note.joined" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-first-chords",
    suffix: "session-neck-first-chords",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "first-chords", exercise: "c-major.three-chords" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // Strums that go down and up (card #74): the Tab view draws which.
  {
    id: "session-tab-first-chords",
    suffix: "session-tab-first-chords",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "tab", path: "first-chords", exercise: "down-up.down-down-up" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The same strums on the Runway and the neck (card #78): the bracket and the
  // V over each chord's column of chips, and NOW's way in the neck's foot.
  {
    id: "session-runway-first-chords",
    suffix: "session-runway-first-chords",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "first-chords", exercise: "down-up.down-down-up" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-neck-first-chords-playing",
    suffix: "session-neck-first-chords-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "first-chords", exercise: "down-up.down-down-up" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-funk",
    suffix: "session-neck-funk",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "funk-lines", exercise: "line-and-stab.vamp" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The same sweep and box lick mid-Take, at their real tempo: "next" kept off
  // every dot, the NOW ring off the dot on the next string (acceptance 4).
  {
    id: "session-neck-sweep-playing",
    suffix: "session-neck-sweep-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "sweep-picking", exercise: "four-strings.c-four" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-neck-box-playing",
    suffix: "session-neck-box-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "blues-pentatonics", exercise: "box-one.first-lick" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The readability study of the three pictures (wave 3, w3-neck): one scale,
  // one chord change and one fast passage, mid-Take, on each of the Neck, the
  // Runway and the Tab. tests/layout/w3-neck-shots.spec.ts photographs and
  // measures them (the Neck twice: flat, the default, and 3D with ?neck3d=on).
  {
    id: "w3-neck-scale-playing",
    suffix: "w3-neck-scale-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "scales-and-modes", exercise: "movable-major.two-octaves" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-neck-chords-playing",
    suffix: "w3-neck-chords-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "first-chords", exercise: "c-major.three-chords" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-neck-fast-playing",
    suffix: "w3-neck-fast-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "sweep-picking", exercise: "four-strings.c-four" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-runway-scale-playing",
    suffix: "w3-runway-scale-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "scales-and-modes", exercise: "movable-major.two-octaves" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-runway-chords-playing",
    suffix: "w3-runway-chords-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "first-chords", exercise: "c-major.three-chords" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-runway-fast-playing",
    suffix: "w3-runway-fast-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "sweep-picking", exercise: "four-strings.c-four" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-tab-scale-playing",
    suffix: "w3-tab-scale-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "tab", path: "scales-and-modes", exercise: "movable-major.two-octaves" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-tab-chords-playing",
    suffix: "w3-tab-chords-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "tab", path: "first-chords", exercise: "c-major.three-chords" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-tab-fast-playing",
    suffix: "w3-tab-fast-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "tab", path: "sweep-picking", exercise: "four-strings.c-four" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // A player who never chose a view (no `practiceView` stored): the Runway on a
  // desktop since w3-neck. tests/layout/neck-default.spec.ts.
  {
    id: "w3-default-ready",
    suffix: "w3-default-ready",
    window: "main",
    session: { seed: "returning", stop: "ready", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The view switch on a theory Exercise before its Take: Runway struck through, the reason said under it (w3-neck mocks).
  {
    id: "w3-theory-ready",
    suffix: "w3-theory-ready",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "runway", path: "scales-and-modes", exercise: "movable-major.two-octaves" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The ready screen's neck against the Take's (w3-neck2 D, a user review): the four-finger run and the
  // E minor string check, the Neck view chosen.
  {
    id: "w3-ready-fourfingers",
    suffix: "w3-ready-fourfingers",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1440,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-ready-emstrings",
    suffix: "w3-ready-emstrings",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "first-chords", exercise: "e-minor.em-strings" },
    width: 1440,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-playing-fourfingers",
    suffix: "w3-playing-fourfingers",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1440,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "w3-playing-emstrings",
    suffix: "w3-playing-emstrings",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "first-chords", exercise: "e-minor.em-strings" },
    width: 1440,
    height: 900,
    settleMs: 1800,
  },
  // The four-finger run with no view chosen: the Runway on a desktop, the Tab on a phone (the mocks' tab-default).
  {
    id: "w3-default-run-playing",
    suffix: "w3-default-run-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  // The Runway is never drawn on a theory Path (a scale from Scales and Modes
  // shows the Neck view instead, the switch saying so), so the study's Runway
  // also takes the nearest technique run, the four-finger one.
  {
    id: "w3-runway-scalerun-playing",
    suffix: "w3-runway-scalerun-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "alternate-picking", exercise: "even-eighths.four-fingers" },
    width: 1400,
    height: 900,
    settleMs: 1800,
  },
  {
    id: "session-playing",
    suffix: "session-playing",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "playing", deskView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The runway view (M6): the same Take, straight-on neck and lanes.
  {
    id: "session-runway-ready",
    suffix: "session-runway-ready",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", practiceView: "runway" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-runway-playing",
    suffix: "session-runway-playing",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "playing", practiceView: "runway" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-runway-theory",
    suffix: "session-runway-theory",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "runway", path: "blues-pentatonics" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-theory-playing",
    suffix: "session-theory-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "blues-pentatonics" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // A jam-backed Take (the Blues shuffle), playing over its band.
  {
    id: "session-band-playing",
    suffix: "session-band-playing",
    window: "main",
    session: { seed: "returning", stop: "playing", practiceView: "neck", path: "blues-pentatonics", exercise: "landing.root-on-one", band: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-runway-phone",
    suffix: "session-runway-phone",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "playing", practiceView: "runway" },
    width: 390,
    height: 844,
    settleMs: 900,
  },
  // Sweep Picking, rebuilt 2026-11-17: its first Exercise, a tap and the etude, as the player sees them.
  {
    id: "sweep-step1-tab",
    suffix: "sweep-step1-tab",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "tab", path: "sweep-picking", exercise: "triads.triad-rolls" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-step1-neck",
    suffix: "sweep-step1-neck",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "sweep-picking", exercise: "triads.triad-rolls" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-rock-tab",
    suffix: "sweep-rock-tab",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "tab", path: "sweep-picking", exercise: "triads.four-chords-rock" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-tap-tab",
    suffix: "sweep-tap-tab",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "tab", path: "sweep-picking", exercise: "five-e-shape.e-shape-tap" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-tap-neck",
    suffix: "sweep-tap-neck",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "sweep-picking", exercise: "five-e-shape.e-shape-tap" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-etude-tab",
    suffix: "sweep-etude-tab",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "tab", path: "sweep-picking", exercise: "over-the-progression.etude", band: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "sweep-etude-neck",
    suffix: "sweep-etude-neck",
    window: "main",
    session: { seed: "returning", stop: "ready", practiceView: "neck", path: "sweep-picking", exercise: "over-the-progression.etude", band: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // Play now across every subscribed Path: three of them, ten minutes, so one
  // rests and the footer says when it was played.
  {
    id: "today-three-paths",
    suffix: "today-three-paths",
    window: "main",
    session: { seed: "three", minutes: 10, stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // Today's "Paths:" (owner, 2026-11-18): the daily mix or one Path. Two
  // Paths is a segmented row; three is a menu.
  {
    id: "today-focus-two",
    suffix: "today-focus-two",
    window: "main",
    session: { seed: "three", minutes: 15, stop: "today", unsubscribed: ["sweep-picking"] },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-focus-two-one",
    suffix: "today-focus-two-one",
    window: "main",
    session: { seed: "three", minutes: 15, stop: "today", unsubscribed: ["sweep-picking"], focus: "blues-pentatonics" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-focus-three",
    suffix: "today-focus-three",
    window: "main",
    session: { seed: "three", minutes: 20, stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-focus-three-one",
    suffix: "today-focus-three-one",
    window: "main",
    session: { seed: "three", minutes: 20, stop: "today", focus: "blues-pentatonics" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-focus-one-path",
    suffix: "today-focus-one-path",
    window: "main",
    session: { seed: "returning", minutes: 15, stop: "today" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-mix-empty",
    suffix: "today-mix-empty",
    window: "main",
    session: {
      seed: "three",
      minutes: 15,
      stop: "today",
      offMix: ["alternate-picking", "sweep-picking", "blues-pentatonics"],
    },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // "In my daily mix" on each subscribed Path's card; Blues switched off.
  {
    id: "paths-mix",
    suffix: "paths-mix",
    window: "main",
    session: { seed: "three", stop: "paths", offMix: ["blues-pentatonics"] },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // A Step's page with Test out.
  {
    id: "step-test-out",
    suffix: "step-test-out",
    window: "main",
    session: { seed: "returning", stop: "step" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // A result with "Was this grade fair?" answered: a miss just under the bar,
  // which is where the question is asked (acceptance pass 3 P2-7).
  {
    id: "session-result-fair",
    suffix: "session-result-fair",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "nearMiss", stop: "between", fair: "yes" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-between",
    suffix: "session-between",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", stop: "between" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-result",
    suffix: "session-result",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "pass", stop: "result" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-no-catch",
    suffix: "session-no-catch",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "noCatch", stop: "noCatch" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-warmup-ready",
    suffix: "session-warmup-ready",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timedReady", deskView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-warmup",
    suffix: "session-warmup",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timed", deskView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The three views on every practice screen (2026-11-17): a warm-up and a
  // Take, ready and running, in the Runway and the Tab view.
  {
    id: "session-warmup-ready-runway",
    suffix: "session-warmup-ready-runway",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timedReady", practiceView: "runway" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-warmup-ready-tab",
    suffix: "session-warmup-ready-tab",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timedReady", practiceView: "tab" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-warmup-runway",
    suffix: "session-warmup-runway",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timed", practiceView: "runway" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-warmup-tab",
    suffix: "session-warmup-tab",
    window: "main",
    session: { seed: "returning", minutes: 10, stop: "timed", practiceView: "tab" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-ready-tab",
    suffix: "session-ready-tab",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", practiceView: "tab" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The neck view while a Take runs, chosen rather than the phone's default
  // Tab (acceptance 4: the phone's mid-Take neck left empty bands round it).
  {
    id: "session-playing-neck",
    suffix: "session-playing-neck",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "playing", practiceView: "neck" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-playing-tab",
    suffix: "session-playing-tab",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "playing", practiceView: "tab" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The input at a Take's ready screen (owner, beta 6), and a Session played
  // without grading (2026-11-18).
  {
    id: "session-input-off",
    suffix: "session-input-off",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", input: "hang" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-input-failed",
    suffix: "session-input-failed",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", input: "fail" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-input-fallback",
    suffix: "session-input-fallback",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", input: "missing" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-ungraded-ready",
    suffix: "session-ungraded-ready",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", grading: "off" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "session-ungraded-result",
    suffix: "session-ungraded-result",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "result", grading: "off" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // The coach in a Session (coach leg c1b1, DESIGN 4.1 to 4.4; mocks 03 to 07).
  // A later Take's ready screen: one thing to do, then the last Take in a line.
  {
    id: "coach-ready-again",
    suffix: "coach-ready-again",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", stop: "readyAgain", deskView: "neck" },
    width: 1440,
    height: 900,
    // The neck glides from the result's frame back to the ready one.
    settleMs: 2500,
  },
  // c1c: the second time at the same place, "Loop the first bar" leads the tonal row.
  {
    id: "coach-loop-front",
    suffix: "coach-loop-front",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", again: 1, stop: "between" },
    width: 1440,
    height: 900,
    settleMs: 600,
  },
  // c1c: P2, the third time at the same place: the solid button is Move on.
  {
    id: "coach-leave-it",
    suffix: "coach-leave-it",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", again: 2, stop: "between" },
    width: 1440,
    height: 900,
    settleMs: 600,
  },
  // c1c: P1, a pass that still held the bar that slipped: once more here, "Up to N" one tap away.
  {
    id: "coach-once-more",
    suffix: "coach-once-more",
    window: "main",
    session: { seed: "returning", minutes: 5, take: ["below", "passSlip"], again: 1, stop: "result" },
    width: 1440,
    height: 900,
    settleMs: 600,
  },
  // r24 (e2e finding 24): a pass measured on a stretch that starts at bar 2,
  // with bars outside it slipped: the strip brackets the measured bars.
  {
    id: "coach-measured",
    suffix: "coach-measured",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "passWindow", stop: "result" },
    width: 1440,
    height: 900,
    settleMs: 600,
  },
  // c1c: the loop running, and the ready screen after it.
  {
    id: "coach-loop",
    suffix: "coach-loop",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", stop: "loop", deskView: "neck" },
    width: 1440,
    height: 900,
    settleMs: 1500,
  },
  {
    id: "coach-after-loop",
    suffix: "coach-after-loop",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "below", stop: "afterLoop", deskView: "neck" },
    width: 1440,
    height: 900,
    settleMs: 2500,
  },
  // The one order during a Take: an Exercise whose cue fits it (48 characters).
  {
    id: "coach-take-order",
    suffix: "coach-take-order",
    window: "main",
    session: {
      seed: "returning",
      stop: "playing",
      practiceView: "neck",
      path: "alternate-picking",
      exercise: "even-sixteenths.four-fingers-16",
    },
    width: 1440,
    height: 900,
    settleMs: 900,
  },
  // Ungraded, an Exercise whose author wrote a question to listen for (DESIGN
  // 4.4, mock 04): asked before the Take, and "Yes / Not yet" after it.
  {
    id: "coach-ungraded-ready",
    suffix: "coach-ungraded-ready",
    window: "main",
    session: { seed: "returning", stop: "ready", deskView: "neck", grading: "off", path: "alternate-picking", exercise: "speed-bursts.one-beat" },
    width: 1440,
    height: 900,
    settleMs: 900,
  },
  {
    id: "coach-ungraded-result",
    suffix: "coach-ungraded-result",
    window: "main",
    session: { seed: "returning", stop: "result", grading: "off", path: "alternate-picking", exercise: "speed-bursts.one-beat" },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    id: "coach-take-order-runway",
    suffix: "coach-take-order-runway",
    window: "main",
    session: {
      seed: "returning",
      stop: "playing",
      practiceView: "runway",
      path: "alternate-picking",
      exercise: "even-sixteenths.four-fingers-16",
    },
    width: 1440,
    height: 900,
    settleMs: 900,
  },
  // c4c: one thing to try. A Take below the pass mark on an Exercise with cues:
  // the result says "Next time: {cue}" under the finding, from the Path...
  {
    id: "coach-next",
    suffix: "coach-next",
    window: "main",
    session: { seed: "returning", take: "below", stop: "between", path: "alternate-picking", exercise: "other-strings.b-string-tune" },
    width: 1440,
    height: 900,
    settleMs: 600,
  },
  // ...and Go again runs the next Take with that same sentence as its order.
  {
    id: "coach-next-order",
    suffix: "coach-next-order",
    window: "main",
    session: { seed: "returning", take: "below", stop: "playingAgain", deskView: "neck", path: "alternate-picking", exercise: "other-strings.b-string-tune" },
    width: 1440,
    height: 900,
    settleMs: 900,
  },
  {
    id: "coach-next-order-runway",
    suffix: "coach-next-order-runway",
    window: "main",
    session: {
      seed: "returning",
      take: "below",
      stop: "playingAgain",
      practiceView: "runway",
      path: "alternate-picking",
      exercise: "other-strings.b-string-tune",
    },
    width: 1440,
    height: 900,
    settleMs: 900,
  },
  // Grading not decided yet: the ready screen asks (owner, 2026-11-18).
  {
    id: "session-ask-ready",
    suffix: "session-ask-ready",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", grading: "ask" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The same question under the runway's notes, where Watch is in the page
  // above the footer rather than in it (card #67).
  {
    id: "session-ask-ready-runway",
    suffix: "session-ask-ready-runway",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", grading: "ask", practiceView: "runway" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // Graded, the input on and a guitar playing: the chip's live level.
  {
    id: "session-ready-signal",
    suffix: "session-ready-signal",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "ready", deskView: "neck", signal: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  // The header's input sheet (w3-setup F1), opened from Today's "Input off"
  // chip by the layout suite: a guitar heard through a listed device, and the
  // same devices hearing nothing. `today-first` lists no device at all.
  {
    id: "today-input-heard",
    suffix: "today-input-heard",
    window: "main",
    // The input off on Today, and a guitar playing into the default device of
    // two: not "missing", whose stored device the sheet then failed to open,
    // so the meter never heard the signal (w3-int).
    session: { seed: "first", stop: "today", input: "listed", signal: true },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-input-nothing",
    suffix: "today-input-nothing",
    window: "main",
    session: { seed: "first", stop: "today", input: "missing" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // A player who only ever played without grading: Today and Progress.
  {
    id: "today-ungraded",
    suffix: "today-ungraded",
    window: "main",
    session: { seed: "ungraded", stop: "today", grading: "off" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "progress-ungraded",
    suffix: "progress-ungraded",
    window: "main",
    session: { seed: "ungraded", stop: "progress", grading: "off" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-ungraded-recap",
    suffix: "session-ungraded-recap",
    window: "main",
    session: { seed: "returning", minutes: 5, stop: "recap", grading: "off" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-recap",
    suffix: "session-recap",
    window: "main",
    session: { seed: "returning", minutes: 5, take: "pass", stop: "recap" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-edge",
    suffix: "session-edge",
    window: "main",
    session: { seed: "returning", take: "pass", stop: "edge" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "session-edge-result",
    suffix: "session-edge-result",
    window: "main",
    session: { seed: "returning", take: ["pass", "pass", "below", "below"], stop: "edgeDone" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "paths",
    suffix: "paths",
    window: "main",
    session: { seed: "returning", stop: "paths" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // My exercises (t2b): two custom Exercises after the Paths, mock 17's box and a
  // chromatic line. `paths` (none stored) is the empty case.
  {
    id: "paths-mine",
    suffix: "paths-mine",
    window: "main",
    session: {
      seed: "returning",
      stop: "paths",
      myExercises: [
        {
          recipe: { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" },
          addedAt: 1_794_000_000_000,
        },
        {
          recipe: { v: 1, shape: "chromatic", position: 5, subdivision: "eighths", bars: 6, direction: "up" },
          addedAt: 1_793_900_000_000,
        },
      ],
    },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // "Add to today" (t2e): mock 17's box added to today. On Paths its row says
  // "Take off today" and the chromatic one "Add to today"; Today plays it after
  // the warm-up as "Your exercise".
  {
    id: "paths-mine-today",
    suffix: "paths-mine-today",
    window: "main",
    session: {
      seed: "returning",
      stop: "paths",
      myExercises: [
        {
          recipe: { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" },
          addedAt: 1_794_000_000_000,
        },
        {
          recipe: { v: 1, shape: "chromatic", position: 5, subdivision: "eighths", bars: 6, direction: "up" },
          addedAt: 1_793_900_000_000,
        },
      ],
      chosenToday: [MOCK_17_KEY],
    },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    // c5a1b: the starter blues made today's finisher, a twenty-minute plan ending on it.
    // c5a1bb (review M2): a first Session, whose plan ends with the band (the returning
    // history's plan does not end with the band, and a finisher never replaces its end:
    // that one is `today-finisher-noslot`).
    id: "today-finisher",
    suffix: "today-finisher",
    window: "main",
    session: { seed: "first", minutes: 20, stop: "today", finisherJam: 0 },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    // c5a1bb (review M1): the same finisher on a fifteen-minute plan: Today says it comes at twenty.
    // c5a1bc (review H1): a first Session, whose twenty-minute plan does end with the band, so the
    // promise is true; the returning history's does not (`today-finisher-short-noslot`).
    id: "today-finisher-short",
    suffix: "today-finisher-short",
    window: "main",
    session: { seed: "first", minutes: 15, stop: "today", finisherJam: 0 },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    // c5a1bc (review H1): fifteen minutes, and twenty would not end with the band either: no "choose 20".
    id: "today-finisher-short-noslot",
    suffix: "today-finisher-short-noslot",
    window: "main",
    session: { seed: "returning", minutes: 15, stop: "today", finisherJam: 0 },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    // c5a1bb (review M2): twenty minutes whose plan does not end with the band: kept, and Today says so.
    id: "today-finisher-noslot",
    suffix: "today-finisher-noslot",
    window: "main",
    session: { seed: "returning", minutes: 20, stop: "today", finisherJam: 0 },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  {
    id: "today-mine",
    suffix: "today-mine",
    window: "main",
    session: {
      seed: "returning",
      minutes: 15,
      stop: "today",
      myExercises: [
        {
          recipe: { v: 1, shape: "box", root: "A", scale: "minorPentatonic", position: 5, subdivision: "eighths", bars: 3, direction: "upAndBack" },
          addedAt: 1_794_000_000_000,
        },
      ],
      chosenToday: [MOCK_17_KEY],
    },
    width: 1440,
    height: 900,
    settleMs: 300,
  },
  // What a Path builds on (plans/paths/NEW_PATHS.md, "UI spec for
  // prerequisites"): Shred for a new player, "Builds on" and "Start with
  // Alternate Picking first"; then Subscribe pressed, and the offer.
  {
    id: "path-unmet",
    suffix: "path-unmet",
    window: "main",
    session: { seed: "first", stop: "path", open: "shred" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "path-offer",
    suffix: "path-offer",
    window: "main",
    session: { seed: "first", stop: "path", open: "shred", subscribe: true },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "path-alternate",
    suffix: "path-alternate",
    window: "main",
    session: { seed: "returning", stop: "path" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "step-detail",
    suffix: "step-detail",
    window: "main",
    session: { seed: "returning", stop: "step" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "progress",
    suffix: "progress",
    window: "main",
    session: { seed: "returning", stop: "progress" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    // e2e finding 25: passed at 60 and 70, no clean tempo, best stretch 7 of 8.
    id: "progress-no-clean",
    suffix: "progress-no-clean",
    window: "main",
    session: { seed: "noClean", stop: "progress" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "progress-empty",
    suffix: "progress-empty",
    window: "main",
    session: { seed: "first", stop: "progress" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  // The companion (c4b2, c4b3; scenes c4b4): one proactive card per seed, first
  // on Progress; the Path suggestion last on Paths; the dot on the rail on Today.
  // Measured by `tests/layout/companion.spec.ts`; phone copies are added below.
  {
    id: "progress-week",
    suffix: "progress-week",
    window: "main",
    session: { seed: "week", stop: "progress" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  {
    id: "progress-plateau",
    suffix: "progress-plateau",
    window: "main",
    session: { seed: "plateau", stop: "progress" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  {
    id: "progress-milestone",
    suffix: "progress-milestone",
    window: "main",
    session: { seed: "milestone", stop: "progress" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  {
    id: "progress-level-done",
    suffix: "progress-level-done",
    window: "main",
    session: { seed: "levelDone", stop: "progress" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  {
    id: "paths-suggestion",
    suffix: "paths-suggestion",
    window: "main",
    session: { seed: "levelDone", stop: "paths" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  {
    id: "today-dot",
    suffix: "today-dot",
    window: "main",
    session: { seed: "week", stop: "today" },
    width: 1160,
    height: 800,
    settleMs: 300,
  },
  // The tours (card #50): Today with a three-part plan, then "Show me
  // around" from Settings. `?tourStop=N` walks to stop N.
  {
    id: "tour-learn",
    suffix: "tour-learn",
    window: "main",
    session: { seed: "returning", minutes: 15, stop: "today" },
    tour: "learn",
    width: 1400,
    height: 900,
    settleMs: 600,
  },
  {
    id: "tour-tools",
    suffix: "tour-tools",
    window: "main",
    tab: "beat",
    tour: "tools",
    width: 1400,
    height: 900,
    settleMs: 600,
  },
  {
    id: "tools",
    suffix: "tools",
    window: "main",
    session: { seed: "returning", stop: "tools" },
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "songs",
    suffix: "songs",
    window: "main",
    tab: "songs",
    // A song on the stage: the tab drawn, the facts about it above, and the
    // bar range, sections, speed and repeat under it.
    songs: { row: 0 },
    width: 1400,
    height: 900,
    // alphaTab lays the score out on this thread; give it room to finish.
    settleMs: 900,
  },
  {
    id: "songs-playing",
    suffix: "songs-playing",
    window: "main",
    tab: "songs",
    // The stage with the band playing: the bars, the sections, the speed, the
    // repeat, recording and the faders all on screen at once, under a tab that
    // has the cursor on it. The picture A13 is argued from, and the one the
    // layout suite measures "can you reach it while playing" against.
    songs: { row: 0, playing: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-portion",
    suffix: "songs-portion",
    window: "main",
    tab: "songs",
    // The centre of the mode: four bars dragged out on the tab, the band
    // drawn behind them with a handle at each end, the strip saying the same
    // thing in words, and one portion already kept under a name beside the
    // sections. Bars 5–8 of the fixture, which is the chorus — and the
    // fixture's two systems mean bars 4–8 would cross a line break, which is
    // the case `selectionBands` exists for.
    songs: { row: 0, select: { fromBar: 5, toBar: 8 }, keepAs: "The chorus" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-takes",
    suffix: "songs-takes",
    window: "main",
    tab: "songs",
    // The shelf, open off its own switch. It is a popover now rather than a
    // section under the stage, so this is the only way to photograph it.
    songs: { row: 0, takes: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-empty",
    suffix: "songs-empty",
    window: "main",
    tab: "songs",
    // The mode before you have brought anything in. No `songs` block, so no
    // library row is pressed and the empty state is what is on screen.
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "songs-review-rushing",
    suffix: "songs-review-rushing",
    window: "main",
    tab: "songs",
    // The coach's one thing, with its fix as a button: a tendency in the back
    // half of the passage, the bars it is about drawn underneath the
    // sentence, and a loop ready to press. The screen COACH_UX A4 is about.
    songs: { row: 0, review: "rushing" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-review-missed",
    suffix: "songs-review-missed",
    window: "main",
    tab: "songs",
    // The same passage lost on every go: three goes to step through, extras
    // between the notes where the hand kept going, and a second finding
    // behind "what else" — which is the half of A4 that says everything
    // else is there if you open it and never pushed.
    songs: { row: 0, review: "missed", openMore: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-review-clean",
    suffix: "songs-review-clean",
    window: "main",
    tab: "songs",
    // Praise that is about something: the bars, the number of goes, and
    // "come back to this" rather than a correction nobody needed. A4 again —
    // never generic praise.
    songs: { row: 0, review: "clean" },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-camera",
    suffix: "songs-camera",
    window: "main",
    tab: "songs",
    // W21 — the whole of the camera, end to end: the switch on, the promise
    // read, three seconds filmed by Chromium's fake device, and the review
    // playing it back with the verdict painted on the tape underneath. The
    // scene the layout suite measures for "does the review with a picture fit
    // the frame W18 gives it".
    songs: { row: 0, review: "rushing", camera: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-camera-small",
    suffix: "songs-camera-small",
    window: "main",
    tab: "songs",
    // W25 item 1 — the same review, at the smallest window the app will open
    // (`tauri.conf.json`: 480×780). The one the strip used to leave 181px of,
    // and the picture the layout suite's restored rule is argued from.
    songs: { row: 0, review: "rushing", camera: true },
    buildAt: { width: 1440, height: 900 },
    width: 480,
    height: 780,
    settleMs: 900,
  },
  {
    id: "songs-compare",
    suffix: "songs-compare",
    window: "main",
    tab: "songs",
    // W25 item 3 — then and now. The coach says this passage has come on, and
    // under the sentence are the two runs it is talking about: a month ago at
    // 70 % and tonight, side by side, held together by the BAR rather than by
    // the clock so the slower one still lines up.
    songs: { row: 0, review: "improved", camera: true, compare: true },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-clip",
    suffix: "songs-clip",
    window: "main",
    tab: "songs",
    // W25 item 2 — "Save as a video", open on its choices: which bars, which
    // way up, marks on or off, how long it will take and which container the
    // player is going to get. The clip itself is not made here; that takes as
    // long as the music does and belongs in a test that reads the bytes.
    songs: { row: 0, review: "rushing", camera: true, clip: "open" },
    width: 1100,
    height: 720,
    settleMs: 600,
  },
  {
    id: "songs-clip-make",
    suffix: "songs-clip-make",
    window: "main",
    tab: "songs",
    // ...and the same screen with the clip actually MADE. It runs the
    // compositor in real time, so it is here for `songs-camera.spec.ts` to
    // pull the bytes off `window.__SHOT_CLIP__` and ask whether they are a
    // video — which is the only question about a video worth asking, and one
    // no assertion about a Blob can answer.
    songs: { row: 0, review: "rushing", camera: true, clip: "make" },
    width: 1100,
    height: 720,
    settleMs: 200,
  },
  {
    id: "songs-camera-armed",
    suffix: "songs-camera-armed",
    window: "main",
    tab: "songs",
    // The stage with the camera OPEN and nothing recorded yet: the little
    // mirror over the tab, the switch lit, the strip still a strip. It is
    // what "the camera costs the strip no height" is measured against, now
    // that a review takes the strip's room (W25 item 1).
    songs: { row: 0, camera: true },
    width: 1100,
    height: 720,
    settleMs: 600,
  },
  {
    id: "songs-picker",
    suffix: "songs-picker",
    window: "main",
    tab: "songs",
    // The track picker, over the stage. Two tracks, so the ordering (guitars
    // before basses) and the tuning line are both visible.
    songs: {
      row: 0,
      picker: `\\title "Two parts"
\\tempo 120
.
\\track "Bass"
\\tuning d3 a2 d2 g1
\\ts 4 4 2.1.4 2.1.4 2.1.4 2.1.4 |
\\track "Guitar"
\\tuning e5 b4 g4 d4 a3 e3
\\ts 4 4 3.3.4 3.3.4 3.3.4 3.3.4 |`,
    },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-offer",
    suffix: "songs-offer",
    window: "main",
    tab: "songs",
    // A download caught, over the empty state — the screen a player meets
    // this on the first time. Not a marketing picture: it is here so the
    // layout suite can ask whether the strip and its two buttons fit at the
    // smallest window the app opens.
    downloadOffer: true,
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "songs-starter",
    suffix: "songs-starter",
    window: "main",
    tab: "songs",
    // The library on a fresh install: the seven pieces Yames ships with, each
    // marked as having come with the app, and the first of them on the stage.
    // The layout suite is what this is for — it asks whether the marker fits
    // beside a song's name without pushing anything out of the row.
    starterShelf: true,
    songs: { row: 0 },
    width: 1400,
    height: 900,
    settleMs: 900,
  },
  {
    id: "songs-library",
    suffix: "songs-library",
    window: "main",
    tab: "songs",
    // The sidebar with three songs of the player's own and the shelf folded
    // away under them (W35). No song on the stage: this scene is about the
    // LIST, and the layout suite is what opens it — one row per file, the
    // title across the whole row, no instrument and no bar count.
    starterShelf: true,
    songLibrary: "three",
    width: 1400,
    height: 900,
    settleMs: 600,
  },
  {
    id: "songs-long-title",
    suffix: "songs-long-title",
    window: "main",
    tab: "songs",
    // One song whose title is far wider than the panel. The row has to cut
    // it at the end and keep the whole of it on the tooltip, rather than
    // wrapping to two lines or pushing the panel sideways.
    songLibrary: "longTitle",
    width: 1400,
    height: 900,
    settleMs: 600,
  },
  {
    // A phone that knows a newer version is out (M11). Not a screenshot for
    // the site either: `scripts/mobile-shots.mjs` is what opens it, and only
    // a run with `YAMES_SIDELOAD=1` can draw anything — the build from a
    // store has no such row, which is the point of the whole switch.
    id: "newer-version",
    suffix: "newer-version",
    window: "main",
    tab: "beat",
    newerVersion: "1.3.0",
    width: 1400,
    height: 900,
    settleMs: 300,
  },
  {
    id: "widget",
    suffix: "widget",
    window: "floating",
    // The floating window's real size, from src-tauri/tauri.conf.json. No clip:
    // on Windows `.floating-widget.os-other` sets `height: 100vh` and drops the
    // corner radius, so the pill IS the window — give it a larger frame and it
    // stretches to fill it, pillarboxed in its own background.
    width: 400,
    height: 160,
    settleMs: 400,
  },
  // The neck stage (W4, revamp-3d). See `stage` above.
  { id: "stage-whole", suffix: "stage-whole", window: "main", stage: "whole", width: 1400, height: 900, settleMs: 200 },
  { id: "stage-zoom", suffix: "stage-zoom", window: "main", stage: "zoom", width: 1400, height: 900, settleMs: 200 },
  { id: "stage-pluck", suffix: "stage-pluck", window: "main", stage: "pluck", width: 1400, height: 900, settleMs: 0 },
  // The straight-on neck the practice runway sits under (M6).
  { id: "stage-flat", suffix: "stage-flat", window: "main", stage: "flat", width: 1400, height: 900, settleMs: 200 },
  // Every marker look on one string, as in the neck art direction's mock: on time, late, NOW, NEXT, the shape.
  { id: "stage-played", suffix: "stage-played", window: "main", stage: "played", width: 1400, height: 900, settleMs: 200 },
  // The Session's tab strip (mvp-tabstrip): before a Take, and during one.
  { id: "tabstrip-preview", suffix: "tabstrip-preview", window: "main", tabstrip: "preview", width: 1400, height: 900, settleMs: 100 },
  { id: "tabstrip-follow", suffix: "tabstrip-follow", window: "main", tabstrip: "follow", width: 1400, height: 900, settleMs: 100 },
  { id: "tabstrip-playing", suffix: "tabstrip-playing", window: "main", tabstrip: "playing", width: 1400, height: 900, settleMs: 100 },
  { id: "tabstrip-dense", suffix: "tabstrip-dense", window: "main", tabstrip: "dense", width: 1400, height: 900, settleMs: 100 },
  { id: "tabstrip-paused", suffix: "tabstrip-paused", window: "main", tabstrip: "paused", width: 1400, height: 900, settleMs: 100 },
];

/**
 * The learning side and the first run, at a phone's size (M7, the MVP).
 *
 * The same scenes as above — same seed, same walk through what a player
 * presses — framed at 360×800, the narrowest Android phone people still
 * buy. They mean "a phone" only when served from the phone build
 * (`YAMES_MOBILE=1`, the second server in playwright.config.ts): the phone's
 * layout hangs off `.main-window.is-mobile`, not off a width.
 * `tests/layout/phone-learning.spec.ts` measures them at 360 and 412.
 */
export const PHONE_LEARNING_SCENES = [
  "firstrun-welcome",
  "firstrun-welcome-fresh",
  "firstrun-instrument",
  "firstrun-start",
  "firstrun-start-harmony",
  "firstrun-start-path",
  "firstrun-start-level",
  "firstrun-start-level-harmony",
  "firstrun-ready",
  "firstrun-ready-harmony",
  "today-first",
  "today-drums",
  "today-returning",
  "today-line",
  "today-line-song-due",
  "today-no-paths",
  "today-focus-two",
  "today-focus-three-one",
  "today-mix-empty",
  "paths-mix",
  "session-ready",
  "session-playing",
  "session-playing-neck",
  "session-warmup-ready",
  "session-warmup",
  // The runway view's Take (mvp-runway): only the runway is on screen while
  // it runs ("one picture at a time").
  "session-runway-ready",
  "session-runway-playing",
  // Fingers on the dots, the start pill and Watch, on a phone (2026-11-18).
  "session-neck-sweep",
  // Exercises played over the band, from their Step page: the band's slider
  // is a thumb's 44 px to drag along (card #93).
  "session-neck-triads",
  "session-variant-e",
  "session-between",
  "session-result",
  "session-no-catch",
  "session-recap",
  "session-edge-result",
  "session-input-off",
  "session-input-failed",
  "session-ungraded-ready",
  "session-ungraded-result",
  "session-ungraded-recap",
  "session-ask-ready",
  "session-ask-ready-runway",
  "session-ready-signal",
  "coach-ready-again",
  "coach-take-order",
  "coach-ungraded-ready",
  "coach-ungraded-result",
  "coach-next",
  "coach-next-order",
  "coach-loop-front",
  "coach-leave-it",
  "coach-once-more",
  "coach-measured",
  "coach-loop",
  "coach-after-loop",
  "progress-ungraded",
  "paths",
  "paths-mine",
  "path-alternate",
  "path-unmet",
  "path-offer",
  "firstrun-start-basics",
  "step-detail",
  "progress",
  "tools",
] as const;

for (const id of PHONE_LEARNING_SCENES) {
  const desktop = SHOTS.find((s) => s.id === id);
  if (desktop) {
    SHOTS.push({ ...desktop, id: `phone-${id}`, suffix: `phone-${id}`, width: 360, height: 800 });
  }
}
// The header's input sheet on a phone (w3-setup F1), opened by `input-sheet.spec.ts`.
{
  const desktop = SHOTS.find((s) => s.id === "today-input-heard");
  if (desktop) SHOTS.push({ ...desktop, id: "phone-today-input-heard", suffix: "phone-today-input-heard", width: 360, height: 800 });
}
// Finding 25's longer line on a phone, measured by `progress-line.spec.ts`
// (not in the list above, whose every scene the thumb sweep walks).
{
  const desktop = SHOTS.find((s) => s.id === "progress-no-clean");
  if (desktop) SHOTS.push({ ...desktop, id: "phone-progress-no-clean", suffix: "phone-progress-no-clean", width: 360, height: 800 });
}

// A key-moved Exercise's own how-to on a phone (card #79), measured by
// `tests/layout/session-variant-text.spec.ts` (session-variant-e is in the list
// above since the band's slider became thumb-sized, card #93). Today back after
// a break on a phone: its header and line read together (hd1). Today's
// finisher on a phone, with its "Remove from today" (fin1).
for (const id of ["session-variant-runway", "step-line", "today-back", "today-mine", "paths-mine-today", "today-finisher"]) {
  const desktop = SHOTS.find((s) => s.id === id);
  if (desktop) SHOTS.push({ ...desktop, id: `phone-${id}`, suffix: `phone-${id}`, width: 360, height: 800 });
}

// The companion's scenes on a phone (c4b4): the card on Progress, the
// suggestion on Paths, the dot on the tab bar.
for (const id of ["progress-week", "progress-plateau", "progress-milestone", "paths-suggestion", "today-dot"]) {
  const desktop = SHOTS.find((s) => s.id === id);
  if (desktop) SHOTS.push({ ...desktop, id: `phone-${id}`, suffix: `phone-${id}`, width: 360, height: 800 });
}

// The Notebook on a phone (leg c4a2): the sheet's "Ask | Notebook".
{
  const notebook = SHOTS.find((s) => s.id === "notebook");
  if (notebook) SHOTS.push({ ...notebook, id: "phone-notebook", suffix: "phone-notebook", width: 360, height: 800 });
}

// w3-attempt: every state of the transport cluster (fw-shots/w3-attempt/mocks/SPEC.md
// "Per state"). Today's five-minute plan (its Next names the following step); `?view=`
// opens any of them in the Neck, Runway or Tab view; phone sizes are the same scenes.
{
  const base = { seed: "returning" as const, minutes: 5 as const };
  const at = (id: string, session: NonNullable<Shot["session"]>, settleMs = 900): Shot => ({
    id: `w3a-${id}`,
    suffix: `w3a-${id}`,
    window: "main",
    session,
    width: 1440,
    height: 900,
    settleMs,
  });
  SHOTS.push(
    at("ready", { ...base, stop: "ready" }),
    at("ready-floor", { ...base, stop: "ready", tempo: -20 }),
    at("ready-remembered", { seed: "returning", stop: "ready", path: "alternate-picking", exercise: "even-eighths.four-fingers", remembered: 60 }),
    at("ask", { ...base, stop: "ready", grading: "ask" }),
    at("playing", { ...base, stop: "playing" }),
    at("practice-try", { ...base, stop: "practiceTry" }),
    at("three-tries", { ...base, stop: "threeTries" }),
    at("scoring", { ...base, stop: "scoring" }),
    at("result-below", { ...base, take: "below", stop: "between" }, 300),
    at("result-up", { ...base, take: "pass", stop: "result" }, 300),
    at("result-passed", { ...base, take: "pass", stop: "result", tempo: 2 }, 300),
    at("nocatch", { ...base, take: "noCatch", stop: "noCatch" }, 300),
    at("ungraded", { ...base, stop: "result", grading: "off" }, 300),
    at("loop", { ...base, take: "below", stop: "loop" }),
    at("timed-ready", { seed: "returning", minutes: 10, stop: "timedReady" }),
    at("timed-running", { seed: "returning", minutes: 10, stop: "timed" }),
    at("timed-paused", { seed: "returning", minutes: 10, stop: "timedPaused" }),
  );
}

export function shotById(id: string): Shot | undefined {
  return SHOTS.find((s) => s.id === id);
}

/** `docs/img/metronome/ember-metronome.webp` */
export function shotPath(shot: Shot, theme: string): string {
  return `${shot.id}/${theme}-${shot.suffix}.webp`;
}
