/**
 * A stand-in Tauri backend, for screenshots only.
 *
 * `shots.html` is not part of the app: `vite build` is given `index.html` as
 * its single input, so nothing in this folder reaches a release. It exists so
 * the screenshots on the website and in the README can be taken from the real
 * UI — the same components, the same stylesheets, the same engine — without a
 * Rust build, an audio device, or the machine's own practice history.
 *
 * It is deliberately a sibling of `devShim.local.ts` rather than a copy of it:
 * that file is gitignored scratch for looking at layout, and it answers
 * whatever its author needed that day. This one is committed, and every answer
 * it gives is a decision about what the pictures show.
 */
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { Shot, TakeRecipe } from "./scenarios";
import { RUNNABLE_PATH_IDS } from "../session/packs";
import { IS_MOBILE } from "../platform";
import { storedFocus } from "../session/focus";
import { dayKey } from "../session/swap";
import { CHOSEN_TODAY_KEY } from "../session/chosenToday";
import { FINISHER_KEY } from "../session/finisherToday";
import { STARTER_JAMS } from "../jam/jams";
import { jamToSetlistStep } from "../setlist/setlists";
import { bandStateForBar } from "../jam/practice";
import type { JamEngineConfig } from "../jam/types";
import { importSong } from "../songs/import";
import { newSongRecord } from "../songs/library";
import type { SongRecord } from "../songs/library";
import { scriptFindings, scriptPass } from "../containers/songs/review/reviewFixtures";
import type { ScoreSchedule, SongTransport } from "../songs/types";
import type { CleanTempoSpanRow, ExerciseCeilingRow, PathStateRow, PathTakeRow, ScorerPassBar, ScorerPassResult, ScorerTakeGrade } from "../ipc";
import { weekTotals } from "../session/totals";
import { playerWeekStart } from "../coach/weekly";
import {
  COACH_REPORT_SENTENCE,
  coachFeedOption,
  coachReportOption,
  freePlayFinding,
  toolFindingOption,
  inputFailOption,
  lowConfidenceFeedback,
  reportableRun,
  toolRunsHistory,
  toolRunsOption,
} from "./toolCoachFixtures";

/**
 * The library in the sidebar.
 *
 * The sidebar is in frame on every window shot, so this is what the world
 * sees. Four presets fill the list without running past the fold, and the
 * names are the exercises a guitarist would actually keep.
 */
const PRESETS = [
  { id: "p1", name: "Warm-up", bpm: 80, subdivision: 1, timeSignature: 4,
    beatGroups: [4], soundType: "wood", volume: 0.7, view: "beat", createdAt: 1 },
  { id: "p2", name: "Gallop 16ths", bpm: 96, subdivision: 4, timeSignature: 4,
    beatGroups: [4], soundType: "drum", volume: 0.7, view: "beat", createdAt: 2 },
  { id: "p3", name: "Alt picking", bpm: 120, subdivision: 2, timeSignature: 4,
    beatGroups: [4], soundType: "drum", volume: 0.7, view: "beat", createdAt: 3 },
  { id: "p4", name: "Odd meter", bpm: 88, subdivision: 2, timeSignature: 7,
    beatGroups: [3, 2, 2], soundType: "click", volume: 0.7, view: "beat", createdAt: 4 },
];

/** The drill tab's library. `view: "drill"` is what puts them on that list. */
const DRILLS = [
  { id: "d1", name: "Slow climb", bpm: 60, subdivision: 1, timeSignature: 4,
    beatGroups: [4], soundType: "click", volume: 0.7, view: "drill", createdAt: 5,
    speedRamp: { startBpm: 60, targetBpm: 135, increment: 5, decrement: 3,
      barsPerStep: 8, beatsPerBar: 4, mode: "linear", cyclic: false, warmupBeats: 4 } },
  { id: "d2", name: "Push and pull", bpm: 90, subdivision: 2, timeSignature: 4,
    beatGroups: [4], soundType: "click", volume: 0.7, view: "drill", createdAt: 6,
    speedRamp: { startBpm: 90, targetBpm: 150, increment: 8, decrement: 4,
      barsPerStep: 6, beatsPerBar: 4, mode: "zigzag", cyclic: true, warmupBeats: 4 } },
];

/**
 * The routine ends with the band (JAM_MODE §8.5).
 *
 * Built through `jamToSetlistStep` rather than hand-written, so the picture
 * cannot show a step shape the app would never produce — the meter, the
 * tempo and the fallback click are all copied from the starter jam exactly
 * as pressing "Add a jam" would copy them.
 */
const JAM_STEP = {
  ...jamToSetlistStep(STARTER_JAMS[0]),
  trigger: { kind: "manual" as const },
  transition: { kind: "cut" as const },
};

/**
 * What the app answers when it is asked its own version.
 *
 * A fixed string rather than `package.json`'s: these pictures are compared
 * across releases, and a version row that changes on every bump would make
 * every one of them differ for no reason anybody cares about.
 */
const APP_VERSION = "1.2.1";

const SETLISTS = [
  {
    id: "c1", name: "Daily routine", createdAt: 1, repeat: 1, countIn: 0,
    steps: [
      { id: "s1", name: "Loosen up", bpm: 70, subdivision: 1, timeSignature: 4,
        beatGroups: [4], soundType: "wood", volume: 0.7,
        trigger: { kind: "bars", bars: 8 }, transition: { kind: "cut" } },
      { id: "s2", name: "Alt picking", bpm: 96, subdivision: 4, timeSignature: 4,
        beatGroups: [4], soundType: "wood", volume: 0.7,
        trigger: { kind: "seconds", seconds: 120 }, transition: { kind: "countIn", bars: 2 } },
      { id: "s3", name: "Cool down", bpm: 60, subdivision: 1, timeSignature: 4,
        beatGroups: [4], soundType: "wood", volume: 0.7,
        trigger: { kind: "bars", bars: 16 }, transition: { kind: "countIn", bars: 1 } },
      JAM_STEP,
    ],
  },
];

/**
 * Three takes of the slow blues, so the shelf photographs with something on
 * it. Fixed timestamps rather than "an hour ago", so the picture is the same
 * whenever it is taken.
 */
const TAKES = [
  { id: "tk3", jamId: STARTER_JAMS[0].id, createdAt: new Date(2026, 1, 18, 20, 12).getTime(),
    durationSec: 402, path: "takes/tk3.wav" },
  { id: "tk2", jamId: STARTER_JAMS[0].id, createdAt: new Date(2026, 1, 18, 19, 51).getTime(),
    durationSec: 247, path: "takes/tk2.wav" },
  { id: "tk1", jamId: STARTER_JAMS[0].id, createdAt: new Date(2026, 1, 16, 11, 30).getTime(),
    durationSec: 118, path: "takes/tk1.wav" },
];

/**
 * W21 — the take the camera scene records, and the sound it plays back.
 *
 * A WAV, base64'd into a data URL: the review plays the take's MIX in an
 * `<audio>` element and reads the clock off it, so a scene with no audio is a
 * scene whose tape never moves. Built rather than checked in because
 * forty-four bytes of header and a run of samples is shorter to write than to
 * explain.
 *
 * **It carries a quiet tone rather than silence (W25).** The clip export
 * routes this file through a `MediaElementAudioSourceNode` into the recorder,
 * and a graph that is not connected at all produces a perfectly valid audio
 * track full of zeros — which is indistinguishable from a correct export of
 * silence. With a tone in it, decoding the finished clip and looking at the
 * peak is a real answer to "did the sound get in", which is the one question
 * about a shared clip nobody can answer by looking.
 */
function takeWav(seconds: number): string {
  const rate = 8000;
  const samples = Math.round(rate * seconds);
  const bytes = new Uint8Array(44 + samples * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples * 2, true);
  // A 220 Hz sine at about a tenth of full scale — loud enough to survive
  // being encoded to AAC and measured, quiet enough that nobody running the
  // harness with speakers on is startled.
  for (let i = 0; i < samples; i++) {
    view.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 3200), true);
  }
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Long enough to be the whole pass, which W25 made it have to be.
 *
 * It used to be one second, which was plenty when the only thing reading it
 * was the review's clock. "Save as a video" plays the take THROUGH — in real
 * time, from wherever the chosen bars start — so a one-second file is a clip
 * that ends before it begins. Twenty-two seconds covers the fixture's eight
 * bars at 96 BPM (twenty) with headroom, and costs the harness half a
 * megabyte of data URL that never leaves the browser.
 */
const TAKE_WAV = takeWav(22);

const SHOT_TAKE_ID = "w21";
/**
 * W25 — the run from a month ago, for then-and-now.
 *
 * The take's PATH is the join between the store's row and the shelf's
 * listing, which is how the real app pairs an attempt with its recording, so
 * the mock has to be consistent about it in both places or the compare finds
 * nothing and says nothing — which is exactly the failure it should have.
 */
const OLD_ATTEMPT_ID = "w25-then";
const OLD_TAKE_ID = "w25then";
/**
 * The same tone as tonight's, because the older side has to PLAY: the
 * comparison drives two media elements and the harness has no asset protocol
 * behind it, so the "path" is the sound itself (`songs/camera/src.ts` hands
 * anything that is already a URL straight to the element).
 */
const OLD_TAKE_PATH = TAKE_WAV;

/**
 * W25 — a thumbnail, drawn rather than checked in.
 *
 * The shelf's whole point is that a take LOOKS like a take, and an empty grey
 * box proves nothing about that. The real one is a frame of the player's
 * picture; this is a few hundred bytes of gradient with a shape on it, which
 * is enough to show that the box holds an image, keeps its aspect and is
 * cropped rather than squashed.
 */
function shotThumb(hue: number): string {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const sky = ctx.createLinearGradient(0, 0, 320, 180);
  sky.addColorStop(0, `hsl(${String(hue)} 55% 38%)`);
  sky.addColorStop(1, `hsl(${String((hue + 40) % 360)} 45% 18%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 320, 180);
  ctx.fillStyle = `hsl(${String((hue + 180) % 360)} 70% 62%)`;
  ctx.beginPath();
  ctx.ellipse(150, 120, 74, 46, -0.3, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL("image/jpeg", 0.7);
}

/**
 * Three goes at the song, for the shelf (W25 item 4).
 *
 * Two filmed and one not, which is the mix the filter exists for, and each
 * with an attempt behind it so the row can say what it was a go AT. Built
 * lazily because the thumbnails need a canvas and this file is evaluated
 * before the page has one.
 */
type ShotSongTake = {
  id: string;
  createdAt: number;
  durationSec: number;
  path: string;
  thumbPath?: string;
  videoPath?: string;
  videoBytes?: number;
  startBar: number;
  endBar: number;
  tempoPercent: number;
  passes: number;
  score: number;
};

let shotSongTakes: ShotSongTake[] | null = null;
function songShelfTakes(): ShotSongTake[] {
  if (!shotSongTakes) {
    const day = 24 * 60 * 60 * 1000;
    shotSongTakes = [
      {
        id: "sh3",
        createdAt: Date.now() - 2 * 60 * 60 * 1000,
        durationSec: 21,
        // A fragment on the data URL, so the three rows have three DIFFERENT
        // paths: the shelf joins a take to its attempt on the WAV's path, and
        // three takes at one path would all be the same go.
        path: `${TAKE_WAV}#sh3`,
        thumbPath: shotThumb(28),
        videoPath: TAKE_WAV,
        videoBytes: 4_100_000,
        startBar: 4,
        endBar: 7,
        tempoPercent: 90,
        passes: 3,
        score: 88,
      },
      {
        id: "sh2",
        createdAt: Date.now() - 2 * day,
        durationSec: 34,
        path: `${TAKE_WAV}#sh2`,
        startBar: 0,
        endBar: 7,
        tempoPercent: 100,
        passes: 1,
        score: 71,
      },
      {
        id: "sh1",
        createdAt: Date.now() - 9 * day,
        durationSec: 48,
        path: `${TAKE_WAV}#sh1`,
        thumbPath: shotThumb(205),
        videoPath: TAKE_WAV,
        videoBytes: 9_400_000,
        startBar: 4,
        endBar: 7,
        tempoPercent: 70,
        passes: 4,
        score: 54,
      },
    ];
  }
  return shotSongTakes;
}
const SHOT_TAKE_JAM = "shot-song";

/** The coach model scenes' download: whether one runs, and whether a cancel removed its bytes. */
const coachDl = { running: false, discarded: false };
/** The `olderCopy` scene: whether its Remove was pressed. */
const coachOlderCopyRemoved = { value: false };

/**
 * `get_model_status` as an ms2 backend answers it for the coach model scenes:
 * each tier on its own, the free space, a paused download's kept bytes.
 */
function coachModelStatus(world: NonNullable<Shot["coachModel"]>, discarded: boolean) {
  const sizes = { standard: 2_497_280_256, full: 5_027_783_488 } as const;
  const both = world === "bothOnDisk" || world === "olderCopy";
  const tiers = (["standard", "full"] as const).map((tier) => ({
    tier,
    onDisk: both,
    sizeBytes: both ? sizes[tier] : 0,
    family: both ? "qwen3" : null,
    updateRecommended: false,
    partialBytes: world === "paused" && tier === "full" && !discarded ? 1_200_000_000 : 0,
    downloadBytes: sizes[tier],
    checksumPinned: true,
    olderCopyBytes: world === "olderCopy" && tier === "full" && !coachOlderCopyRemoved.value ? sizes.full : 0,
  }));
  return {
    brainReady: both,
    brainTier: both ? "standard" : null,
    brainFamily: both ? "qwen3" : null,
    brainSizeBytes: both ? sizes.standard + sizes.full : 0,
    voiceReady: both,
    voiceSizeBytes: 0,
    studioRecommended: true,
    standardRecommended: true,
    brainUpdateRecommended: false,
    tiers,
    freeBytes: world === "lowStorage" ? 3_100_000_000 : 120_000_000_000,
  };
}

function baseState(theme: string) {
  return {
    // 120 reads ALLEGRO on the tempo scale; 4/4 with eighths is the setting
    // nobody has to decode.
    bpm: 120,
    isPlaying: false,
    subdivision: 2,
    timeSignature: 4,
    beatGroups: [4],
    accentMode: "groups",
    soundType: "drum",
    volume: 0.7,
    freeMode: false,
    countIn: { beats: 0, done: 0 },
    theme,
    accentColor: "#88ccff",
    mode: "comfortable",
    corner: "bottom-right",
    alwaysOnTop: false,
    widgetAlwaysOnTop: false,
    instrument: "electric-guitar",
    // The drill screen reads its whole form off this, so it is the numbers in
    // the drill shot: a climb from 60 to 135, which is the example the
    // website's drill copy already uses.
    speedRamp: {
      startBpm: 60,
      targetBpm: 135,
      increment: 5,
      decrement: 3,
      barsPerStep: 8,
      beatsPerBar: 4,
      subdivision: 1,
      mode: "linear",
      cyclic: false,
      aggressiveness: "moderate",
      active: false,
      currentStep: 0,
      currentBpm: 60,
      direction: "up",
      barsInStep: 0,
      completed: false,
      warmupBeats: 4,
      warmupCount: 0,
    },
  };
}

/**
 * The one song in the library on a Songs shot.
 *
 * Written here in alphaTex, like the importer's fixtures and for the same
 * reason: the app ships no songs and this repository holds no real ones
 * (`plans/SONGS.md` S0.4). Eight bars in two named sections, so the section
 * chips, the bar range and a tab worth scrolling are all in frame.
 */
