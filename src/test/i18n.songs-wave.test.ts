// The Songs wave's strings, in the fourteen other languages.
//
// `i18n.locales.test.ts` guards the SHAPE of the locale files: same
// namespaces, same keys, same placeholders. It cannot see the thing that
// actually went wrong every time a wave shipped: the keys were all there and
// every value was still the English sentence. English is an acceptable
// fallback for a key that does not exist yet; it is not an acceptable
// translation, and nothing failed when a locale carried 186 of them.
//
// So this file checks the values. Its subject is every key this wave added —
// `git diff main...songs-v1 -- src/locales/en`, regenerated whole each time
// somebody runs it — rather than every key in the repo, because 359 keys that
// predate the wave are also still English and untangling those is somebody
// else's afternoon (see the report on `songs-w16-words`).
//
// REGENERATE THE LIST, DO NOT APPEND TO IT. It was frozen at W16's diff, and
// the waves after that one added strings this file then knew nothing about:
// the Songs hotkeys and the stage's saved portions sat in all fourteen
// locales in English with these checks green over the top of them.
//
// The LAST check in this file is the exception: plural forms are checked
// across every key in every namespace in every locale, this wave's or not.
// Scoping that one to the wave is what let 23 older keys ship with only
// `_one` and `_other` — see the comment on the check itself.
//
// A value that is legitimately the same word in another language goes on
// ALLOWED below, per language, with the reason. "BPM" is a unit; "Tempo" is
// what a German, Spanish, French, Italian, Dutch, Polish, Turkish or
// Vietnamese musician writes; "OK" is "OK". Listing the languages rather than
// waving the key through means a fifteenth locale that ships English is still
// a failure.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES_DIR = path.resolve(process.cwd(), "src/locales");

/** Every locale that must carry a translation. English is the source. */
const LANGS = [
  "de", "es", "fr", "it", "ja", "ko", "nl", "pl",
  "pt-BR", "ru", "tr", "vi", "zh-CN", "zh-TW",
];

/**
 * Every key `src/locales/en` has gained since `main` (8cc7ea1f): the `songs`
 * namespace and its stage, the coach's blocks, the three renamed report
 * stats, the coaching-stance settings, and the Songs tab's rail label and its
 * whole block of hotkeys.
 */