/**
 * The song on the stage, and the band under it.
 *
 * The guitar is track 0 and is the part the shot plays; the drums and the
 * bass are what the engine plays behind it, and they are here so the band's
 * faders on the stage have rows to be about (`W13-SONGS-ENGINE.md` item 4).
 * `\articulation defaults` is what makes the drum names parse at all.
 */
/**
 * The eight bars of drums and bass every song on the stage is played over.
 *
 * Its own constant since W31, when the stage grew two more songs to be
 * photographed with: the band is what the faders on the strip are ABOUT, and
 * a scene whose song had no band never finished building.
 */
const SHOT_BAND_TEX = `\\track "Drums"
\\instrument percussion
\\articulation defaults
\\ts 4 4 (KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
(KickHit HiHatClosed).4 HiHatClosed.4 (SnareHit HiHatClosed).4 HiHatClosed.4 |
\\track "Bass"
\\tuning g2 d2 a1 e1
\\ts 4 4 5.4.4 5.4.4 5.4.4 5.4.4 |
5.4.4 5.4.4 5.4.4 5.4.4 |
3.4.4 3.4.4 3.4.4 3.4.4 |
3.4.4 3.4.4 3.4.4 3.4.4 |
8.4.4 8.4.4 8.4.4 8.4.4 |
8.4.4 8.4.4 8.4.4 8.4.4 |
7.4.4 7.4.4 7.4.4 7.4.4 |
7.4.4 7.4.4 7.4.4 7.4.4 |`;

const SHOT_SONG_TEX = `\\title "Practice piece"
\\artist "Written for the pictures"
\\tempo 96
.
\\track "Guitar"
\\tuning e5 b4 g4 d4 a3 e3
\\section Verse
\\ts 4 4 5.5.8 7.5.8 5.4.8 7.4.8 5.5.8 7.5.8 5.4.8 7.4.8 |
5.5.8 7.5.8 5.4.8 7.4.8 5.5.8 7.5.8 5.4.8 7.4.8 |
3.5.8 5.5.8 3.4.8 5.4.8 3.5.8 5.5.8 3.4.8 5.4.8 |
3.5.8 5.5.8 3.4.8 5.4.8 3.5.8 5.5.8 3.4.8 5.4.8 |
\\section Chorus
8.5.8 10.5.8 8.4.8 10.4.8 8.5.8 10.5.8 8.4.8 10.4.8 |
8.5.8 10.5.8 8.4.8 10.4.8 8.5.8 10.5.8 8.4.8 10.4.8 |
7.5.8 8.5.8 7.4.8 8.4.8 7.5.8 8.5.8 7.4.8 8.4.8 |
7.5.8 8.5.8 7.4.8 8.4.8 7.5.8 8.5.8 7.4.8 8.4.8 |
${SHOT_BAND_TEX}`;

/**
 * `?song=sixteenths` — the same eight bars, played four times as fast.
 *
 * W31: a scrolling tab has one failure mode that only shows up in a picture,
 * and it is density — the numbers touching, or shrinking until a phone cannot
 * read them. Eighth notes never reach it. Sixteenths at 96 do, which is what
 * a player practising a run actually has in front of them.
 */
const SIXTEENTHS_BAR_A =
  "5.5.16 7.5{h}.16 8.5.16 7.5.16 5.5.16 7.5.16 8.5.16 10.5.16 5.4.16 7.4.16 8.4.16 7.4.16 5.4.16 7.4.16 8.4.16 10.4.16 |";
const SIXTEENTHS_BAR_B =
  "3.5.16 5.5.16 7.5.16 5.5.16 3.5.16 5.5.16 7.5.16 8.5.16 3.4.16 5.4.16 7.4.16 5.4.16 3.4.16 5.4.16 7.4.16 8.4.16 |";

const SHOT_SONG_SIXTEENTHS = `\\title "Sixteenths"
\\artist "Written for the pictures"
\\tempo 96
.
\\track "Guitar"
\\tuning e5 b4 g4 d4 a3 e3
\\section Run
\\ts 4 4 ${SIXTEENTHS_BAR_A}
${SIXTEENTHS_BAR_A}
${SIXTEENTHS_BAR_B}
${SIXTEENTHS_BAR_B}
\\section Answer
${SIXTEENTHS_BAR_A}
${SIXTEENTHS_BAR_A}
${SIXTEENTHS_BAR_B}
${SIXTEENTHS_BAR_B}
${SHOT_BAND_TEX}`;

/**
 * `?song=seven` — seven strings, and every small mark a tab can carry.
 *
 * W31: the tab has as many lines as the tuning has, and the letters in the
 * gaps between notes have to fit around the numbers rather than instead of
 * them. A hammer-on, a pull-off, a slide, a bend, a tie, a dead note, a ghost
 * note, a palm-muted run and a let ring, in eight bars.
 */
const SHOT_SONG_SEVEN = `\\title "Seven strings"
\\artist "Written for the pictures"
\\tempo 96
.
\\track "Guitar"
\\tuning e5 b4 g4 d4 a3 e3 b2
\\section Riff
\\ts 4 4 0.7{pm}.8 0.7{pm}.8 3.7{pm}.8 0.7{pm}.8 0.7.8 5.7{h}.8 3.7.8 0.7.8 |
0.7{pm}.8 0.7{pm}.8 3.7{pm}.8 0.7{pm}.8 x.7.8 x.7.8 3.7{sl}.8 5.7.8 |
7.6.8 9.6{h}.8 7.6.8 5.6.8 7.6{-}.4 9.6{b (0 4)}.4 |
7.6.8 9.6.8 10.6{lr}.4 (7.5 9.4 9.3).4 (7.5 9.4 9.3).4 |
\\section Answer
12.3{lr}.4 14.3.4 12.3.8 14.3{h}.8 15.3.8 14.3.8 |
12.3.4 14.3.4 12.3.8 10.3.8 12.3{g}.8 10.3.8 |
0.7.8 0.7.8 3.7.8 0.7.8 5.6.8 3.6.8 0.6.8 0.6.8 |
0.7.4 0.7.4 (0.7 0.6 0.5).2 |
${SHOT_BAND_TEX}`;

/**
 * `?song=long` — a hundred and twenty bars, six sections and a repeat (W34).
 *
 * The owner, 2026-09-21: *"I imported a tab and it feels like it's not
 * rendering the entire song, just a section of it"*. Every song written for
 * these pictures until now was eight bars, which fits on two systems and can
 * never show that: the whole failure is about a page taller than the frame
 * it scrolls in. This one is six screens of music, so bar 100 is a real
 * scroll away and the bars past the fold are the question.
 *
 * Built by a loop rather than typed out, because a hundred and twenty bars of
 * hand-written alphaTex is a hundred and twenty chances to make a typo that
 * reads as a rendering bug. The repeat in the Bridge is what makes played
 * bars and printed bars differ, which is the other half of the same report.
 */
const LONG_SECTIONS = ["Intro", "Verse", "Bridge", "Chorus", "Solo", "Outro"];
const LONG_BARS_PER_SECTION = 20;

function longSongTex(): string {
  const lines: string[] = [
    `\\title "The long one"`,
    `\\artist "Written for the pictures"`,
    `\\tempo 96`,
    ".",
    `\\track "Guitar"`,
    `\\tuning e5 b4 g4 d4 a3 e3`,
  ];
  let bar = 0;
  for (const [s, section] of LONG_SECTIONS.entries()) {
    lines.push(`\\section ${section}`);
    for (let i = 0; i < LONG_BARS_PER_SECTION; i++) {
      // Every bar reads differently, so a picture of bar 100 cannot be
      // mistaken for a picture of bar 4.
      const fret = 3 + (bar % 8) * 2;
      const notes = [5, 5, 4, 4, 5, 5, 4, 4]
        .map((string, n) => `${String(fret + (n % 2) * 2)}.${String(string)}.8`)
        .join(" ");
      // One repeated block, in the middle of the Bridge: printed bars and
      // played bars part company there and nowhere else.
      const open = s === 2 && i === 4 ? "\\ro " : "";
      const close = s === 2 && i === 7 ? "\\rc 2 " : "";
      const meter = bar === 0 ? "\\ts 4 4 " : "";
      lines.push(`${open}${close}${meter}${notes} |`);
      bar += 1;
    }
  }
  lines.push(SHOT_BAND_TEX);
  return lines.join("\n");
}

/**
 * `?song=band2` / `band6` / `band12` — a file with that many parts (W36 item 4).
 *
 * The owner's screenshot of the "More" panel: the band's rows wider than the
 * panel, the mute switches cut in half at the right edge, a sideways
 * scrollbar, and the part names cut to seven letters with room to spare. Not
 * one of them is visible on a three-part file, which is every song written
 * for these pictures until now — a lane is only squeezed once there are
 * enough of them to put a scrollbar down the side, and a name is only cut
 * once it is longer than the box it was pinned into.
 *
 * So: the number of parts is a knob, and one of them carries a forty-
 * character name, which is about what a Guitar Pro file off the internet
 * calls its second rhythm guitar.
 */
const LONG_PART_NAME = "Additional Rhythm Guitar, Left Channel!!";

function bandSongTex(parts: number): string {
  const figure = [
    "\\ts 4 4 5.4.4 5.4.4 5.4.4 5.4.4 |",
    "5.4.4 5.4.4 5.4.4 5.4.4 |",
    "3.4.4 3.4.4 3.4.4 3.4.4 |",
    "3.4.4 3.4.4 3.4.4 3.4.4 |",
  ].join("\n");
  const extras: string[] = [];
  for (let i = 1; i < parts; i++) {
    // The long name goes on the second part, where it is the first thing a
    // reader of the panel meets.
    const name = i === 1 ? LONG_PART_NAME : `Part ${String(i + 1)}`;
    extras.push(`\\track "${name}"\n\\tuning e5 b4 g4 d4 a3 e3\n${figure}`);
  }
  return `\\title "A full band"
\\artist "Written for the pictures"
\\tempo 96
.
\\track "Guitar"
\\tuning e5 b4 g4 d4 a3 e3
\\section Verse
${figure}
${extras.join("\n")}`;
}

/** `band2`, `band6`, `band12` — how many parts the file has. */
function bandPartsAsked(choice: string): number | null {
  const match = /^band(\d+)$/.exec(choice);
  if (!match) return null;
  const parts = Number(match[1]);
  return parts >= 1 && parts <= 16 ? parts : null;
}

let songRecord: SongRecord | null = null;
let songRecordFor = "";

/**
 * Which of the three songs a shot is about, off the page's own query.
 *
 * `?song=` rather than a field on the scene: the three differ only in the
 * notes, every scene means the same thing with any of them, and a field would
 * have been three copies of every Songs recipe in `scenarios.ts`.
 */
function songChoice(): string {
  const asked = new URLSearchParams(window.location.search).get("song") ?? "";
  if (asked === "sixteenths" || asked === "seven" || asked === "long") return asked;
  return bandPartsAsked(asked) === null ? "default" : asked;
}

/** Built once: parsing is the expensive half and the shot never changes it. */
function songShotRecord(): SongRecord {
  const choice = songChoice();
  if (!songRecord || songRecordFor !== choice) {
    const parts = bandPartsAsked(choice);
    const tex =
      parts !== null
        ? bandSongTex(parts)
        : choice === "sixteenths"
        ? SHOT_SONG_SIXTEENTHS
        : choice === "seven"
          ? SHOT_SONG_SEVEN
          : choice === "long"
            ? longSongTex()
            : SHOT_SONG_TEX;
    const name =
      choice === "default" ? "Practice piece.alphatex" : `${choice}.alphatex`;
    const bytes = new TextEncoder().encode(tex);
    songRecord = newSongRecord(importSong(bytes, name, 0).score, bytes);
    songRecordFor = choice;
  }
  return songRecord;
}

/**
 * A library for the scenes that photograph the LIST (W35).
 *
 * Three songs of the player's own, or one with a title far wider than the
 * panel. Built through the real importer out of the same alphaTex the stage
 * scenes use, so the rows are real rows — one file each, with a real id and a
 * real artist under the title.
 *
 * The long one is a real sentence rather than a run of x's: a title cut off
 * at the end has to still read like the beginning of a name.
 */
const LONG_TITLE =
  "Rondo in C for two guitars and a very patient metronome, second movement";

function songLibraryRecords(which: "three" | "longTitle"): SongRecord[] {
  const build = (tex: string, file: string, name?: string) => {
    const bytes = new TextEncoder().encode(tex);
    const record = newSongRecord(importSong(bytes, file, 0).score, bytes);
    return name ? { ...record, name } : record;
  };
  if (which === "longTitle") {
    return [build(SHOT_SONG_TEX, "Practice piece.alphatex", LONG_TITLE)];
  }
  return [
    build(SHOT_SONG_TEX, "Practice piece.alphatex"),
    build(SHOT_SONG_SIXTEENTHS, "sixteenths.alphatex"),
    build(SHOT_SONG_SEVEN, "seven.alphatex"),
  ];
}

/**
 * The scorer's grade of a Session Take (`score.rs` `TakeGrade`), per recipe.
 * Bars are four beats: every Exercise a scene plays is in 4/4.
 */
function mockTakeGrade(
  recipe: TakeRecipe,
  onsets: ScoreSchedule["onsets"],
  passBars: readonly ScorerPassBar[] = [],
): ScorerTakeGrade {
  const even = recipe === "pass" || recipe === "passSlip" || recipe === "passWindow" ? 0.87 : recipe === "nearMiss" ? 0.83 : 0.74;
  const caught = recipe !== "noCatch";
  const lastBeat = onsets.reduce((most, o) => Math.max(most, o.beat), 0);
  const barCount = Math.floor(lastBeat / 4) + 1;
  // `passWindow`: the stretch that held starts on bar 2 (e2e finding 24), with
  // bar 1 and the last bar slipped outside it, when the Take is long enough.
  const windowBars = passBars.reduce((most, b) => Math.max(most, b.overBars, 1), 1);
  const movedFrom = recipe === "passWindow" && barCount >= windowBars + 2 ? 1 : 0;
  const slipsOutside = (bar: number) => movedFrom > 0 && (bar === 0 || bar === barCount - 1);
  const bars = Array.from({ length: barCount }, (_, bar) => {
    const mine = onsets.filter((o) => Math.floor(o.beat / 4) === bar);
    const heard = caught ? mine.length : 0;
    return {
      bar,
      due: mine.length,
      heard,
      missed: mine.length - heard,
      extra: 0,
      // A little life in it, so a chart of bars is not a ruler; a Take below
      // the bar holds for its first bars and then slips, as one usually does.
      evenness: !caught
        ? null
        : recipe === "below"
          ? bar < 4
            ? 0.86 + (bar % 2) * 0.02
            : 0.68 + (bar % 3) * 0.04
          : (recipe === "passSlip" && bar % 4 === 0 && bar > 0) || slipsOutside(bar)
            ? 0.7
            : Math.min(1, even + ((bar % 3) - 1) * 0.02),
      evennessSigmaMs: caught ? 6 : null,
    };
  });
  const heard = caught ? onsets.length : Math.min(9, onsets.length);
  return {
    verdict: caught ? "graded" : "didntCatchEnough",
    ...(caught ? {} : { noCatchReason: "tooFewHeard" as const }),
    score: caught ? Math.round(even * 100) : null,
    evenness: caught ? even : null,
    evennessSigmaMs: caught ? 6 : null,
    due: onsets.length,
    heard,
    missed: onsets.length - heard,
    extra: 0,
    notReached: 0,
    heardRatio: onsets.length > 0 ? heard / onsets.length : 0,
    confidence: 0.6,
    calibration: { offsetMs: 0, source: "none" },
    bars,
    bpm: 80,
    ...(passBars.length > 0 ? { pass: mockPass(recipe, even, barCount, passBars, movedFrom) } : {}),
    // The pitch pass that made it: what `heard_take` is asked about (c5b2).
    ...(caught ? { notesSerial: ++mockNotesSerial } : {}),
  };
}
let mockNotesSerial = 100;