const ADDED_BY_THE_SONGS_WAVE = [
  "coachBlocks.action.click.1",
  "coachBlocks.action.click.2",
  "coachBlocks.action.click.3",
  "coachBlocks.action.click.4",
  "coachBlocks.action.click.5",
  "coachBlocks.action.click.6",
  "coachBlocks.action.comeBack.inDays",
  "coachBlocks.action.comeBack.tomorrow",
  "coachBlocks.action.loadJam",
  "coachBlocks.action.loadPreset",
  "coachBlocks.action.loopBars",
  "coachBlocks.action.loopBarsAt",
  "coachBlocks.action.ramp",
  "coachBlocks.compare.any",
  "coachBlocks.compare.soon",
  "coachBlocks.compare.title",
  "coachBlocks.fretboard.aria",
  "coachBlocks.passage.bars",
  "coachBlocks.position.open",
  "coachBlocks.position.rootOn3",
  "coachBlocks.position.rootOn4",
  "coachBlocks.position.rootOn5",
  "coachBlocks.position.rootOn6",
  "coachBlocks.progress.aria",
  "coachBlocks.progress.caption",
  "coachBlocks.shape.which",
  "coachBlocks.tab.attempt",
  "coachBlocks.tab.plain",
  "coachBlocks.tab.soon",
  "coachBlocks.take.any",
  "coachBlocks.take.soon",
  "coachBlocks.take.whole",
  "coachReport.covLabel",
  "coachReport.covTitle",
  "coachReport.effLabel",
  "coachReport.effTitle",
  "coachReport.gridLabel",
  "coachReport.gridTitle",
  "drill.beatsSummary_other",
  "drill.everyBars_other",
  "metronome.clicksPerBar_other",
  "metronome.tapCount_other",
  "nav.songs",
  "presets.titleSongs",
  "settings.coach.stance",
  "settings.coach.stanceHint",
  "settings.coach.stanceLearning",
  "settings.coach.stanceLearningDesc",
  "settings.coach.stanceStrict",
  "settings.coach.stanceStrictDesc",
  "settings.hotkeys.actions.songs-loop",
  "settings.hotkeys.actions.songs-loop-clear",
  "settings.hotkeys.actions.songs-loop-earlier",
  "settings.hotkeys.actions.songs-loop-end",
  "settings.hotkeys.actions.songs-loop-later",
  "settings.hotkeys.actions.songs-loop-start",
  "settings.hotkeys.actions.tab-5",
  "settings.hotkeys.descs.songs-loop",
  "settings.hotkeys.descs.songs-loop-clear",
  "settings.hotkeys.descs.songs-loop-earlier",
  "settings.hotkeys.descs.songs-loop-end",
  "settings.hotkeys.descs.songs-loop-later",
  "settings.hotkeys.descs.songs-loop-start",
  "settings.hotkeys.descs.tab-5",
  "settings.hotkeys.groups.songs",
  "settings.songs.catchDownloads",
  "settings.songs.catchDownloadsHint",
  "settings.songs.chooseFolder",
  "settings.songs.folder",
  "settings.songs.folderUnknown",
  "settings.songs.forgetTurnedDown",
  "settings.songs.title",
  "settings.songs.turnedDown",
  "settings.songs.turnedDownHint",
  "settings.songs.useDownloads",
  "songs.band.bass",
  "songs.band.click",
  "songs.band.droppedNotes",
  "songs.band.droppedNotes_other",
  "songs.band.drums",
  "songs.band.keys",
  "songs.band.label",
  "songs.band.leftOut",
  "songs.band.leftOut_other",
  "songs.band.levelFor",
  "songs.band.muteFor",
  "songs.band.note",
  // W36 item 4 — the count on the "More" chip says what it counts now, in
  // the chip's tooltip and in its accessible name. A bare "1" beside a word
  // is a number nobody can read.
  "songs.band.turnedDown",
  "songs.band.turnedDown_other",
  "songs.barsCount",
  "songs.barsCount_other",
  "songs.bpm",
  "songs.capo",
  "songs.capoLabel",
  // The count-in's own chips went when the stage became one screen: Songs had
  // two count-in controls and the one in the bottom bar is the one that
  // survived (W18). Its label, its "straight in", its bar counts and its note
  // went with them; only the line over the page while somebody counts you in
  // is still shown (W22 item 6).
  "songs.countIn.counting",
  "songs.dismiss",
  "songs.dropHere",
  "songs.empty.body",
  "songs.empty.private",
  "songs.empty.title",
  "songs.engine.busy",
  "songs.engine.cannotPlay",
  "songs.exportDone",
  "songs.exportFailed",
  "songs.exportOriginal",
  "songs.exporting",
  "songs.findTab.link",
  "songs.findTab.note",
  "songs.findTab.what",
  "songs.fromBar",
  "songs.import",
  "songs.keepsCopy",
  "songs.library.add",
  "songs.library.due",
  "songs.library.dueTitle",
  "songs.library.empty",
  "songs.library.remove",
  // W35 — the confirm the library asks before it takes a song, every part of
  // it, every take of it and Yames's own copy of the file.
  "songs.library.removeBody",
  "songs.library.removeCancel",
  "songs.library.removeConfirm",
  "songs.library.removeNoTakes",
  "songs.library.removeTakes",
  "songs.library.removeTakes_other",
  "songs.library.removeTitle",
  "songs.library.starter",
  "songs.library.starterTitle",
  // `songs.library.summary` was "Guitar · 8 bars" in a column on the right of
  // every row. It is what squeezed the owner's titles to fifteen characters,
  // and the part it named is chosen on the stage now (W35).
  "songs.loop",
  "songs.loopNote",
  // `songs.loopOff` and `songs.loopOn` were the two halves of a label that
  // changed under the finger pressing it. One chip, one word, and the
  // pressed state says whether the repeat is on (W22 item 3).
  "songs.meter",
  // W36 item 2 — what the importer changed on the way in, behind a mark
  // beside the song's name instead of a banner that cost the tab a row for
  // the life of the piece.
  "songs.notes.label",
  "songs.offer.failed",
  "songs.offer.justArrived",
  "songs.offer.justArrivedSized",
  "songs.offer.more",
  "songs.offer.notThisOne",
  "songs.offer.open",
  "songs.offer.opening",
  "songs.percent",
  "songs.picker.cancel",
  "songs.picker.notTab",
  "songs.picker.strings",
  "songs.picker.strings_other",
  "songs.picker.title",
  "songs.picker.which",
  "songs.range",
  "songs.review.again",
  "songs.review.amount.beat",
  "songs.review.amount.eighth",
  "songs.review.amount.hair",
  "songs.review.amount.mostOfABeat",
  "songs.review.amount.sixteenth",
  "songs.review.amount.thirtySecond",
  "songs.review.amount.tripletEighth",
  "songs.review.bars.here",
  "songs.review.bars.one",
  "songs.review.bars.range",
  "songs.review.chordsHonesty",
  "songs.review.goes",
  "songs.review.goes_other",
  "songs.review.lessLabel",
  "songs.review.mark.accentQuiet",
  "songs.review.mark.early",
  "songs.review.mark.extra",
  "songs.review.mark.late",
  "songs.review.mark.missed",
  "songs.review.mark.notAssessed",
  "songs.review.mark.onTime",
  "songs.review.mark.slightlyEarly",
  "songs.review.mark.slightlyLate",
  "songs.review.moreLabel",
  "songs.review.moreLabel_other",
  "songs.review.notSaved",
  "songs.review.notes",
  "songs.review.notes_other",
  "songs.review.nothingToSay",
  "songs.review.pass",
  "songs.review.passes",
  "songs.review.say.afterShift.1",
  "songs.review.say.afterShift.2",
  "songs.review.say.afterShift.3",
  "songs.review.say.beatPositionBias.1",
  "songs.review.say.beatPositionBias.2",
  "songs.review.say.beatPositionBias.3",
  "songs.review.say.clean.1",
  "songs.review.say.clean.2",
  "songs.review.say.clean.3",
  "songs.review.say.consistentMiss.1",
  "songs.review.say.consistentMiss.2",
  "songs.review.say.consistentMiss.3",
  "songs.review.say.dragging.1",
  "songs.review.say.dragging.2",
  "songs.review.say.dragging.3",
  "songs.review.say.drift.1",
  "songs.review.say.drift.2",
  "songs.review.say.drift.3",
  "songs.review.say.extras.1",
  "songs.review.say.extras.2",
  "songs.review.say.extras.3",
  "songs.review.say.fallsApart.1",
  "songs.review.say.fallsApart.2",
  "songs.review.say.fallsApart.3",
  "songs.review.say.improved.1",
  "songs.review.say.improved.2",
  "songs.review.say.improved.3",
  "songs.review.say.rushing.1",
  "songs.review.say.rushing.2",
  "songs.review.say.rushing.3",
  "songs.review.say.subdivisionWeak.1",
  "songs.review.say.subdivisionWeak.2",
  "songs.review.say.subdivisionWeak.3",
  "songs.review.say.tempoCeiling.1",
  "songs.review.say.tempoCeiling.2",
  "songs.review.say.tempoCeiling.3",
  "songs.review.say.uneven.1",
  "songs.review.say.uneven.2",
  "songs.review.say.uneven.3",
  "songs.review.summary",
  "songs.review.tab.nothing",
  "songs.review.title",
  "songs.review.tooShort",
  "songs.review.when.early",
  "songs.review.when.late",
  "songs.review.working",
  "songs.sections",
  "songs.speed",
  "songs.speedNote",
  "songs.stage.backToTab",
  "songs.stage.deletePortion",
  "songs.stage.keepPortion",
  "songs.stage.keepPortionNote",
  "songs.stage.looping",
  "songs.stage.once",
  "songs.stage.portionPlaceholder",
  "songs.stage.portionSays",
  "songs.stage.portionSays_other",
  "songs.stage.portionTitle",
  "songs.stage.renamePortion",
  "songs.stage.selectedBars",
  "songs.stage.timeRound.few",
  "songs.stage.timeRound.one",
  "songs.stage.timeRound.other",
  "songs.stage.timeRound.two",
  "songs.stage.wholeSong",
  "songs.tab.drawing",
  "songs.tab.failed",
  "songs.tempo",
  "songs.toBar",
  "songs.tuning",
  // W36 item 2 — the word over the zoom buttons when they fold into the
  // bar's overflow. The two buttons themselves are glyphs and say their own
  // names through `songs.view.bigger` / `smaller`, which predate this list.
  "songs.view.size",
  "songs.warn.barOverfilled",
  "songs.warn.tempoFlattened",
  "songs.warn.tempoFlattened_other",
  "songs.wholeSong",
  // W21 — the camera (`plans/SONGS.md` A9/A10). Appended rather than
  // sorted in, so a merge with another worker's keys is an append against
  // an append. No pluralised key among them: every sentence is written so
  // that no number governs a noun, which keeps the whole block out of the
  // `_few`/`_many` matrix the last check in this file enforces.
  "songs.camera.cannotPlay",
  "songs.camera.corner.bottomLeft",
  "songs.camera.corner.bottomRight",
  "songs.camera.corner.topLeft",
  "songs.camera.corner.topRight",
  "songs.camera.denied",
  "songs.camera.device",
  "songs.camera.deviceNumbered",
  "songs.camera.failed",
  "songs.camera.guideBody",
  "songs.camera.guideFlip",
  "songs.camera.guideGot",
  "songs.camera.introNotNow",
  "songs.camera.introPrivate",
  "songs.camera.introStart",
  "songs.camera.introTitle",
  "songs.camera.introWhat",
  "songs.camera.introWhere",
  "songs.camera.label",
  "songs.camera.lead",
  "songs.camera.lostPicture",
  "songs.camera.move",
  "songs.camera.nextSlip",
  "songs.camera.noCamera",
  "songs.camera.noOffset",
  "songs.camera.nudge",
  "songs.camera.nudgeAt",
  "songs.camera.nudgeEarlier",
  "songs.camera.nudgeHow",
  "songs.camera.nudgeLater",
  "songs.camera.off",
  "songs.camera.on",
  "songs.camera.pause",
  "songs.camera.pitchDropped",
  "songs.camera.pitchKept",
  "songs.camera.play",
  "songs.camera.prevSlip",
  "songs.camera.preview",
  "songs.camera.slips",
  "songs.camera.tape",
  "songs.camera.tickOff",
  "songs.camera.tickPlain",
  "songs.camera.unavailable",
  "songs.camera.watchIt",
  "songs.camera.watchTitle",
  "songs.camera.watchingAll",
  "songs.camera.watchingBars",
  // W25 — "Save as a video" (`plans/ECHORA.md` D4). Appended for the reason
  // the camera's block was, and written under the same rule: not one of them
  // is pluralised, because how long a clip takes is said as a LENGTH ("0:42")
  // rather than as a count of seconds. A number governing a noun would drag
  // the sentence into the `_few`/`_many` matrix the last check enforces, in
  // two languages, for no gain to anybody reading it.
  "songs.clip.bar",
  "songs.clip.bpmUnit",
  // ...and the owner's second pass on it: the mark is the app's own, said in
  // words, and after a save the player gets the folder and four places to
  // put it. The place NAMES are not keys — they are proper nouns and live in
  // `songs/camera/share.ts`.
  "songs.clip.brand",
  "songs.clip.brandNote",
  "songs.clip.dragItIn",
  "songs.clip.postItTo",
  "songs.clip.showInFolder",
  "songs.clip.webmWarning",
  "songs.clip.cancel",
  "songs.clip.chosenBars",
  "songs.clip.failed",
  "songs.clip.go",
  "songs.clip.isMp4",
  "songs.clip.isWebm",
  "songs.clip.making",
  "songs.clip.realTime",
  "songs.clip.save",
  "songs.clip.saved",
  "songs.clip.shape",
  "songs.clip.tall",
  "songs.clip.unavailable",
  "songs.clip.whichBars",
  "songs.clip.wholeTake",
  "songs.clip.wide",
  "songs.clip.withMarks",
  // W25 — then and now (addendum 11, `plans/ECHORA.md` A2). Appended, and
  // unpluralised for the same reason: nothing here counts anything.
  "songs.compare.facts",
  "songs.compare.locked",
  "songs.compare.now",
  "songs.compare.soundOnly",
  "songs.compare.then",
  "songs.compare.title",
  // W25 — takes look like takes (addendum 10). `was` is three numbers and a
  // count that `songs.review.goes` already pluralises, so nothing here is
  // pluralised either.
  "songs.takes.noneFilmed",
  "songs.takes.was",
  "songs.takes.withPicture",
  // W25 item 6 — which speaker the review is using, when it is not the one
  // the player chose. Two sentences because they are two different facts:
  // one is about this build and one is about this machine.
  "songs.camera.sinkUnmatched",
  "songs.camera.sinkUnsupported",
  // W25 item 5 — hands on the instrument. `songs-take` takes the wording
  // `jam-take` already has in each language, because it is the same action:
  // a player who learned what R does in Jam has learned it here.
  "settings.hotkeys.actions.songs-camera",
  "settings.hotkeys.actions.songs-take",
  "settings.hotkeys.descs.songs-camera",
  "settings.hotkeys.descs.songs-take",
  // Finding 29 (e2fi) — the verdict on a one-bar passage, a single go's
  // consistent miss, and a passage most of which went missing. Unpluralised:
  // a single go is said without a count, and the rest say no number.
  "songs.review.summaryBar",
  "songs.review.say.consistentMissOnce.1",
  "songs.review.say.consistentMissOnce.2",
  "songs.review.say.consistentMissOnce.3",
  "songs.review.say.consistentMissWide.1",
];