/** What `score/pass.rs` would say of a recipe's Take, for the bars it was loaded with. */
function mockPass(
  recipe: TakeRecipe,
  even: number,
  finishedBars: number,
  passBars: readonly ScorerPassBar[],
  /** Where the window (and, on a pass, the held stretch) starts, from 0. */
  movedFrom = 0,
): ScorerPassResult {
  const windowBars = passBars.reduce((most, b) => Math.max(most, b.overBars, 1), 1);
  const timing = new Set(["timingEvenness", "notesHeard", "extraNotes", "evennessHold"]);
  const assessed = passBars.filter((b) => timing.has(b.metric));
  const notAssessed = [...new Set(passBars.filter((b) => !timing.has(b.metric)).map((b) => b.metric))];
  const base = { windowBars, finishedBars, heldBars: 0, countsForCleanTempo: false, notAssessed };
  if (recipe === "noCatch") return { ...base, verdict: "didntCatchEnough", checks: [] };
  const measuredOf = (metric: string) =>
    metric === "notesHeard" ? 1 : metric === "extraNotes" ? 0 : even;
  const checks = assessed.map((b) => {
    const measured = measuredOf(b.metric);
    const held = (b.min === undefined || measured >= b.min) && (b.max === undefined || measured <= b.max);
    return { ...b, measured, held };
  });
  const passed = checks.every((c) => c.held);
  return {
    ...base,
    verdict: passed ? "passed" : "failed",
    checks,
    windowFromBar: movedFrom,
    // `passWindow`: held from bar 2 up to the bar before the last, which slipped.
    ...(passed && movedFrom > 0
      ? {
          heldBars: finishedBars - movedFrom - 1,
          heldFromBar: movedFrom,
          countsForCleanTempo: finishedBars - movedFrom - 1 >= 8,
        }
      : passed
        ? { heldBars: finishedBars, heldFromBar: 0, countsForCleanTempo: finishedBars >= 8 }
        : {}),
  };
}

/** What the practice store holds for a scene on the learning side. */
type PathStoreSeed = {
  states: PathStateRow[];
  takes: PathTakeRow[];
  ceilings: ExerciseCeilingRow[];
};

const DAY_MS = 86_400_000;

function seededTake(
  exerciseId: string,
  bpm: number,
  value: number,
  passed: boolean,
  daysAgo: number,
): PathTakeRow {
  return {
    id: `seed-${exerciseId}-${bpm}-${daysAgo}`,
    pathId: "alternate-picking",
    stepId: exerciseId.split(".")[0],
    exerciseId,
    startedAt: Date.now() - daysAgo * DAY_MS,
    bpm,
    bars: 8,
    caught: true,
    passed,
    facts: {
      verdict: passed ? "passed" : "belowBar",
      headlineMetric: "timingEvenness",
      headlineValue: value,
      headlineMin: 0.85,
      measures: { evenness: value, expected: 64, heard: 62, extras: 0, barsPlayed: 8 },
    },
  };
}

function sessionSeed(seed: NonNullable<Shot["session"]>["seed"]): PathStoreSeed {
  if (seed === "first") return { states: [], takes: [], ceilings: [] };
  if (seed === "week" || seed === "plateau" || seed === "milestone" || seed === "levelDone") return companionSeed(seed);
  if (seed === "notebook") return notebookSeed();
  // The same Takes, every one played without grading (owner, 2026-11-18).
  if (seed === "ungraded") {
    const base = sessionSeed("returning");
    return {
      states: base.states,
      takes: base.takes.map((t) => ({
        ...t,
        caught: false,
        passed: false,
        facts: { verdict: "ungraded", ungraded: "gradingOff", measures: { barsPlayed: t.bars } },
      })),
      ceilings: [],
    };
  }
  if (seed === "none") return sessionSeed("returning");
  // Today's line (c1b2a): the returning history, its last Take with per-bar
  // figures in which the tune's first bar slipped, so the line has a place.
  if (seed === "slipped") {
    const base = sessionSeed("returning");
    const [last, ...rest] = base.takes;
    const facts = last.facts as { measures: Record<string, unknown> };
    const perBar = Array.from({ length: 8 }, (_u, i) => ({ due: 8, heard: 8, evenness: i % 4 === 0 ? 0.5 : 0.95 }));
    return { ...base, takes: [{ ...last, facts: { ...facts, measures: { ...facts.measures, perBar } } }, ...rest] };
  }
  if (seed === "three") return threePaths();
  // e2e finding 25: the returning history, but "four fingers" passed at 60 and
  // at 70 without a clean tempo, its longest stretch held 7 bars of the 8 a
  // clean tempo needs (`score/pass.rs` `heldBars`), and no ceiling stored.
  if (seed === "noClean") {
    const base = sessionSeed("returning");
    const four = "even-eighths.four-fingers";
    const held = (t: PathTakeRow, heldBars: number): PathTakeRow => {
      const facts = t.facts as { measures: Record<string, unknown> };
      const pass = { verdict: t.passed ? "passed" : "failed", windowBars: 4, finishedBars: 10, heldBars, countsForCleanTempo: false, checks: [], notAssessed: [] };
      return { ...t, bars: 10, facts: { ...facts, newClean: false, measures: { ...facts.measures, pass } } };
    };
    return {
      states: base.states,
      takes: base.takes.map((t) =>
        t.exerciseId !== four ? t : held(t, !t.passed ? 0 : t.bpm === 70 ? 6 : 7),
      ),
      ceilings: base.ceilings.filter((c) => !c.exerciseKey.endsWith(four)),
    };
  }
  const away = seed === "back" ? 12 : 1;
  const open = "even-eighths.open-string";
  const four = "even-eighths.four-fingers";
  const takes = [
    seededTake(four, 80, 0.78, false, away),
    seededTake(four, 70, 0.86, true, away + 1),
    seededTake(four, 60, 0.87, true, away + 2),
    seededTake(open, 100, 0.88, true, away + 3),
    seededTake(open, 80, 0.86, true, away + 5),
    seededTake(open, 70, 0.82, false, away + 7),
    seededTake(open, 60, 0.8, false, away + 9),
  ];
  return {
    states: [
      {
        pathId: "alternate-picking",
        currentStepId: "even-eighths",
        startedAt: Date.now() - 30 * DAY_MS,
        updatedAt: Date.now() - away * DAY_MS,
      },
    ],
    takes,
    ceilings: [
      {
        exerciseKey: `alternate-picking/${open}`,
        cleanBpm: 100,
        lastPracticed: Date.now() - (away + 3) * DAY_MS,
      },
      {
        exerciseKey: `alternate-picking/${four}`,
        cleanBpm: 70,
        lastPracticed: Date.now() - (away + 1) * DAY_MS,
      },
    ],
  };
}

/**
 * The Notebook's scenes (leg c4a2): two Exercises, each twice at 100 and twice
 * at 90, less even at 100 on both (the tempo line), the five newest with their
 * last bar late (the bar-position line). The oldest is nine days old.
 */
function notebookSeed(): PathStoreSeed {
  const base = sessionSeed("returning");
  const open = "even-eighths.open-string";
  const four = "even-eighths.four-fingers";
  const late = [0, 2, -3, 25];
  const takes = [
    seededTake(four, 100, 0.74, false, 1),
    seededTake(open, 100, 0.76, false, 1.1),
    seededTake(four, 100, 0.72, false, 2),
    seededTake(open, 100, 0.74, false, 2.1),
    seededTake(four, 90, 0.86, true, 3),
    seededTake(four, 90, 0.84, false, 4),
    seededTake(open, 90, 0.85, true, 5),
    seededTake(open, 90, 0.87, true, 9),
  ].map((t, i) => (i < 5 ? { ...t, facts: { ...(t.facts as object), lean: late } } : t));
  return { ...base, takes };
}

/**
 * Three subscribed Paths, each played in the last days and tagged the way a
 * Session tags its Takes: Alternate Picking led yesterday, Sweep was kept warm
 * yesterday, Blues was last played three days ago. Blues is not runnable yet,
 * so the scene makes it so.
 */
function threePaths(): PathStoreSeed {
  if (!RUNNABLE_PATH_IDS.includes("blues-pentatonics")) {
    (RUNNABLE_PATH_IDS as string[]).push("blues-pentatonics");
  }
  const base = sessionSeed("returning");
  const day = (n: number) => Date.now() - n * DAY_MS;
  const tagged = base.takes.map((t, i) => ({
    ...t,
    facts: { ...(t.facts as object), session: t.startedAt, role: i === 0 ? "focus" : "next" },
  }));
  const sweep: PathTakeRow = {
    ...seededTake("triads.triad-rolls", 60, 0.82, false, 1),
    pathId: "sweep-picking",
    stepId: "triads",
    id: "seed-sweep-1",
    facts: { verdict: "belowBar", headlineMetric: "timingEvenness", headlineValue: 0.82, headlineMin: 0.85, session: day(1), role: "next" },
  };
  const blues: PathTakeRow = {
    ...seededTake("box-one.box-eighths", 70, 0.86, true, 3),
    pathId: "blues-pentatonics",
    stepId: "box-one",
    id: "seed-blues-3",
    facts: { verdict: "passed", headlineMetric: "timingEvenness", headlineValue: 0.86, headlineMin: 0.85, session: day(3), role: "focus" },
  };
  return {
    states: [
      ...base.states,
      { pathId: "sweep-picking", startedAt: day(20), updatedAt: day(1) },
      { pathId: "blues-pentatonics", startedAt: day(19), updatedAt: day(3) },
    ],
    takes: [...tagged, sweep, blues].sort((a, b) => b.startedAt - a.startedAt),
    ceilings: [
      ...base.ceilings,
      { exerciseKey: "blues-pentatonics/box-one.box-eighths", cleanBpm: 70, lastPracticed: day(3) },
    ],
  };
}

/**
 * The companion's scenes on Progress and Paths (leg c4b4; c4b2's brief item 8).
 * Each seed is built so that exactly one proactive card is on offer, whatever
 * the weekday the suite runs on:
 *
 * - `week`: three Sessions in the last whole calendar week (the player's week
 *   start, as the look-back reads it), clean tempos moving on two Exercises, no
 *   Exercise passed (so no milestone) and nothing stuck: the look-back.
 * - `plateau`: Four Fingers played in three Sessions today without a new clean
 *   tempo (each tagged as its own Session), so the planner rests it and the
 *   coach asks; nothing else in the last fourteen days, so no look-back.
 * - `milestone`: yesterday's Session passed Open String at 100, the first
 *   Exercise ever passed (the earlier Takes are below the pass mark).
 * - `levelDone`: every Step of Alternate Picking's Beginner Level passed, the
 *   last of them (One-String Tunes) yesterday: the Level's milestone on
 *   Progress and the Path suggestion on Paths.
 */
const AP = "alternate-picking";
const COMPANION_SEEDS = new Set<string>(["week", "plateau", "milestone", "levelDone"]);

function passedTake(exerciseId: string, bpm: number, at: number, session?: number): PathTakeRow {
  const t = seededTake(exerciseId, bpm, 0.9, true, 0);
  return { ...t, id: `seed-${exerciseId}-${bpm}-${at}`, stepId: exerciseId.split(".")[0], startedAt: at, facts: { ...(t.facts as object), ...(session ? { session } : {}) } };
}

function belowTake(exerciseId: string, bpm: number, at: number, session?: number): PathTakeRow {
  const t = seededTake(exerciseId, bpm, 0.78, false, 0);
  return { ...t, id: `seed-${exerciseId}-${bpm}-${at}`, stepId: exerciseId.split(".")[0], startedAt: at, facts: { ...(t.facts as object), ...(session ? { session } : {}) } };
}

/** Ceilings from the Takes: the fastest passed tempo per Exercise. */
function ceilingsOf(takes: readonly PathTakeRow[]): ExerciseCeilingRow[] {
  const best = new Map<string, ExerciseCeilingRow>();
  for (const t of takes) {
    if (!t.passed) continue;
    const key = `${t.pathId}/${t.exerciseId}`;
    const row = best.get(key);
    if (!row || t.bpm > row.cleanBpm) best.set(key, { exerciseKey: key, cleanBpm: t.bpm, lastPracticed: t.startedAt });
  }
  return [...best.values()];
}

/** The long view (`list_clean_tempo_spans`) from the Takes: first and best clean tempo per Exercise (best: the earliest on a tie). */
export function spansOf(takes: readonly PathTakeRow[]): CleanTempoSpanRow[] {
  const by = new Map<string, CleanTempoSpanRow>();
  for (const t of [...takes].sort((a, b) => a.startedAt - b.startedAt)) {
    if (!t.caught || !t.passed) continue;
    const key = `${t.pathId}/${t.exerciseId}`;
    const span = by.get(key);
    if (!span) by.set(key, { pathId: t.pathId, exerciseId: t.exerciseId, firstBpm: t.bpm, firstAt: t.startedAt, bestBpm: t.bpm, bestAt: t.startedAt });
    else if (t.bpm > span.bestBpm) by.set(key, { ...span, bestBpm: t.bpm, bestAt: t.startedAt });
  }
  return [...by.values()];
}

function companionSeed(kind: "week" | "plateau" | "milestone" | "levelDone"): PathStoreSeed {
  const now = Date.now();
  const hour = 3_600_000;
  const open = "even-eighths.open-string";
  const four = "even-eighths.four-fingers";
  let takes: PathTakeRow[];
  let currentStepId = "even-eighths";
  if (kind === "week") {
    const { start } = weekTotals([], [], now, playerWeekStart("en")).lastWeek;
    const on = (day: number) => start + day * DAY_MS + 18 * hour;
    takes = [
      passedTake(open, 70, start - 12 * DAY_MS),
      passedTake(four, 60, start - 11 * DAY_MS),
      passedTake(open, 80, start - 10 * DAY_MS),
      passedTake(open, 85, on(1), on(1)),
      belowTake(four, 70, on(1) + 600_000, on(1)),
      passedTake(open, 90, on(3), on(3)),
      passedTake(four, 70, on(3) + 600_000, on(3)),
      passedTake(open, 95, on(5), on(5)),
      passedTake(four, 75, on(5) + 600_000, on(5)),
    ];
  } else if (kind === "plateau") {
    const at = (h: number) => now - h * hour;
    takes = [
      passedTake(open, 100, now - 30 * DAY_MS),
      passedTake(four, 90, now - 20 * DAY_MS),
      belowTake(four, 95, at(5), at(5)),
      belowTake(four, 90, at(3), at(3)),
      belowTake(four, 95, at(1), at(1)),
    ];
  } else if (kind === "milestone") {
    takes = [
      passedTake(four, 80, now - 20 * DAY_MS),
      passedTake(open, 90, now - 15 * DAY_MS),
      passedTake(four, 90, now - 15 * DAY_MS + 600_000),
      belowTake(open, 100, now - DAY_MS - 900_000, now - DAY_MS - 900_000),
      passedTake(open, 100, now - DAY_MS, now - DAY_MS - 900_000),
    ];
  } else {
    // Alternate Picking's Beginner Level, every Exercise with a pass mark
    // passed at it; One-String Tunes yesterday, the rest weeks before.
    const beginner: [string, number][] = [
      ["even-eighths.open-string", 100], ["even-eighths.four-fingers", 100], ["even-eighths.a-minor-one-string", 100], ["even-eighths.pedal-riff", 110],
      ["other-strings.d-string-tune", 100], ["other-strings.a-string-tune", 100], ["other-strings.b-string-tune", 100], ["other-strings.string-per-bar", 100],
      ["even-sixteenths.gear-change", 85], ["even-sixteenths.four-fingers-16", 85], ["even-sixteenths.repeated-notes", 85], ["even-sixteenths.b-string-melody", 85],
      ["mixed-rhythms.long-short-short", 80], ["mixed-rhythms.short-short-long", 80], ["mixed-rhythms.both-cells", 80], ["mixed-rhythms.mixed-melody", 80],
      ["accents.on-the-beat", 80], ["accents.walking-accent", 75], ["accents.three-over-four", 80], ["accents.melody-on-accents", 75],
      ["one-string-tunes.e-minor-tune", 80], ["one-string-tunes.accent-tune", 75], ["one-string-tunes.tune-with-band", 80],
    ];
    takes = beginner.map(([id, bpm], i) =>
      // Yesterday's three are one Session (tagged, as a Session tags its Takes).
      id.startsWith("one-string-tunes.") ? passedTake(id, bpm, now - DAY_MS + i * 60_000, now - DAY_MS) : passedTake(id, bpm, now - (60 - i * 2) * DAY_MS),
    );
    currentStepId = "crossing";
  }
  takes = takes.map((t) => ({ ...t, pathId: AP })).sort((a, b) => b.startedAt - a.startedAt);
  const oldest = takes[takes.length - 1].startedAt;
  return {
    states: [{ pathId: AP, currentStepId, startedAt: oldest - DAY_MS, updatedAt: takes[0].startedAt }],
    takes,
    ceilings: ceilingsOf(takes),
  };
}