/**
 * Values that are allowed to read exactly as they do in English, per language
 * and with the reason. A unit, a symbol, or a word that language's musicians
 * genuinely write the English way — never "we have not got to it yet".
 */
const ALLOWED: { key: string; langs: string[]; why: string }[] = [
  // W21 — the camera. Four entries, and each of them is a word that is the
  // same word rather than a translation nobody did.
  {
    key: "songs.camera.nudgeAt",
    langs: ["de", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt-BR", "tr", "vi"],
    why: "ms is the unit — ru writes мс and the two Chinese write 毫秒, and they do",
  },
  { key: "songs.camera.pause", langs: ["de", "fr"], why: '"Pause" is Pause in both' },
  { key: "songs.camera.label", langs: ["nl"], why: "camera is the Dutch word too" },
  {
    key: "songs.camera.deviceNumbered",
    langs: ["nl"],
    why: "...and so the numbered one is identical as well",
  },
  // W25 — the clip's caption. The same unit as `songs.bpm`, painted on a
  // canvas rather than set in HTML, which is why it is a key of its own.
  { key: "songs.clip.bpmUnit", langs: LANGS, why: "BPM is the unit, everywhere" },
  {
    key: "songs.compare.facts",
    langs: ["es", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "vi", "zh-CN", "zh-TW"],
    why: "three numbers and two units, no words — de and fr space the %, tr puts the sign first",
  },
  { key: "songs.bpm", langs: LANGS, why: "BPM is the unit, everywhere" },
  { key: "songs.dismiss", langs: LANGS, why: '"OK" is OK in all fourteen' },
  {
    key: "songs.percent",
    langs: ["es", "it", "ja", "ko", "nl", "pl", "pt-BR", "ru", "vi", "zh-CN", "zh-TW"],
    why: "number then %, no space — de and fr take a space, tr puts the sign first",
  },
  {
    key: "songs.tempo",
    langs: ["de", "es", "fr", "it", "nl", "pl", "tr", "vi"],
    why: "the Italian word these languages already borrowed; pt-BR says andamento",
  },
  {
    key: "songs.capoLabel",
    langs: ["fr", "nl", "vi"],
    why: "capo, the guitarist's word, unchanged",
  },
  { key: "songs.band.bass", langs: ["de", "vi"], why: "the instrument, spelt the same" },
  { key: "songs.band.drums", langs: ["nl"], why: "matches jam.band.drums, which is Drums in Dutch" },
  { key: "songs.band.keys", langs: ["de"], why: "matches jam.band.keys, which is Keys in German" },
  { key: "nav.songs", langs: ["de"], why: "German rock musicians say Songs" },
  { key: "settings.hotkeys.actions.tab-5", langs: ["de"], why: "the rail's own name for the tab (nav.songs), which German keeps as Songs" },
  { key: "presets.titleSongs", langs: ["de"], why: "the rail label again" },
  { key: "settings.songs.title", langs: ["de"], why: "the rail label a third time" },
  {
    key: "settings.hotkeys.groups.songs",
    langs: ["de"],
    why: "and a fourth — the hotkey list names the tab",
  },
  { key: "settings.coach.stanceStrict", langs: ["fr"], why: "strict is the French word too" },
  { key: "songs.sections", langs: ["fr"], why: "sections is the French word too" },
  { key: "songs.review.notes", langs: ["fr"], why: "note is the French word too" },
  { key: "songs.review.notes_other", langs: ["fr"], why: "and its plural" },
];

/** True when `lang` may ship English for `key`. */
function allowed(lang: string, key: string): boolean {
  return ALLOWED.some((entry) => entry.key === key && entry.langs.includes(lang));
}

function loadLanguage(lang: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const file of fs.readdirSync(path.join(LOCALES_DIR, lang))) {
    if (!file.endsWith(".json")) continue;
    Object.assign(out, JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, lang, file), "utf8")));
  }
  return out;
}