/**
 * The store, settled.
 *
 * Everything a first-time user sees is a screen that must never reach a
 * marketing image, and each one has its own flag:
 *
 *   instrument / onboarding.*   the setup wizard, over the whole window
 *   tour.seenVersion            "New here? Take the 30-second tour"
 *   whatsNew.seenVersion        the release-notes modal, over everything
 *   hints.*                     a coach tip, popping in mid-capture
 *
 * All four postdate the last time these screenshots were taken, and all four
 * would have landed on the homepage.
 */
function baseStore(
  theme: string,
  tab: string,
  zenStyle?: string,
  starter?: boolean,
): Map<string, unknown> {
  const hints = [
    "drill-first-open", "preset-suggest", "coach-ask",
    "zen-first", "widget-discover", "midi-plugged",
  ];
  const store = new Map<string, unknown>([
    ["presets", [...PRESETS, ...DRILLS]],
    ["setlists", SETLISTS],
    ["activeTab", tab],
    ["theme", theme],
    ["keybindings", {}],
    ["sessions", []],
    ["instrument", "electric-guitar"],
    ["onboarding.version", 1],
    ["onboarding.completedAt", "2026-01-01T00:00:00.000Z"],
    ["tour.seenVersion", 99],
    // The modal opens whenever this differs from the running app's version,
    // so it has to BE the running app's version. It used to be any old string
    // and got away with it only because the mock answered no version at all;
    // the moment `plugin:app|version` started answering (M11, so About's
    // Version row is not blank), "screenshots" put a release-notes card over
    // the middle of every picture.
    ["whatsNew.seenVersion", APP_VERSION],
    ["appSessionCount", 12],
    ["widgetOpened", true],
    ["lastWindow", "main"],
  ]);
  for (const h of hints) store.set(`hints.${h}`, true);
  if (zenStyle) store.set("zenStyle", zenStyle);
  // `songs.json` is empty and already moved: the library lives in the store
  // now, and `SCORES` below is what answers for it. Saying the move has run
  // keeps the harness off a migration path the shots are not about.
  store.set("movedToPracticeStore", true);
  // W19 — the starter shelf is already seeded, so the seven pieces Yames
  // ships with do not appear in the library. Every Songs scene but
  // `songs-starter` wants that: seven extra rows would change which song row
  // 0 is and quietly re-point every songs shot at a different piece. The one
  // scene that IS about the shelf leaves this key unset, and the seeding runs
  // for real — through the real importer, like everything else here.
  if (!starter) store.set("songsStarterShelf", { seeded: true, ids: [] });
  return store;
}

/** Install the mock. Call once, before React mounts. */
/**
 * A camera for the camera scenes when the browser has none (QA 2026-11-17 #26).
 *
 * `take-screenshots.mjs` launches Chromium with `--use-fake-device-for-media-stream`
 * and `--use-fake-ui-for-media-stream`, which give `getUserMedia` a test
 * pattern. A plain headless Playwright has neither, and its `getUserMedia`
 * either refuses or waits on a prompt nobody answers, so the camera scenes
 * timed out. The real call goes first, so a run with the flags photographs
 * exactly what it did before; only when it fails, or has not answered in
 * 1.5 s, does the page get a canvas of its own, captured as a stream, which is
 * as real a `MediaStream` to `MediaRecorder` as a webcam's.
 */
export function installFallbackCamera(): void {
  const media = navigator.mediaDevices as MediaDevices | undefined;
  if (!media?.getUserMedia || (media as { __shotFallback?: true }).__shotFallback) return;
  const real = media.getUserMedia.bind(media);
  const canvasStream = (): MediaStream => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    // A software canvas, not a GPU one (QA 2 #26): from a GPU canvas the
    // captured frames change form after the first few, Chromium's H.264
    // encoder restarts with a new codec description, and `MediaRecorder` logs
    // "When using avc1 ... the codec description is not supposed to change"
    // once per camera scene. A webcam, and Chromium's fake device, never do.
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    let frame = 0;
    const draw = () => {
      frame += 1;
      const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      g.addColorStop(0, "#2a1a10");
      g.addColorStop(1, "#6b3a1c");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(255, 196, 140, 0.55)";
      const x = canvas.width / 2 + Math.sin(frame / 20) * 260;
      ctx.beginPath();
      ctx.arc(x, canvas.height / 2, 120, 0, Math.PI * 2);
      ctx.fill();
    };
    draw();
    const timer = window.setInterval(draw, 1000 / 30);
    const stream = canvas.captureStream(30);
    for (const track of stream.getVideoTracks()) {
      track.addEventListener("ended", () => window.clearInterval(timer));
      const stop = track.stop.bind(track);
      track.stop = () => {
        window.clearInterval(timer);
        stop();
      };
    }
    return stream;
  };
  media.getUserMedia = async (constraints?: MediaStreamConstraints) => {
    if (!constraints?.video || constraints.audio) return real(constraints);
    const asked = real(constraints);
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500));
    const got = await Promise.race([asked.catch(() => null), timeout]);
    if (got) return got;
    // A late answer from the real device is closed, not leaked.
    void asked.then((late) => late.getTracks().forEach((t) => t.stop())).catch(() => {});
    return canvasStream();
  };
  (media as { __shotFallback?: true }).__shotFallback = true;
}

/** What the harness's speech engine was asked to do (`tts_speak`, `tts_stop`). */
/** `dim`: whether a speak asked Rust to dim the click (the Session's voice never does). */
type SpeechEntry = { op: "speak" | "stop" | "play" | "halt"; text: string; at: number; dim?: boolean };
/** The lines still "playing", ended by a stop. */
const speechEnds: Array<() => void> = [];
function speechLog(): SpeechEntry[] {
  const w = window as unknown as { __yamesSpeech?: SpeechEntry[] };
  return (w.__yamesSpeech ??= []);
}

/** `?hearBack=1`: the Session's last Take's audio is held, so the result note offers "Hear bar N" (c5b2). */
const INPUTS = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("inputs") : null;
const HEAR_BACK = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("hearBack") === "1";
/** The hear-back's calls and the engine sends around them, in order, for the layout suite. */
function hearBackLog(entry: string): void {
  if (!HEAR_BACK) return;
  const w = window as unknown as { __yamesHearBack?: string[] };
  (w.__yamesHearBack ??= []).push(entry);
}
let hearGeneration = 0;
/** The generation of the player's bar "playing" now; 0 when none. */
let hearPlaying = 0;