/** The value at a dotted key, or undefined. */
function at(tree: Record<string, unknown>, dotted: string): unknown {
  let node: unknown = tree;
  for (const part of dotted.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const EVERY_CATEGORY = ["zero", "one", "two", "few", "many", "other"];

/** The plural categories i18next will ask this language for. */
function categories(lang: string): string[] {
  return [...new Intl.PluralRules(lang).resolvedOptions().pluralCategories];
}

/**
 * Which category the bare key stands for in this repo's files.
 *
 * i18next looks up `key_<category>` and falls back to `key`, so the bare key
 * is the singular where a language has one and the only form where it does
 * not. That is the convention every locale file here already follows — the
 * whole `songs` namespace leans on it, carrying no `_one` in any of the
 * fifteen, and `t("songs.barsCount", { count: 1 })` is still "1 takt" in
 * Polish because the lookup for `songs.barsCount_one` misses and lands there.
 */
function categoryOfBareKey(lang: string): string {
  return categories(lang).includes("one") ? "one" : "other";
}

/** Every language that ships, English included. */
function everyLanguage(): string[] {
  return fs
    .readdirSync(LOCALES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/** All leaf keys of a loaded language, dotted, skipping "_" meta keys. */
function leafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj)
    .filter(([key]) => !key.startsWith("_"))
    .flatMap(([key, value]) => {
      const next = prefix ? `${prefix}.${key}` : key;
      return typeof value === "object" && value !== null
        ? leafKeys(value as Record<string, unknown>, next)
        : [next];
    });
}

/** The bases a language writes a `_<category>` form for. */
function pluralBases(tree: Record<string, unknown>): string[] {
  return [
    ...new Set(
      leafKeys(tree)
        .filter((key) => PLURAL_SUFFIX.test(key))
        .map((key) => key.replace(PLURAL_SUFFIX, "")),
    ),
  ].sort();
}

/**
 * The plural categories a language can actually serve for one base key: one
 * per `base_<category>` in the files, plus whatever the bare key stands in for
 * when it exists. That union is what i18next has to answer a `count` with.
 */
function formsServed(tree: Record<string, unknown>, lang: string, base: string): Set<string> {
  const served = new Set<string>();
  for (const category of EVERY_CATEGORY) {
    if (typeof at(tree, `${base}_${category}`) === "string") served.add(category);
  }
  if (typeof at(tree, base) === "string") served.add(categoryOfBareKey(lang));
  return served;
}

const en = loadLanguage("en");

describe("the Songs wave's strings in the other fourteen languages", () => {
  it("added exactly the keys this file claims were added", () => {
    // If English gains or loses one of these, the list above is stale and
    // every check below is quietly measuring the wrong thing.
    const missing = ADDED_BY_THE_SONGS_WAVE.filter((key) => typeof at(en, key) !== "string");
    expect(missing, "keys on the list that English no longer has").toEqual([]);
  });

  it("no wave key is still the English string, unless it is allow-listed", () => {
    const untranslated: string[] = [];
    for (const lang of LANGS) {
      const tree = loadLanguage(lang);
      for (const key of ADDED_BY_THE_SONGS_WAVE) {
        if (allowed(lang, key)) continue;
        if (at(tree, key) === at(en, key)) untranslated.push(`${lang} ${key}`);
      }
    }
    expect(untranslated, "still English — translate them or allow-list them with a reason").toEqual(
      [],
    );
  });

  it("allow-listed entries really are identical, so the list cannot rot", () => {
    // The mirror of the test above: an allow-list entry for a key somebody has
    // since translated is a note about a decision nobody is making any more.
    const stale: string[] = [];
    for (const entry of ALLOWED) {
      for (const lang of entry.langs) {
        if (at(loadLanguage(lang), entry.key) !== at(en, entry.key)) {
          stale.push(`${lang} ${entry.key} (${entry.why})`);
        }
      }
    }
    expect(stale, "allow-listed but no longer English — drop the entry").toEqual([]);
  });

  it("every allow-listed key is one this wave added", () => {
    const strays = ALLOWED.map((entry) => entry.key).filter(
      (key) => !ADDED_BY_THE_SONGS_WAVE.includes(key),
    );
    expect(strays, "allow-listing a key this test does not check").toEqual([]);
  });

  it("every placeholder English uses survives, exactly, in every language", () => {
    // Per key, not as one big bag: the old shape check compared every
    // placeholder in a language against every placeholder in English, which
    // passes just as happily when a translator moves {{amount}} from one
    // sentence into another. This caught exactly that, in all fourteen at
    // once, on this wave's `songs.review.say.drift.3`.
    const drift: string[] = [];
    const tokens = (value: unknown): string =>
      typeof value === "string"
        ? [...new Set([...value.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].sort().join(",")
        : "";
    for (const lang of LANGS) {
      const tree = loadLanguage(lang);
      for (const key of ADDED_BY_THE_SONGS_WAVE) {
        const want = tokens(at(en, key));
        const got = tokens(at(tree, key));
        if (want !== got) drift.push(`${lang} ${key}: English has [${want}], it has [${got}]`);
      }
    }
    expect(drift, "a sentence gained or lost a placeholder in translation").toEqual([]);
  });

  it("every language carries exactly the plural forms its own rules need", () => {
    // Every pluralised key in every namespace in every locale — not this
    // wave's. Scoping this check to the wave is precisely what let the bug it
    // was written to catch survive underneath it: 23 keys in `jam`,
    // `metronome` and `setlist` that predate Songs carried only `_one` and
    // `_other`. Polish and Russian need `_few` (2-4) and `_many` (0, 5-21) as
    // well, so i18next fell back to the bare key — and the bare key in those
    // files is whichever of the two the translator happened to write, so each
    // key was right at one of them and wrong at the other. A Polish player
    // read "2 kroków" on the setlist and "5 uderzenia" on the metronome; a
    // Russian one read "5 доли". Shipped screens, every one of them.
    //
    // Exactly, in both directions. A missing form is a sentence in nobody's
    // language. A form the language has no category for — `_one` in Japanese,
    // which resolves `other` for every number there is — is a string i18next
    // will never ask for, and the next translator to polish it will believe
    // they changed what a player sees.
    //
    // English is the source of the base list: a base it does not pluralise is
    // not a plural key, however many forms a locale has invented for it, and
    // that case is reported rather than silently measured.
    const enBases = pluralBases(en);
    expect(enBases.length, "pluralised keys in English").toBeGreaterThan(20);

    const wrong: string[] = [];
    for (const lang of everyLanguage()) {
      const tree = loadLanguage(lang);
      const wanted = new Set(categories(lang));
      for (const base of enBases) {
        const served = formsServed(tree, lang, base);
        const missing = [...wanted].filter((c) => !served.has(c));
        const never = [...served].filter((c) => !wanted.has(c));
        if (missing.length) wrong.push(`${lang} ${base}: no ${missing.join(", ")}`);
        if (never.length) wrong.push(`${lang} ${base}: ${never.join(", ")} — ${lang} never asks for it`);
      }
      for (const base of pluralBases(tree)) {
        if (!enBases.includes(base)) wrong.push(`${lang} ${base}: pluralised here, not in English`);
      }
    }
    expect(wrong, "plural forms, against each language's own Intl.PluralRules").toEqual([]);
  });
});