export function installShotMock(shot: Shot, theme: string): void {
  const w = window as unknown as Record<string, unknown>;
  if (w.__TAURI_INTERNALS__) return;
  installFallbackCamera();

  /** W21 — the bytes `MediaRecorder` handed over during the camera scene. */
  const cameraChunks: ArrayBuffer[] = [];
  const cameraMime = "video/webm";
  /**
   * W25 — the picture the fake camera made, once it has been filed.
   *
   * Held so the compare scene can put the SAME one on its older take: the
   * harness can film once, and what then-and-now is a picture of is the
   * layout and the bar-locking rather than two different faces.
   */
  let cameraVideoUrl: string | null = null;
  /** ...and the chunks the canvas compositor handed over for a clip. */
  const clipChunks: ArrayBuffer[] = [];
  /**
   * The id the take was STARTED with.
   *
   * Echoed back by `stop_take`, because that is what the real engine does and
   * because `useSongTakes` drops a take whose `jamId` is not the song on the
   * stage — a run at one piece filed under another. A fixed id here meant the
   * shelf, and therefore the review's picture, silently went nowhere.
   */
  let cameraTakeFor = SHOT_TAKE_JAM;

  const STATE = baseState(theme) as Record<string, unknown>;
  if (shot.ramp) Object.assign(STATE.speedRamp as object, shot.ramp);
  // `?ramp={"cyclic":true,...}` on top of the scene's own (w3-polish2 pictures).
  const rampParam = new URLSearchParams(window.location.search).get("ramp");
  if (rampParam) Object.assign(STATE.speedRamp as object, JSON.parse(rampParam));
  const store = baseStore(theme, shot.tab ?? "beat", shot.zenStyle, shot.starterShelf);
  // Every other scene opens on its own tool, the way a player who chose "open on
  // my last tool" does. Only a scene about the learning side uses the front door.
  if (!shot.session && !shot.firstRun) store.set("openOn", "lastTool");
  // `?voice=1`: the coach's Voice on (Settings > Coach), for the speech scenes.
  if (new URLSearchParams(window.location.search).get("voice") === "1") store.set("coachVoiceMode", "voice");
  // `?tourOffer=1`: the one-time "Show me around" offer of an existing player
  // who has not seen this tour (tour.spec.ts, finding 18).
  if (new URLSearchParams(window.location.search).get("tourOffer") === "1") store.set("tour.seenVersion", 0);
  // `?coachKeys=1`: the coach's three keys bound, as a player would bind them (J, U, Y are free everywhere).
  if (new URLSearchParams(window.location.search).get("coachKeys") === "1") {
    store.set("keyBindings", { "ask-explain-last": "J", "ask-what-next": "U", "accept-suggestion": "Y" });
  }
  // The first run: nobody has used this app. No instrument, no onboarding
  // stamp, no presets (a saved preset alone counts as an existing player).
  if (shot.firstRun) {
    store.delete("instrument");
    store.delete("onboarding.version");
    store.delete("onboarding.completedAt");
    store.delete("presets");
    // The first-load theme (Ember) is a fresh install's alone. Every other
    // first-run scene is pictured in the theme it asks for, so its store says
    // the first load has been and gone.
    if (shot.firstRun.fresh) store.delete("theme");
    else store.set("onboarding.firstRunTheme", true);
  }
  if (shot.instrument) store.set("instrument", shot.instrument);
  // `?instrument=<id>` (rem2c): any scene with another stored instrument (the reminder's line names it).
  const urlInstrument = new URLSearchParams(window.location.search).get("instrument");
  if (urlInstrument) store.set("instrument", urlInstrument);
  // `?instrumentPicked=0` (inst1): the stored instrument is the wizard's fallback, not a press.
  if (new URLSearchParams(window.location.search).get("instrumentPicked") === "0") {
    store.set("instrumentPicked", false);
  }
  // The Tools page names the setlist and the jam last opened (acceptance
  // P2-13): a returning player has opened one of each.
  if (shot.session?.seed === "returning") {
    store.set("lastSetlistId", "c1");
    store.set("lastJamId", "jam-slow-blues-a");
  }
  if (shot.session?.minutes) store.set("session.minutes", shot.session.minutes);
  if (shot.session?.practiceView) store.set("practiceView", shot.session.practiceView);
  else if (shot.session?.deskView && !IS_MOBILE) store.set("practiceView", shot.session.deskView);
  // `?view=neck|runway|tab` (w3-attempt): any Take scene in another view, so one
  // state is measured in all three without a scene per view.
  const urlView = new URLSearchParams(window.location.search).get("view");
  if (urlView === "neck" || urlView === "runway" || urlView === "tab") store.set("practiceView", urlView);
  // A tempo the player set on this Exercise last time (w3-attempt, `chosenTempo.ts`):
  // the Session starts there and the caption says so.
  if (shot.session?.remembered && shot.session.path && shot.session.exercise) {
    const at = Date.now();
    const id = `${shot.session.path}/${shot.session.exercise}`;
    const short = `${shot.session.path}/${shot.session.exercise.split(".").pop()}`;
    window.localStorage.setItem(
      "session.chosenTempos",
      JSON.stringify({ [id]: { bpm: shot.session.remembered, at }, [short]: { bpm: shot.session.remembered, at } }),
    );
  }
  // The 3D neck is an opt-in (w3-neck): a scene, or `?neck3d=on` on its URL, says so; absent is the true default, flat.
  const neck3d = new URLSearchParams(window.location.search).get("neck3d") ?? window.__YAMES_NECK3D__ ?? shot.session?.neck3d;
  if (neck3d) store.set("stage.neck3d", neck3d);
  // Settings → Practice → "Grade my playing" (owner, 2026-11-18). A scene
  // that does not say is a graded player, as every scene was before the choice;
  // a first run has not been asked yet.
  if (!shot.firstRun) store.set("session.grading", shot.session?.grading ?? "on");
  // A Windows interface that came back on another port with another name.
  if (shot.session?.input === "missing") store.set("evaluationDevice", "Scarlett 2i2 USB");
  // Settings, Coach, "Hear what I play" (detection M7): off unless the scene says.
  if (shot.jam?.heard) store.set("jamHear", true);
  // Played Alternate Picking, then unsubscribed from it: no Path at all.
  if (shot.session?.seed === "none") store.set("session.unsubscribed", ["alternate-picking"]);
  // The Notebook's goal (leg c4a2), said twelve days ago.
  if (shot.session?.seed === "notebook") store.set("coach.goal", { text: "A clean pentatonic solo at 120", at: Date.now() - 12 * DAY_MS });
  // `?reminder=on` (leg rem2): the practice reminder on, every day, its time the
  // last whole hour (midnight before one), turned on a month ago, so Today says it.
  if (new URLSearchParams(window.location.search).get("reminder") === "on") {
    const hour = Math.max(0, new Date().getHours() - 1);
    store.set("coach.reminder", {
      on: true,
      time: `${String(hour).padStart(2, "0")}:00`,
      days: [0, 1, 2, 3, 4, 5, 6],
      since: Date.now() - 30 * DAY_MS,
    });
  }
  if (shot.session?.unsubscribed) store.set("session.unsubscribed", shot.session.unsubscribed);
  // A focus is kept with the day it was chosen on: the scene's is today's.
  if (shot.session?.focus) store.set("session.todayFocus", storedFocus(shot.session.focus, Date.now()));
  if (shot.session?.offMix) store.set("session.offMix", shot.session.offMix);
  if (shot.session?.myExercises) store.set("myExercises", shot.session.myExercises);
  // t2e: recipe keys added to today, on today's day (no generator in the harness:
  // the keys are written out in the scene; `scenarios.chosen.test.ts` holds them true).
  if (shot.session?.chosenToday) store.set(CHOSEN_TODAY_KEY, { day: dayKey(Date.now()), keys: shot.session.chosenToday });
  // c5a1b: today's finisher, a starter jam, on today's day.
  if (shot.session?.finisherJam !== undefined) {
    const jam = STARTER_JAMS[shot.session.finisherJam];
    if (jam) store.set(FINISHER_KEY, { jamId: jam.id, title: jam.name, day: dayKey(Date.now()) });
  }
  const pathStore = sessionSeed(shot.session?.seed ?? "first");
  (window as unknown as { __SHOT_PATHS__: PathStoreSeed }).__SHOT_PATHS__ = pathStore;

  /** The song library, the way the practice store holds it. */
  const SCORES = new Map<string, SongRecord>();
  // The starter-shelf scene starts with an EMPTY store, so what the pictures
  // and the layout suite see is the seven pieces the app really ships with,
  // seeded by the real code through the real importer — not this fixture
  // beside them.
  if (shot.songLibrary) {
    // W35 — the scenes that are about the LIST rather than the stage.
    for (const record of songLibraryRecords(shot.songLibrary)) SCORES.set(record.id, record);
  } else if ((shot.tab === "songs" && !shot.starterShelf) || shot.session?.songDue) {
    const record = songShotRecord();
    SCORES.set(record.id, record);
  }
  // A newer release, already asked for today — so the About row is drawn from
  // the answer the app would have kept rather than from a live request
  // (M11). The keys are `src/mobile/newerVersion.ts`'s.
  if (shot.newerVersion) {
    store.set("newerVersion.askedAt", Date.now());
    store.set("newerVersion.latest", shot.newerVersion);
  }

  mockWindows(shot.window === "floating" ? "floating" : "main");

  const listeners = new Map<string, number[]>();
  /** The id `listen` handed back, to the callback it registered. */
  const listenerIds = new Map<number, number>();
  let nextListenerId = 1;

  function emit(event: string, payload: unknown) {
    const internals = (window as unknown as {
      __TAURI_INTERNALS__?: { runCallback?: (id: number, p: unknown) => void };
    }).__TAURI_INTERNALS__;
    // Each delivery gets its own copy, as it does through real IPC, where every
    // event is deserialized afresh. Handing out the same STATE object every
    // time let React see "no change" and drop a stop that followed a start.
    for (const handler of listeners.get(event) ?? []) {
      internals?.runCallback?.(handler, { event, id: handler, payload: structuredClone(payload) });
    }
  }

  // The next beat of the mock transport. A timed practice hold keeps the
  // unsounded fraction of its interval as well as the beat number.
  let beatTimer: ReturnType<typeof setTimeout> | undefined;
  let nextBeatAt = 0;
  let beatIntervalMs = 0;
  let heldBeatFraction: number | null = null;
  /** The first run's mocked input level, while the stream is open. */
  let firstRunMeter: ReturnType<typeof setInterval> | undefined;
  let beatCount = 0;
  /** The tools' coach options on the query string (`toolCoachFixtures.ts`). */
  const coachFeed = coachFeedOption();
  const coachReport = coachReportOption();
  const toolFinding = toolFindingOption();
  const toolRuns = toolRunsOption();
  const inputFail = inputFailOption();
  /** The input is on: between `start_evaluation` and `stop_evaluation`. */
  let evaluating = false;

  /**
   * The jam the "engine" is carrying, if any.
   *
   * The mock counts the form the way `engine.rs` does — bars from the first
   * downbeat, chorus from the bar count — so the timeline, the NOW block and
   * the band lanes all move in a screenshot exactly as they do in the app.
   * Without it the jam screen photographs as bar one of chorus one for ever,
   * which is the one state that says nothing about what the mode does.
   */
  let jamConfig: JamEngineConfig | null = null;

  /**
   * Where the form has been sent, the way `set_jam_position` sends it.
   *
   * Applied at the bar line and never mid-bar, which is the whole rule the
   * real command is written around. Without it the harness would photograph a
   * timeline with a loop drawn on it and a lit cell walking straight out of
   * the loop, which is a picture of the feature not working.
   */
  let jamJumpTo: number | null = null;
  let jamLoop: { start: number; end: number } | null = null;
  /** Added to the bar the beat count implies, so a jump is a shift not a reset. */
  let jamBarShift = 0;
  /** The bar reported on the last beat, so a bar line is detectable. */
  let jamLastBar: number | null = null;

  /**
   * The schedule the app actually pushed, and the pass built from it.
   *
   * The review scenes are not a mock-up: the app imports the song, derives
   * the schedule, hands it over, and the "analyzer" here answers with a pass
   * over THAT schedule. So the verdicts line up with the notes on the page,
   * and a change to `schedule.ts` shows up in the pictures the way it would
   * show up in the app.
   */
  let songSchedule: ScoreSchedule | null = null;
  let songPassBars: ScorerPassBar[] = [];

  /**
   * The song the "engine" is carrying, as `load_song` was given it.
   *
   * Kept for one reason, and it is the bug this harness was hiding: the beat
   * event the mock sent carried the jam's fields and none of the song's, so
   * `songTick` arrived `undefined`, `songPosition` fell back to the start of
   * the range, and the tab's cursor sat on tick zero for the whole of every
   * playing scene. A capture of the stage then showed a transport counting
   * bars four over a page with the cursor still on bar one — which read as
   * "the cursor is not drawn" and was really "the harness never moved it".
   *
   * A mock that answers a command has to send what the command's engine
   * sends. `engine.rs` walks the song's own tick table and reports
   * `songBar`, `songTick`, `songPass` and `songCountIn` on every tick; the
   * transport it was handed carries every number needed to do the same, so
   * that is what happens below.
   */
  let songTransport: SongTransport | null = null;
  /** The song on the engine is a listen demo, heard at its tempo (card #28). */
  let songDemo = false;

  /** Which onsets of the pushed schedule have already been reported. */
  let onsetsSaid = 0;
  let onsetPass = 0;

  // Starting or seeking into a range skips its historical notes. The next
  // lap starts from zero again, just as it does on the native transport.
  function resetOnsetsAt(tick: number, rangeStart: number) {
    const beat = (tick - rangeStart) / (songTransport?.ticksPerQuarter ?? 960);
    const onsets = songSchedule?.onsets ?? [];
    const first = onsets.findIndex((onset) => onset.beat >= beat);
    onsetsSaid = first < 0 ? onsets.length : first;
    onsetPass = 0;
  }
  /** Session Takes the mocked scorer has answered, for a per-Take recipe. */
  let takesScored = 0;

  const scripted = () => {
    const recipe = shot.songs?.review;
    if (!recipe || !songSchedule) return null;
    const record = songShotRecord();
    // 96 BPM is the shot song's own tempo; the review's bands are taken
    // against the click's quarter note, so it has to be the same one.
    const quarterMs = 60_000 / 96;
    const pass = scriptPass(songSchedule, recipe, { quarterMs });
    return {
      pass,
      findings: scriptFindings(record.score, songSchedule, recipe, pass, { bpm: 96 }),
      quarterMs,
    };
  };

  /**
   * Where a song is on this tick, the way `engine.rs` reports it.
   *
   * The contract is `BeatEvent`'s four song fields and `src/songs/position.ts`
   * is what reads them, so this walks the transport it was handed rather than
   * inventing an axis: the range's bars in order, in the score's own ticks,
   * wrapping when the range repeats. A count-in is whole bars of the range's
   * first meter and reports `songBar: null` — a count-in is not a bar of the
   * piece, and a cursor that walked through one would be pointing at notes
   * nobody has been asked to play yet.
   */
  function songAt(beat: number) {
    const rest = { songBar: null as number | null, songTick: 0, songPass: 0, songCountIn: false };
    const transport = songTransport;
    if (!transport) return rest;
    const bars = transport.bars.slice(transport.range.startBar, transport.range.endBar + 1);
    const first = bars[0];
    if (!first) return rest;

    // One click per beat of the bar's own meter: a 6/8 counts eighths, and
    // `ticksPerQuarter` is about quarters, so the denominator does the work.
    const tpq = transport.ticksPerQuarter;
    const beatTicks = (tpq * 4) / (first.denominator || 4);
    const countInBeats = (transport.countInBars || 0) * (first.numerator || 4);
    if (beat < countInBeats) return { ...rest, songCountIn: true };

    const span = bars.reduce((sum, bar) => sum + bar.lengthTicks, 0);
    if (span <= 0) return rest;
    const walked = (beat - countInBeats) * beatTicks;
    // Off the end with no repeat is the range's last tick, which is where a
    // song that has finished leaves the cursor.
    const into = transport.loops ? walked % span : Math.min(walked, span - 1);

    let bar = transport.range.startBar;
    let seen = 0;
    for (let i = 0; i < bars.length; i++) {
      bar = transport.range.startBar + i;
      if (into < seen + bars[i].lengthTicks) break;
      seen += bars[i].lengthTicks;
    }
    return {
      songBar: bar,
      songTick: first.startTick + into,
      songPass: transport.loops ? Math.floor(walked / span) : 0,
      songCountIn: false,
    };
  }

  /**
   * Which beat a press of Play begins on (W37 item 1).
   *
   * The engine compiles the playhead into the table and the callback starts
   * there; this harness counts beats, so the same fact is where the count
   * starts. A count-in still runs in front of it, into the playhead's bar.
   */
  function beatAtPlayhead(): number {
    const transport = songTransport;
    if (!transport) return 0;
    const first = transport.bars[transport.range.startBar];
    if (!first) return 0;
    const beatTicks = (transport.ticksPerQuarter * 4) / (first.denominator || 4);
    const countInBeats = (transport.countInBars || 0) * (first.numerator || 4);
    const into = Math.max(0, (transport.startTick ?? first.startTick) - first.startTick);
    if (shot.session && transport.loops && !songDemo && into === 0) return 0;
    // Not rounded. The engine starts at the exact sample of the playhead; a
    // beat counter that rounds DOWN starts up to half a beat early, and the
    // layout suite (rightly) reads that as a stop that rewound — it failed
    // 1 in 4 runs on exactly that. A fractional beat is what `songAt`
    // multiplies anyway.
    return countInBeats + into / beatTicks;
  }

  /**
   * And the verdicts on the notes that have gone by (`SONGS.md` A7).
   *
   * One `score-onset` per expected note as the cursor passes it, which is
   * what the analyzer emits when a schedule is loaded. Without these the
   * stage photographs with nothing lit, so the one check nobody could make
   * was whether a lit note is visible at all.
   *
   * The verdicts are a fixed cycle rather than anything random: a screenshot
   * has to come out the same way twice, and a cycle gives the picture the
   * whole mark language — on time, a little either side, and one that got
   * away — instead of a page of green.
   */
  const ONSET_DEVIATIONS: (number | null)[] = [-3, 8, 2, -22, 5, null, -9, 30];
  function sayOnsets(beatInRange: number, pass: number) {
    const schedule = songSchedule;
    if (!schedule) return;
    if (pass !== onsetPass) {
      onsetsSaid = 0;
      onsetPass = pass;
    }
    while (onsetsSaid < schedule.onsets.length) {
      const onset = schedule.onsets[onsetsSaid];
      // Said once the cursor is past it, as the engine says a note after its
      // window (and holds the first ones until the lag is known). Said on its
      // own beat, the Take's first note went out on the first beat after the
      // count-in and was never lit: an unlit outline no player sees (w3-neck
      // final panel G2).
      if (onset.beat >= beatInRange) return;
      const deviationMs = ONSET_DEVIATIONS[onsetsSaid % ONSET_DEVIATIONS.length];
      emit("score-onset", {
        id: onset.id,
        pass,
        state: deviationMs === null ? "miss" : "hit",
        deviationMs,
      });
      onsetsSaid += 1;
    }
  }

  /**
   * A Session's Take, played fast, ending the way the engine ends one: the
   * transport stops itself on the last bar's line, and says so.
   */
  function takeIsOver(): boolean {
    const transport = songTransport;
    if (!shot.session || !transport || transport.loops) return false;
    const first = transport.bars[transport.range.startBar];
    if (!first) return false;
    const beatTicks = (transport.ticksPerQuarter * 4) / (first.denominator || 4);
    const countIn = (transport.countInBars || 0) * (first.numerator || 4);
    // The range's bars only: the demo of one bar ("Hear bar N", c5b2) is a range
    // of one. A Take's range is the whole song, as before.
    const span = transport.bars
      .slice(transport.range.startBar, transport.range.endBar + 1)
      .reduce((sum, bar) => sum + bar.lengthTicks, 0);
    return beatCount >= countIn + span / beatTicks;
  }

  function scheduleBeat(fraction = 1) {
    // A warm-up and a timed finisher run at practice tempo. Scenes built for
    // a Take's verdict hurry through its song, apart from a Take being watched.
    const watched = (window as unknown as { __SHOT_TAKE_WATCHED__?: boolean }).__SHOT_TAKE_WATCHED__ === true;
    const fast = shot.session && shot.session.stop !== "playing" && shot.session.stop !== "timed" &&
      !watched && !!songTransport && !songTransport.loops && !songDemo;
    const songBpm = songDemo || (shot.session && songTransport?.loops) ? songTransport?.tempoMap[0]?.bpm : undefined;
    // A scene that stops a Take part-way (w3-attempt's practice tries) paces it
    // itself: quick, but slow enough to stop in the bar it means to.
    const pace = (window as unknown as { __SHOT_TAKE_PACE_MS__?: number }).__SHOT_TAKE_PACE_MS__;
    beatIntervalMs = pace && shot.session && !songDemo ? pace : fast ? 15 : 60000 / (songBpm || (STATE.bpm as number));
    const delayMs = fraction * beatIntervalMs;
    nextBeatAt = performance.now() + delayMs;
    beatTimer = setTimeout(beatLoop, delayMs);
  }

  function beatLoop() {
    clearTimeout(beatTimer);
    if (!STATE.isPlaying || heldBeatFraction !== null) return;
    if (takeIsOver()) {
      setPlaying(false);
      emit("jam-ended", null);
      return;
    }
    const groups = STATE.beatGroups as number[];
    const total = groups.reduce((a, b) => a + b, 0) || 4;
    // The counter may carry a fraction of a beat after a pause (see
    // `beatAtPlayhead`); the accent and the bar are whole-beat facts.
    const measureBeat = Math.floor(beatCount) % total;
    // The engine's accent rule, drawn again for the screenshot harness: the
    // beat that opens the bar is strong, every other group start is a middle.
    const opens = new Map<number, 1 | 2>();
    let cursor = 0;
    for (const g of groups) {
      opens.set(cursor, cursor === 0 ? 2 : 1);
      cursor += g;
    }
    // Bar zero of chorus one is what the engine reports with no jam loaded.
    let formBar = 0;
    let chorus = 1;
    let bandState: "full" | "hatsOnly" | "silent" = "full";
    if (jamConfig) {
      const formBars = Math.max(1, jamConfig.formBars);
      const raw = Math.floor(beatCount / total);
      // A bar line is the only place the form is allowed to move.
      if (jamLastBar !== raw) {
        jamLastBar = raw;
        const at = (((raw + jamBarShift) % formBars) + formBars) % formBars;
        if (jamJumpTo !== null) {
          jamBarShift += jamJumpTo - at;
          jamJumpTo = null;
        } else if (jamLoop && at > jamLoop.end) {
          // Off the end of the loop: back to its first bar. A loop does not
          // start a new chorus, so only the bar moves.
          jamBarShift += jamLoop.start - at;
        }
      }
      const bar = raw + jamBarShift;
      formBar = ((bar % formBars) + formBars) % formBars;
      chorus = Math.floor(Math.max(0, raw) / formBars) + 1;
      bandState = bandStateForBar({
        formBar,
        chorus,
        formBars,
        practice: jamConfig.practice,
      });
    }

    const song = songAt(beatCount);
    // How far the transport is, for a scene that stops a Take in a given bar.
    (window as unknown as { __SHOT_BEATS__?: number }).__SHOT_BEATS__ = beatCount;

    emit("beat", {
      beat: Math.floor(beatCount),
      measureBeat,
      subdivision: 0,
      isDownbeat: true,
      accentLevel: opens.get(measureBeat) ?? 0,
      isAccent: opens.has(measureBeat),
      formBar,
      chorus,
      bandState,
      beatsPerMeasure: total,
      ...song,
    });
    // `?coachFeed=lowConf`: what the analyzer would say of each beat heard.
    if (coachFeed === "lowConf" && evaluating) emit("beat-feedback", lowConfidenceFeedback(Math.floor(beatCount)));
    if (!song.songCountIn && songTransport) {
      const tpq = songTransport.ticksPerQuarter;
      const start = songTransport.bars[songTransport.range.startBar]?.startTick ?? 0;
      sayOnsets((song.songTick - start) / tpq, song.songPass);
    }
    beatCount += 1;
    scheduleBeat();
  }

  function setPlaying(next: boolean) {
    heldBeatFraction = null;
    STATE.isPlaying = next;
    // A press of Play begins AT THE PLAYHEAD (W37 item 1), which is where
    // the engine's own first frame is — not at the top of the range with a
    // correction arriving a buffer later.
    beatCount = next ? beatAtPlayhead() : 0;
    const rangeStart = songTransport?.bars[songTransport.range.startBar]?.startTick ?? 0;
    resetOnsetsAt(next ? songTransport?.startTick ?? rangeStart : rangeStart, rangeStart);
    emit("state-changed", STATE);
    if (next) beatLoop();
    else clearTimeout(beatTimer);
  }

  // Handlers take the command's own arguments, because some answers depend on
  // them: `list_takes` is about ONE jam's shelf, and a mock that ignores which
  // one cannot photograph an empty one.
  const MAP: Record<string, (a?: Record<string, unknown>) => unknown> = {
    get_state: () => STATE,
    list_presets: () => (shot.firstRun ? [] : [...PRESETS, ...DRILLS]),
    get_active_tab: () => shot.tab ?? "beat",
    list_path_states: () => pathStore.states,
    list_path_takes: () => pathStore.takes,
    // The practice reminder's Songs read (rem2c): no Songs attempt in any scene.
    list_attempt_times_since: () => [],
    list_exercise_ceilings: () => pathStore.ceilings,
    // The long view (c4b1), read by the look-back on Progress (c4b2): the
    // companion's seeds (c4b4) answer from their Takes; the older seeds as before.
    list_clean_tempo_spans: () => (COMPANION_SEEDS.has(shot.session?.seed ?? "first") ? spansOf(pathStore.takes) : []),
    save_path_state: (a) => {
      const row = a?.state as PathStateRow;
      pathStore.states = [...pathStore.states.filter((s) => s.pathId !== row.pathId), row];
      return null;
    },
    save_path_take: (a) => {
      const row = a?.take as PathTakeRow;
      // INSERT OR REPLACE, as the store does: a fairness answer rewrites its row.
      pathStore.takes = [row, ...pathStore.takes.filter((t) => t.id !== row.id)];
      const clean = a?.cleanBpm as number | null;
      if (clean !== null) {
        const key = `${row.pathId}/${row.exerciseId}`;
        pathStore.ceilings = [
          ...pathStore.ceilings.filter((c) => c.exerciseKey !== key),
          { exerciseKey: key, cleanBpm: clean, lastPracticed: row.startedAt },
        ];
      }
      return null;
    },
    app_ready: () => null,
    get_model_status: () =>
      shot.coachModel
        ? coachModelStatus(shot.coachModel, coachDl.discarded)
        : { voiceReady: false, downloaded: [], active: null },
    // The model selector's scene (ms1): a build that can run a model, and a
    // download that answers a press the way Rust does: progress events, and
    // a pause (Rust's cancel) as "cancelled".
    ...(shot.coachModel
      ? {
          get_coach_capabilities: () => ({
            llmCompiled: true,
            modelResident: false,
            loading: false,
            backend: "vulkan",
            modelName: null,
            loadError: null,
            brainDownloaded: false,
            studioRecommended: true,
            standardRecommended: true,
            brainUpdateRecommended: false,
            tipsUseModel: false,
            rephraseP50Ms: null,
          }),
          start_model_download: (a) => {
            coachDl.running = true;
            const total = a?.tier === "full" ? 5_027_783_488 : 2_497_280_256;
            const checking = shot.coachModel === "checking";
            const fraction = checking ? 0.6 : 0.42;
            setTimeout(
              () =>
                emit("model-download-progress", {
                  component: "brain",
                  downloadedBytes: Math.round(total * fraction),
                  totalBytes: total,
                  fraction,
                  done: false,
                  stage: checking ? "checking" : "transfer",
                }),
              50,
            );
            return null;
          },
          // ms2b: the older copy's own Remove.
          delete_models: (a) => {
            if (a?.olderCopy === true) coachOlderCopyRemoved.value = true;
            return null;
          },
          // Rust's cancel: a pause keeps the bytes; with `discard` it removes
          // them, through the download's thread when one runs, at once when
          // it is paused.
          cancel_model_download: (a) => {
            const discard = a?.discard === true;
            if (discard) coachDl.discarded = true;
            if (coachDl.running) {
              coachDl.running = false;
              setTimeout(
                () => emit("model-download-complete", { success: false, cancelled: true, discarded: discard }),
                50,
              );
            }
            return null;
          },
        }
      : {}),
    get_system_memory_mb: () => 32768,
    tts_list_voices: () => [],
    tts_voice_diagnostics: () => [],
    // The coach's voice (leg c1b2b), heard by `?voice=1`: every line asked for
    // and every stop, in order, on `window.__yamesSpeech` for the layout suite.
    // A line "plays" for three seconds, or until a stop, as the real engine's does.
    tts_speak: (a: Record<string, unknown> | undefined) => {
      speechLog().push({ op: "speak", text: String(a?.text ?? ""), at: performance.now(), dim: a?.dim !== false });
      return new Promise<null>((resolve) => {
        const done = () => resolve(null);
        speechEnds.push(done);
        setTimeout(done, 3_000);
      });
    },
    tts_stop: () => {
      speechLog().push({ op: "stop", text: "", at: performance.now() });
      speechEnds.splice(0).forEach((end) => end());
      return null;
    },
    // A bool, not an object — see `get_evaluation_state` in commands.rs. An
    // object here is truthy, and the app drew a live green "Listening" chip
    // over a microphone that was not on.
    // …except on a scene that shows a verdict: a pass can only have been heard
    // with the input on, and since 2026-09-21 a stop with it off (rightly) says
    // nothing at all, so a review scene with the input off never builds.
    get_evaluation_state: () => Boolean(shot.songs?.review || shot.jam?.heard),
    // The first run's input step needs something to pick: a laptop mic and
    // an interface, or nothing at all for the "no input found" scene.
    // `?inputs=device|long|listing` (w3-polish2 item 2's pictures): the
    // header's input chip with a default device, a long Windows name, or
    // before the first list comes back (it never does).
    list_audio_input_devices: () =>
      INPUTS === "listing"
        ? new Promise(() => {})
        : INPUTS === "device" || INPUTS === "long"
          ? [
              {
                name: INPUTS === "long" ? "Analogue 1 + 2 (Focusrite USB Audio)" : "Line In (Scarlett 2i2 USB)",
                isDefault: true,
                isInterface: true,
                channels: 2,
              },
            ]
          : shot.session?.input === "missing" || shot.session?.input === "listed"
        ? [
            { name: "Microphone (Realtek(R) Audio)", isDefault: true, isInterface: false, channels: 1 },
            { name: "2- Scarlett 2i2 USB", isDefault: false, isInterface: true, channels: 2 },
          ]
        : shot.session?.input === "fail"
          ? []
          : shot.firstRun && shot.firstRun.stop !== "inputNone" && shot.firstRun.stop !== "welcome"
        ? [
            { name: "MacBook Pro Microphone", isDefault: true, isInterface: false, channels: 1 },
            { name: "Scarlett 2i2 USB", isDefault: false, isInterface: true, channels: 2 },
          ]
        : [],
    list_audio_output_devices: () => ["Default"],
    list_midi_devices: () => [],
    get_midi_bindings: () => [],
    get_session_history: () => toolRunsHistory(toolRuns),
    // `?coachReport=1`: a run worth a note, and the coach's sentence on it.
    ...(coachReport
      ? {
          get_session_report: () => reportableRun(),
          get_final_session_report: () => reportableRun(),
          coach_generate: () => COACH_REPORT_SENTENCE,
        }
      : {}),
    query_history: () => [],
    /*
     * The song library, as the practice store answers it.
     *
     * Songs moved out of `songs.json` into `scores`, so the harness has to
     * answer the four commands `src/songs/library.ts` now uses. A `Map`
     * rather than four constants because the library writes as well as
     * reads: the shots never delete anything, but a scene that did would
     * otherwise photograph a list that ignored it.
     */
    list_scores: () =>
      [...SCORES.values()].map((r) => ({
        id: r.id,
        title: r.score.title,
        artist: r.score.artist,
        sourceFile: r.score.source.fileName,
        format: r.score.source.format,
        trackIndex: r.score.source.trackIndex,
        trackName: r.score.source.trackName,
        importedAt: r.addedAt,
        name: r.name,
        // W35 — which part of a file the sidebar's row opens is "the one I
        // had open last", and the store is where that is counted.
        lastOpenedAt: r.openedAt,
      })),
    // c5a2: a passage of the first song came due three days ago (played bars 1..3, 0-based).
    ...(shot.session?.songDue
      ? {
          list_due: () => {
            const first = [...SCORES.keys()][0];
            const local = Date.now() - new Date().getTimezoneOffset() * 60_000;
            const today = Math.floor(local / 86_400_000);
            return first ? [{ scoreId: first, rangeStartBar: 1, rangeEndBar: 3, dueDay: today - 3, reason: "rushing" }] : [];
          },
        }
      : {}),
    get_score: (a) => SCORES.get(String(a?.id))?.score ?? null,
    get_score_source: (a) => SCORES.get(String(a?.id))?.sourceBase64 ?? null,
    save_score: (a) => {
      const score = a?.score as SongRecord["score"];
      SCORES.set(score.id, {
        id: score.id,
        name: (a?.name as string) ?? score.title,
        addedAt: (a?.importedAt as number) ?? Date.now(),
        openedAt: SCORES.get(score.id)?.openedAt ?? (a?.importedAt as number) ?? Date.now(),
        score,
        sourceBase64: (a?.sourceBase64 as string) ?? "",
      });
      return score.id;
    },
    delete_score: (a) => {
      SCORES.delete(String(a?.id));
      return null;
    },
    // W19 — the library is "recently played" now. It writes the time rather
    // than doing nothing, because W35's rows open the part of a file that was
    // open last and that is the column the answer comes from.
    mark_score_opened: (a) => {
      const record = SCORES.get(String(a?.id));
      if (record) SCORES.set(record.id, { ...record, openedAt: Date.now() });
      return null;
    },
    is_coach_loaded: () => false,
    get_calibration_offset: () => null,
    llm_compiled: () => false,
    get_calibration_cache_entry: () => null,
    list_instruments: () => [],
    get_hint_state: () => ({}),
    get_onboarding_state: () => ({ completed: true }),
    toggle_playback: () => {
      setPlaying(!STATE.isPlaying);
      return null;
    },
    start_metronome: () => {
      setPlaying(true);
      return null;
    },
    stop_metronome: () => {
      setPlaying(false);
      return null;
    },
    set_timed_transport_paused: (a) => {
      if (STATE.isPlaying && a?.paused === true && heldBeatFraction === null) {
        heldBeatFraction = Math.min(1, Math.max(0, (nextBeatAt - performance.now()) / beatIntervalMs));
        clearTimeout(beatTimer);
      } else if (a?.paused === false && heldBeatFraction !== null) {
        const remaining = heldBeatFraction;
        heldBeatFraction = null;
        scheduleBeat(remaining);
      }
      return null;
    },
    arm_count_in: () => null,
    /**
     * The jam library. The six that ship, so the Jam tab photographs with
     * something in it — and so a click-through of the mode does not have to
     * start by inventing a jam.
     */
    list_jams: () => [...STARTER_JAMS],
    save_jams: () => null,
    /**
     * The takes (JAM_MODE §4.4), of the jam that was asked about.
     *
     * Answered rather than left to fall through to `null`, because the
     * section's whole point is what a shelf with recordings on it looks
     * like — and because a rejection here is the "cannot record" state,
     * which is a different picture.
     *
     * Filtered by `jamId`, like the real command: the fixtures are all on the
     * first starter jam, so handing the same three back for every jam meant
     * the empty shelf — the one a musician sees on every jam but the one they
     * recorded — could not be photographed at all.
     */
    list_takes: (a) => [
      /*
       * W33 — two of the jam's three takes were filmed, and one was not.
       *
       * The same mix Songs' shelf has, and for the same three reasons: the
       * thumbnail is only a picture when there is a picture, the "with
       * picture" filter only exists once some takes have one and some do not,
       * and "watch a jam back" has to photograph both a take with a picture
       * and a take that is the timeline alone. The sound and the position are
       * the ones the engine stamps, so the panel's bar grid opens where a
       * real take's would rather than always at bar one.
       */
      ...TAKES.filter((take) => take.jamId === a?.jamId).map((take, i) =>
        i === 0
          ? {
              ...take,
              thumbPath: shotThumb(28),
              videoPath: TAKE_WAV,
              videoBytes: 2_400_000,
              videoOffsetMs: 90,
              position: { mode: "jam", bar: 0, tick: 0, pass: 0 },
            }
          : i === 1
            ? {
                ...take,
                thumbPath: shotThumb(196),
                videoPath: TAKE_WAV,
                videoBytes: 1_800_000,
                videoOffsetMs: -40,
                sound: "everything",
                position: { mode: "jam", bar: 7, tick: 0, pass: 1 },
              }
            : { ...take, position: { mode: "jam", bar: 0, tick: 0, pass: 0 } },
      ),
      /*
       * W25 — three goes at the song, for the shelf scene.
       *
       * Only when the scene is about the shelf: every other songs scene
       * should photograph the shelf a player has before they have recorded
       * anything, which is empty. Two of the three are filmed and one is not,
       * which is the mix the "with picture" filter exists for.
       */
      ...(shot.songs?.takes && a?.jamId === songShotRecord().id
        ? songShelfTakes().map((take) => ({
            id: take.id,
            jamId: a.jamId as string,
            createdAt: take.createdAt,
            durationSec: take.durationSec,
            path: take.path,
            ...(take.thumbPath ? { thumbPath: take.thumbPath } : {}),
            ...(take.videoPath ? { videoPath: take.videoPath } : {}),
            ...(take.videoBytes ? { videoBytes: take.videoBytes } : {}),
          }))
        : []),
      /*
       * W25 — the run from a month ago, on the shelf beside tonight's.
       *
       * Only for the compare scene, and only on the song: a second take on
       * every other one would change the takes shelf's picture and the review
       * scenes' behaviour for something none of them are about. Its PICTURE
       * is the one the harness's own fake camera made a moment ago, reused —
       * the harness can film once, and what then-and-now is a picture of is
       * the layout and the bar-locking, not two different faces.
       */
      ...(shot.songs?.compare && a?.jamId === cameraTakeFor && cameraVideoUrl
        ? [
            {
              id: OLD_TAKE_ID,
              jamId: cameraTakeFor,
              createdAt: Date.now() - 31 * 24 * 60 * 60 * 1000,
              durationSec: 22,
              path: OLD_TAKE_PATH,
              position: { mode: "song", bar: 0, tick: 0, pass: 0, startOffsetMs: -40 },
              videoPath: cameraVideoUrl,
              videoBytes: 1_200_000,
              videoOffsetMs: 120,
            },
          ]
        : []),
    ],
    /*
     * W21 — a take with a real picture on it, made by the harness's own fake
     * camera.
     *
     * The real engine writes a WAV and hands back a record; here the take is
     * a second of silence as a data URL, which every webview will play, and
     * `startOffsetMs` is a plausible small negative — the file starts a moment
     * after beat 0, which is what recording on the first beat produces. The
     * PICTURE is not faked at all: Chromium's `--use-fake-device-for-media-
     * stream` gives the page a synthetic camera, `MediaRecorder` encodes it
     * for real, and the chunks that arrive at `take_video_append` below are
     * the bytes it produced. So the layout suite measures the shipping review
     * playing a real video element, which is the only version of this scene
     * worth having.
     */
    start_take: (a) => {
      cameraChunks.length = 0;
      if (typeof a?.jamId === "string") cameraTakeFor = a.jamId;
      return null;
    },
    stop_take: () => ({
      id: SHOT_TAKE_ID,
      jamId: cameraTakeFor,
      createdAt: Date.now(),
      durationSec: 22,
      path: TAKE_WAV,
      position: { mode: "song", bar: 0, tick: 0, pass: 0, startOffsetMs: -40 },
    }),
    take_video_begin: () => {
      cameraChunks.length = 0;
      return null;
    },
    /*
     * The chunk arrives as the invoke's BODY rather than as named arguments —
     * `ipc.ts` sends a `Uint8Array` so a third of a megabyte of video crosses
     * as a third of a megabyte — so what lands here is the bytes themselves.
     * `mockIPC` carries no headers, so the chunk's own number is not
     * available; order of call is order of chunk, which is what the pipe
     * guarantees anyway.
     */
    take_video_append: (a) => {
      const bytes = a as unknown as Uint8Array | ArrayBuffer | undefined;
      if (bytes instanceof Uint8Array) cameraChunks.push(bytes.slice().buffer);
      else if (bytes instanceof ArrayBuffer) cameraChunks.push(bytes);
      return cameraChunks.reduce((n, c) => n + c.byteLength, 0);
    },
    take_video_finish: () => {
      const blob = new Blob(cameraChunks as BlobPart[], { type: cameraMime });
      // A blob URL rather than a path: the harness is an ordinary browser with
      // no asset protocol behind it, and `songs/camera/src.ts` hands anything
      // that is already a URL straight to the element.
      cameraVideoUrl = URL.createObjectURL(blob);
      return { path: cameraVideoUrl, bytes: blob.size, offsetMs: 120 };
    },
    take_video_discard: () => null,
    /*
     * W25 — "Save as a video". The real commands put up a save dialog and
     * stream the composited chunks to a file the player named; here the
     * dialog is answered with a plausible path and the chunks are kept, so
     * the SHIPPING compositor, the shipping `canvas.captureStream()`, the
     * shipping audio graph and the shipping `MediaRecorder` all run for real
     * and what is mocked is only the disk.
     *
     * The finished blob is hung on `window.__SHOT_CLIP__` so a test can pull
     * the bytes out and put a real file in front of `ffprobe`. It is the only
     * way to answer "is that a video?" — no assertion about a Blob's size can.
     */
    // The save dialog, cancelled: nothing is written from a scene.
    export_practice_data: () => null,
    clip_save_begin: () => {
      clipChunks.length = 0;
      delete (window as unknown as { __SHOT_CLIP__?: unknown }).__SHOT_CLIP__;
      return "C:\\Users\\you\\Videos\\Practice piece.mp4";
    },
    clip_save_append: (a) => {
      const bytes = a as unknown as Uint8Array | ArrayBuffer | undefined;
      if (bytes instanceof Uint8Array) clipChunks.push(bytes.slice().buffer);
      else if (bytes instanceof ArrayBuffer) clipChunks.push(bytes);
      return clipChunks.reduce((n, c) => n + c.byteLength, 0);
    },
    clip_save_finish: () => {
      const blob = new Blob(clipChunks as BlobPart[]);
      (window as unknown as { __SHOT_CLIP__?: unknown }).__SHOT_CLIP__ = {
        url: URL.createObjectURL(blob),
        bytes: blob.size,
      };
      return { path: "C:\\Users\\you\\Videos\\Practice piece.mp4", bytes: blob.size };
    },
    clip_save_discard: () => {
      clipChunks.length = 0;
      return null;
    },
    delete_take: () => null,
    play_take: () => null,
    stop_take_playback: () => null,
    // "Hear bar N" (c5b1's commands, c5b2's chip). Held only with `?hearBack=1`,
    // so no other scene grows the chip. Every call, and the sends around it,
    // in order on `window.__yamesHearBack`. The player's bar "plays" 1.2 s and
    // ends with `take-playback-ended`, unless stopped first.
    heard_take: () => (HEAR_BACK ? { held: true, bars: 64 } : { held: false, bars: 0 }),
    hear_take: (a) => {
      hearBackLog(`hear_take(${a?.serial},${a?.fromBar},${a?.toBar})`);
      const generation = ++hearGeneration;
      hearPlaying = generation;
      setTimeout(() => {
        if (hearPlaying !== generation) return;
        hearBackLog(`ended(${generation})`);
        emit("take-playback-ended", { generation });
      }, 1_200);
      return { generation, lengthMs: 1_200 };
    },
    stop_hear_take: (a) => {
      hearBackLog(`stop_hear_take(${a?.generation})`);
      if (hearPlaying === Number(a?.generation)) hearPlaying = 0;
      return true;
    },
    forget_heard_take: () => {
      hearBackLog("forget_heard_take");
      hearPlaying = 0;
      return null;
    },
    // Under the 100 MB the section starts mentioning: the picture is of a
    // shelf, not of a warning about one.
    takes_dir_size: () => 46 * 1024 * 1024,
    // A folder of your own samples (JAM_UX_DECISIONS B3). Named after a real
    // free pack so the row reads like something a person would actually point
    // at, and short one voice — the interesting picture is the sentence that
    // says where the missing one comes from, not a folder with all eight.
    /**
     * Songs on the engine. Answered rather than left to fall through to
     * `null`, because the stage reads what came back: a `SongLoaded` of
     * nothing would photograph as a song that loaded no notes, and the
     * notice about instruments the band cannot play would never appear.
     *
     * The numbers are a plausible eight bars of the fixture above and
     * nothing turns on them — what the shot needs is that the call resolves
     * and that `droppedNotes` is zero, so the quiet line under the facts
     * stays out of the picture.
     */
    load_song: (a) => {
      songTransport = (a?.transport as SongTransport | undefined) ?? null;
      hearBackLog("load_song");
      // A listen demo (card #28) carries the guitar as a guide synth track,
      // which no Take's band does: it plays at its own tempo, never hurried.
      const tracks = (a?.backing as { tracks?: { role: string; guide: boolean }[] } | null)?.tracks ?? [];
      songDemo = tracks.some((t) => t.role === "synth" && t.guide);
      if (heldBeatFraction !== null && a?.preserveTimedPosition !== true) {
        // A replacement starts at its own playhead on release. Only a tempo
        // edit to the held finisher inherits its next beat and its phase.
        beatCount = beatAtPlayhead();
        heldBeatFraction = 0;
      }
      return { bars: 8, passMs: 20_000, playedNotes: 96, droppedNotes: 0 };
    },
    /*
     * A new range starts the piece again from the top of it, so the beat
     * count the cursor is derived from starts again too — the way the
     * engine recompiles and restarts (W9).
     */
    set_song_range: (a) => {
      if (songTransport) {
        songTransport = {
          ...songTransport,
          range: (a?.range as SongTransport["range"]) ?? songTransport.range,
          loops: a?.loops === true,
          tempoPercent: Number(a?.tempoPercent) || songTransport.tempoPercent,
          countInBars: Number(a?.countInBars) || 0,
          startTick:
            a?.startTick === null || a?.startTick === undefined
              ? songTransport.startTick
              : Number(a.startTick),
        };
      }
      beatCount = beatAtPlayhead();
      const start = songTransport?.bars[songTransport.range.startBar]?.startTick ?? 0;
      resetOnsetsAt(songTransport?.startTick ?? start, start);
      return { bars: 8, passMs: 20_000, playedNotes: 96, droppedNotes: 0 };
    },
    /*
     * A click on the tab while the piece is running (W28, and W36 item 1).
     *
     * `commands.rs`'s `seek_song` walks the table the callback is walking and
     * puts the cursor at that bar's first sample, so the next report comes
     * from there; the count this harness derives its reports from is the same
     * idea one level up. Without it the mock answered a seek by doing nothing
     * at all, the song went on playing where it was, and the one thing a test
     * about clicking mid-song wants to measure could not happen.
     */
    seek_song: (a) => {
      const transport = songTransport;
      if (!transport) return null;
      const bars = transport.bars.slice(transport.range.startBar, transport.range.endBar + 1);
      const first = bars[0];
      if (!first) return null;
      const beatTicks = (transport.ticksPerQuarter * 4) / (first.denominator || 4);
      const countInBeats = (transport.countInBars || 0) * (first.numerator || 4);
      // The nearest edge for a bar the range does not hold, which is what the
      // real command's binary search falls back to.
      const last = bars[bars.length - 1];
      const end = last ? last.startTick + last.lengthTicks - 1 : first.startTick;
      // The nearest edge for a tick the range does not hold, which is what
      // the real command's clamp falls back to.
      const asked = Math.min(Math.max(Number(a?.tick) || 0, first.startTick), end);
      beatCount = countInBeats + (asked - first.startTick) / beatTicks;
      resetOnsetsAt(asked, first.startTick);
      return Math.round(performance.now() * 1_000_000);
    },
    clear_song: () => {
      songTransport = null;
      return null;
    },
    set_song_mix: () => null,
    pick_kit_folder: () => "C:\\Users\\you\\Samples\\Studio Kit",
    inspect_kit_folder: () => ({
      voices: ["kick", "snare", "hat", "hat_open", "ride", "rim", "crash"],
      missing: ["snare_soft"],
    }),
  };

  mockIPC(async (cmd, args) => {
    const a = args as Record<string, unknown> | undefined;

    if (cmd.startsWith("plugin:store|")) {
      const op = cmd.split("|")[1];
      // `load`/`get_store` hand back a resource id that every later call is
      // keyed by. Returning null makes the JS wrapper destructure nothing and
      // throw, which looks exactly like "the app cannot read its own store".
      if (op === "load" || op === "get_store") return 1;
      if (op === "get") {
        const v = store.get(String(a?.key));
        return [v ?? null, store.has(String(a?.key))];
      }
      if (op === "has") return store.has(String(a?.key));
      if (op === "entries") return [...store.entries()];
      if (op === "keys") return [...store.keys()];
      if (op === "values") return [...store.values()];
      if (op === "length") return store.size;
      if (op === "set") {
        store.set(String(a?.key), a?.value);
        return null;
      }
      if (op === "delete") return store.delete(String(a?.key));
      if (op === "clear") {
        store.clear();
        return null;
      }
      return null;
    }

    if (cmd === "plugin:event|listen") {
      const event = String(a?.event);
      const handler = Number(a?.handler);
      listeners.set(event, [...(listeners.get(event) ?? []), handler]);
      const eventId = nextListenerId++;
      listenerIds.set(eventId, handler);
      return eventId;
    }
    if (cmd === "plugin:event|unlisten") {
      // `@tauri-apps/api` unlistens by the id `listen` returned (`eventId`),
      // not by the callback. Matching on anything else left every listener a
      // screen ever took registered, and an unmounted effect's handler went on
      // firing into later Takes.
      const handler = listenerIds.get(Number(a?.eventId));
      listenerIds.delete(Number(a?.eventId));
      if (handler !== undefined) {
        for (const [event, ids] of listeners) {
          listeners.set(event, ids.filter((id) => id !== handler));
        }
      }
      return null;
    }
    // The updater as the app calls it since "Get beta updates" (card #156):
    // Rust's own check, with the feed named.
    if (cmd === "update_check") {
      if (shot.settings?.update !== "available") return null;
      return { version: "1.2.2", notes: "- A much smaller download, and the same band", beta: !!a?.beta };
    }
    if (cmd === "update_install") return null;
    // The running version. It used to fall through to the catch-all below,
    // so About's "Version" row photographed empty in every shot and nothing
    // that compares against the running version could be photographed at all.
    if (cmd === "plugin:app|version") return APP_VERSION;
    // The phone build's microphone prompt (M7): the harness has said yes.
    if (cmd === "plugin:yames-mobile|request_microphone") return true;

    // The window's place and size: a dragged title bar asks for them
    // (`useDrag`), and Tauri builds a PhysicalPosition from the answer, which
    // threw on the null below (acceptance 5, P2-12: harness-only, a real
    // window always has a place).
    if (cmd === "plugin:window|outer_position" || cmd === "plugin:window|inner_position") {
      return { x: 0, y: 0 };
    }
    if (cmd === "plugin:window|outer_size" || cmd === "plugin:window|inner_size") {
      return { width: window.innerWidth, height: window.innerHeight };
    }
    if (cmd === "plugin:window|scale_factor") return window.devicePixelRatio || 1;
    // The player's zoom (`settings/uiZoom.ts`). A browser has no webview zoom
    // to set, so the harness records the call and shows something like it
    // with CSS `zoom` — close, not the same (vw, vh and the media queries do
    // not follow it the way they follow the real thing).
    // `?zoomUnsupported=1`: a Mac older than macOS 11 (card #178).
    if (cmd === "ui_zoom_supported") return !new URLSearchParams(location.search).has("zoomUnsupported");
    if (cmd === "plugin:webview|set_webview_zoom") {
      const value = Number(a?.value) || 1;
      const w = window as unknown as { __yamesZoomCalls?: number[] };
      (w.__yamesZoomCalls ??= []).push(value);
      document.documentElement.style.zoom = value === 1 ? "" : String(value);
      return null;
    }
    if (cmd.startsWith("plugin:")) return null;

    // `?inputFail=1`: no input device, so Listen is on and says "Input off".
    if (cmd === "start_evaluation" && inputFail) throw "No default input device found";
    // Whether the input is on, for `?coachFeed` (the answers are below).
    if (cmd === "start_evaluation" && !shot.session?.input) evaluating = true;
    if (cmd === "stop_evaluation") evaluating = false;

    // The input, made to misbehave (owner, beta 6): it never answers, it is
    // refused, or the device asked for is not there under that name.
    if (cmd === "start_evaluation" && shot.session?.input) {
      const input = shot.session.input;
      if (input === "hang") return new Promise(() => {});
      if (input === "fail") throw "No default input device found";
      if (input === "missing" && a?.deviceName === "Scarlett 2i2 USB") throw "Audio device 'Scarlett 2i2 USB' not found";
      // A device that opens with a guitar playing into it: on to the signal below.
      if (!shot.session.signal) return null;
    }

    /*
     * The score the player is about to play, and the verdict on it.
     *
     * Four commands, and between them they are the whole review: the app
     * pushes a schedule, presses play, presses stop, and the forced segment
     * close reports a pass built from that very schedule. Nothing here
     * invents a note — the recipes are `reviewFixtures.ts`, the same ones the
     * unit tests use, so a green suite and a picture cannot disagree.
     */
    // The first run's level meter: a plucked note every 600 ms, decaying,
    // while the input is open. Silent on the scenes about hearing nothing.
    // A Session scene with a guitar playing into the input (the live level,
    // owner 2026-11-18): the same plucked notes, with an onset on each.
    if (cmd === "start_evaluation" && shot.session?.signal) {
      clearInterval(firstRunMeter);
      let t = 0;
      firstRunMeter = setInterval(() => {
        t += 1;
        const rms = 0.03 + 0.14 * Math.exp(-((t % 6) / 2));
        emit("audio-spectrum", { bands: new Array(16).fill(0).map((_, i) => rms * (1.6 - i / 12)), rms });
        if (t % 6 === 0) emit("beat-feedback", {
            beatIndex: t / 6,
            deviationMs: 4,
            intervalErrorMs: 2,
            classification: "good",
            amplitude: 0.2,
            calibrationOffsetMs: 0,
            calibrationConfidence: 1,
            gridCorrelation: 0.9,
          });
      }, 100);
      return null;
    }
    if (cmd === "start_evaluation" && shot.firstRun) {
      clearInterval(firstRunMeter);
      let t = 0;
      firstRunMeter = setInterval(() => {
        t += 1;
        // No device at all hears nothing either: the scene is the trouble panel,
        // and a meter proving itself under it raced the photograph.
        const rms = shot.firstRun!.stop === "inputSilent" || shot.firstRun!.stop === "inputNone" ? 0.0004 : 0.03 + 0.14 * Math.exp(-((t % 6) / 2));
        emit("audio-spectrum", { bands: new Array(16).fill(0).map((_, i) => rms * (1.6 - i / 12)), rms });
      }, 100);
      return null;
    }
    if (cmd === "stop_evaluation" && shot.firstRun) {
      clearInterval(firstRunMeter);
      return null;
    }
    if (cmd === "load_score_schedule") {
      songSchedule = a?.schedule as ScoreSchedule;
      songPassBars = (a?.passBars as ScorerPassBar[] | undefined) ?? [];
      const clock = a?.songClock as { startTick: number; rangeStartTick: number } | undefined;
      resetOnsetsAt(clock?.startTick ?? 0, clock?.rangeStartTick ?? 0);
      return null;
    }
    // Listen first (card #28): the engine ignores the input while a demo plays.
    if (cmd === "set_listen_demo") {
      hearBackLog(a?.on === true ? "gate(on)" : "gate(off)");
      return null;
    }
    if (cmd === "clear_score_schedule" && (window as unknown as { __SHOT_HOLD_GRADE__?: boolean }).__SHOT_HOLD_GRADE__) {
      // A scene of the scoring itself (w3-attempt): with no input the stop is
      // settled by this clear, so it never answers either.
      return new Promise(() => undefined);
    }
    if (cmd === "clear_score_schedule") {
      // The schedule itself is kept: `analyze_attempt` is asked for a pass
      // over it after the transport has already cleared it, and a review
      // scene with nothing to score photographs as a coach with nothing to
      // say. Only the "which notes have been reported" counter resets.
      onsetsSaid = 0;
      return null;
    }
    if (cmd === "close_open_segment" && shot.session && songSchedule) {
      // A scene of the scoring itself (w3-attempt): the scorer never answers.
      if ((window as unknown as { __SHOT_HOLD_GRADE__?: boolean }).__SHOT_HOLD_GRADE__) return null;
      const recipes = shot.session.take ?? "pass";
      const recipe = Array.isArray(recipes)
        ? recipes[Math.min(takesScored, recipes.length - 1)] ?? "pass"
        : recipes;
      takesScored += 1;
      const onsets = songSchedule.onsets;
      emit("practice-segment-ended", {
        startMs: 0,
        endMs: 30_000,
        score: 90,
        componentScores: {
          // What each recipe is about. The scorer is not the subject here: what
          // the app does with its report is.
          intervalConsistency:
            recipe === "pass" || recipe === "passSlip" || recipe === "passWindow" ? 0.87 : recipe === "nearMiss" ? 0.83 : recipe === "below" ? 0.74 : 0.5,
          gridAlignment: 0.8,
          hitCompleteness: 1,
          onsetEfficiency: 1,
        },
        bpm: 80,
        instrument: "electric-guitar",
        endReason: "userStopped",
        onsetCount: onsets.length,
        beatCount: 32,
        totalOnsets: onsets.length,
        spuriousOnsets: 0,
        onsetEfficiency: 1,
        inferredDivisor: 2,
        inferredDivisorConfidence: 0.9,
        playMode: "structured",
        onsetResults: onsets.map((onset, i) => {
          const heard = recipe === "noCatch" ? i < 9 : true;
          return {
            id: onset.id,
            state: heard ? "hit" : "miss",
            deviationMs: heard ? ONSET_DEVIATIONS[i % ONSET_DEVIATIONS.length] ?? 2 : null,
            pass: 0,
          };
        }),
        extraOnsets: [],
        takeGrade: mockTakeGrade(recipe, onsets, songPassBars),
      });
      return null;
    }
    if (cmd === "set_playing" && shot.session) {
      // In the speech log too, so a spec can see what was said around the sound.
      speechLog().push({ op: a?.playing === true ? "play" : "halt", text: "", at: performance.now() });
      hearBackLog(`set_playing(${a?.playing === true})`);
      // A Start cuts a hear-back, as `raise_transport` does.
      if (a?.playing === true) hearPlaying = 0;
      setPlaying(a?.playing === true);
      return null;
    }
    if (cmd === "close_open_segment") {
      const script = scripted();
      if (script) {
        emit("practice-segment-ended", {
          startMs: 0,
          endMs: 30_000,
          score: script.pass.score,
          componentScores: {
            intervalConsistency: 0.8,
            gridAlignment: 0.8,
            hitCompleteness: 0.9,
            onsetEfficiency: 0.9,
          },
          bpm: 96,
          instrument: "electric-guitar",
          endReason: "userStopped",
          onsetCount: script.pass.results.length,
          beatCount: 32,
          totalOnsets: script.pass.results.length,
          spuriousOnsets: script.pass.extras.length,
          onsetEfficiency: 0.9,
          inferredDivisor: 2,
          inferredDivisorConfidence: 0.9,
          playMode: "structured",
          onsetResults: script.pass.results,
          extraOnsets: script.pass.extras,
        });
      } else if (coachReport && toolFinding) {
        // `?toolFinding=K` (leg c5c2): the free-play close of the run that just
        // stopped, carrying what `analyze_free_play` ranked first.
        // Wall-clock ms, as the engine sends them: the note ties a finding to
        // the run by the segment's own end (c5c2b L3).
        const endMs = Date.now();
        emit("practice-segment-ended", {
          startMs: endMs - 30_000,
          endMs,
          score: 82,
          componentScores: { intervalConsistency: 0.84, gridAlignment: 0.81, hitCompleteness: 0.88, onsetEfficiency: 0.92 },
          bpm: 120,
          instrument: "electric-guitar",
          endReason: "user-stopped",
          onsetCount: 28,
          beatCount: 32,
          totalOnsets: 30,
          spuriousOnsets: 2,
          onsetEfficiency: 0.92,
          inferredDivisor: 2,
          inferredDivisorConfidence: 0.9,
          playMode: "structured",
          findings: [freePlayFinding(toolFinding)],
        });
      }
      return null;
    }
    if (cmd === "score_timing_bands") {
      // `timing.rs`'s two formulas, drawn again here and ONLY here. The real
      // numbers come from Rust in the app; a screenshot harness cannot call
      // it, and a review with no bands would photograph as a coarser picture
      // than the one that ships.
      const schedule = a?.schedule as ScoreSchedule | undefined;
      const quarterMs = Number(a?.quarterMs) || 500;
      const beats = (schedule?.onsets ?? []).map((o) => o.beat);
      let gap = 1;
      for (let i = 1; i < beats.length; i++) {
        const d = beats[i] - beats[i - 1];
        if (d > 1e-6 && d < gap) gap = d;
      }
      const windowMs = Math.max(10, Math.min(80, quarterMs * gap * 0.4));
      const perfect = Math.max(8, windowMs * 0.2);
      const good = Math.max(perfect, windowMs * 0.5);
      return { windowMs, perfect, good, ok: Math.max(good, windowMs), smallestGapBeats: gap };
    }
    if (cmd === "analyze_attempt") {
      return scripted()?.findings ?? [];
    }
    if (cmd === "save_attempt") return null;
    /*
     * W25 — the history then-and-now is built on.
     *
     * Empty for every scene but the compare one, because an empty history is
     * what the app has for a song somebody has just imported and it is what
     * every other review scene should photograph. For `songs-compare` it is
     * one earlier run at the same bars, a month ago, slower and rougher —
     * scripted by the same `scriptPass` the review itself uses, so the tape
     * the old side draws is a real pass with real verdicts and not a row of
     * decorative dots.
     */
    if (cmd === "query_attempts") {
      // The shelf's rows say what each take was a go AT, and that comes from
      // the store rather than from the file (W25 item 4).
      if (shot.songs?.takes) {
        const record = songShotRecord();
        return songShelfTakes().map((take) => ({
          id: `att-${take.id}`,
          scoreId: record.id,
          startedAt: take.createdAt,
          rangeStartBar: take.startBar,
          rangeEndBar: take.endBar,
          tempoPercent: take.tempoPercent,
          passes: take.passes,
          score: take.score,
          hits: 0,
          misses: 0,
          extras: 0,
          meanDevMs: 0,
          madMs: 0,
          takePath: take.path,
        }));
      }
      if (!shot.songs?.compare || !songSchedule) return [];
      const record = songShotRecord();
      const then = scriptPass(songSchedule, "rushing", { quarterMs: 60_000 / 67 });
      return [
        {
          id: OLD_ATTEMPT_ID,
          scoreId: record.id,
          startedAt: Date.now() - 31 * 24 * 60 * 60 * 1000,
          rangeStartBar: 0,
          rangeEndBar: Math.max(0, record.score.bars.length - 1),
          // Seventy per cent of the song's own tempo — where a passage is
          // practised before it is played.
          tempoPercent: 70,
          passes: 1,
          score: then.score,
          hits: then.results.filter((r) => r.state === "hit").length,
          misses: then.results.filter((r) => r.state === "miss").length,
          extras: then.extras.length,
          meanDevMs: -34,
          madMs: 22,
          takePath: OLD_TAKE_PATH,
          onsets: then.results.map((r) => ({
            id: r.id,
            state: r.state,
            deviationMs: r.deviationMs,
            pass: r.pass,
          })),
          extraOnsets: then.extras,
        },
      ];
    }

    if (cmd === "set_jam") {
      jamConfig = (a?.config as JamEngineConfig | null) ?? null;
      // The bar count restarts with the jam, the way the engine's form
      // counter does when a new table arrives.
      if (!jamConfig) {
        beatCount = 0;
        jamJumpTo = null;
        jamLoop = null;
        jamBarShift = 0;
        jamLastBar = null;
      }
      return null;
    }

    /*
     * The free-play reading (detection M7): the worker's answer to a jam in A
     * blues, as `harmony::worker::Live` serialises it. A key that settled and
     * the chord two beats agreed on; or, for "unsure", neither.
     */
    if (cmd === "harmony_start") {
      if (!shot.jam?.heard) return null;
      const sure = shot.jam.heard === "heard";
      const chord = { root: 2, quality: "dom7", label: null, fromChart: false };
      setTimeout(
        () =>
          emit("harmony-reading", {
            keyState: sure ? "settled" : "unsure",
            key: sure ? { key: { tonic: 9, mode: "minor" }, scale: "minorPentatonic", confidence: 0.7, relativeToo: false } : null,
            chord: sure ? chord : null,
            shownChord: sure ? chord : null,
            settledAtS: sure ? 13 : null,
            heardS: 24,
          }),
        50,
      );
      return 1;
    }
    /*
     * What the stretch came to (`harmony::worker::Summary`), for the line under
     * Jam's stage after a stop (leg c5a1). A real engine names chords of its own
     * only for a jam heard without its chart; the harness answers as one did:
     * A minor settled, A7 and D7 heard most, Am7 now and then.
     */
    if (cmd === "harmony_stop") {
      if (shot.jam?.heard !== "heard") return null;
      return {
        reading: { keyState: "settled", key: { key: { tonic: 9, mode: "minor" }, scale: "minorPentatonic", confidence: 0.7, relativeToo: false }, chord: null, settledAtS: 13, heardS: 48 },
        chords: [
          { root: 9, quality: "dom7", beats: 40 },
          { root: 2, quality: "dom7", beats: 22 },
          { root: 9, quality: "min7", beats: 9 },
        ],
        chordBeats: 71,
        beats: 96,
      };
    }
    if (cmd === "harmony_mark_bar" || cmd === "harmony_set_tempo") return null;

    if (cmd === "set_jam_position") {
      const command = (a?.command ?? {}) as {
        jumpTo?: number | null;
        loop?: { start: number; end: number } | null;
      };
      jamJumpTo = typeof command.jumpTo === "number" ? command.jumpTo : null;
      jamLoop = command.loop ?? null;
      return null;
    }

    /*
     * A download that has just finished (W19, `SONGS.md` S0.9).
     *
     * The app starts the watch on its way into Songs; this answers that a
     * file arrived, the way the Rust watcher does. Nothing is faked past the
     * IPC boundary — the banner in the picture is `DownloadOffer.tsx`
     * drawing what `useDownloadWatch` made of the event.
     */
    if (cmd === "start_download_watch") {
      if (shot.downloadOffer) {
        setTimeout(
          () =>
            emit("songs-download-offer", {
              path: "C:\\Users\\you\\Downloads\\Blackbird (fingerstyle).gp5",
              fileName: "Blackbird (fingerstyle).gp5",
              sizeBytes: 41_233,
              modifiedMs: Date.now(),
            }),
          0,
        );
      }
      return "C:\\Users\\you\\Downloads";
    }

    if (cmd === "set_beat_groups" && Array.isArray(a?.groups)) {
      STATE.beatGroups = a.groups as number[];
      emit("state-changed", STATE);
      return null;
    }

    // The click's sound, from Settings › Devices or the Session's Sound menu
    // (w3-setup E1, E2): kept and echoed, as the engine does.
    if (cmd === "set_sound_type" && typeof a?.soundType === "string") {
      STATE.soundType = a.soundType;
      emit("state-changed", STATE);
      return null;
    }

    if (cmd === "set_subdivision" && typeof a?.subdivision === "number") {
      STATE.subdivision = a.subdivision;
      emit("state-changed", STATE);
      return null;
    }

    // W2 previews and picks a theme through the engine's state, like the app.
    if (cmd === "set_theme" && typeof a?.theme === "string") {
      STATE.theme = a.theme;
      emit("state-changed", STATE);
      return null;
    }

    if (cmd === "set_bpm" && typeof a?.bpm === "number") {
      STATE.bpm = a.bpm;
      emit("state-changed", STATE);
      return null;
    }

    return MAP[cmd]?.(a) ?? null;
  });

  // Already running for the shots that are of a running app, so the first
  // `get_state` the app makes already says so. Toggling it from the page
  // instead would mount the stopped layout and then change it, and a capture
  // can land between the two.
  if (shot.playing) {
    STATE.isPlaying = true;
    beatLoop();
  }
}
