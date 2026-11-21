/**
 * The tools' tip catalogue in fifteen languages (leg c5c3).
 *
 * `i18n.locales.test.ts` says every language carries `toolTips.json` with the
 * same keys. This file says the rest:
 *   - every slot (vocabulary x scenario x severity) has as many variants as
 *     English, and each variant carries exactly its English variant's
 *     `{placeholders}`;
 *   - the sections still waiting for a translation are exactly the ones named
 *     below, by name (they hold English's text and the loader never shows them);
 *     at the end of c5c3 the list is empty;
 *   - the loader shows a language's own text, a pending instrument falls back
 *     to that language's `generic`, a pending `generic` to English;
 *   - English passes the honesty lint, with no exceptions (leg tc1).
 */
import { afterAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import i18n from "../i18n";
import { createShuffleState, pickTemplate } from "./templates";
import {
  DEFAULT_MODE_CATALOG,
  TEMPLATE_CATALOG,
  localizeTipContext,
  toolTipsFor,
  toolTipsLanguage,
  toolTipWords,
} from "./templateCatalog";

const LOCALES = path.resolve(process.cwd(), "src/locales");
const PENDING_FILE = path.resolve(process.cwd(), "src/coach/toolTipsPending.json");

/**
 * (locale, section) pairs not translated yet. Must equal toolTipsPending.json,
 * so a section cannot quietly stay English: emptying this list is the leg's end.
 */
// Empty since 2026-11-21: all fourteen locales carry every section. A new
// section or locale lands here, by name, until it is translated.
const STILL_PENDING: Record<string, string[]> = {};

type Tree = { [k: string]: Tree | Tree[] | string | string[] };
const read = (lang: string) =>
  (JSON.parse(fs.readFileSync(path.join(LOCALES, lang, "toolTips.json"), "utf8")) as { toolTips: Tree }).toolTips;

const langs = fs
  .readdirSync(LOCALES, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name !== "en")
  .map((e) => e.name)
  .sort();

const en = read("en");
const placeholders = (s: string) => [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort().join(",");

/** Every (dotted path, value) leaf, in order. */
function leaves(t: unknown, prefix = ""): [string, unknown][] {
  if (t === null || typeof t !== "object") return [[prefix, t]];
  return Object.entries(t).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}

/** The section a leaf belongs to, as toolTipsPending.json names sections. */
function sectionOf(p: string): string {
  const [top, second] = p.split(".");
  if (top === "catalog") return second;
  return top; // defaultMode, proMode, words
}

const SECTIONS = ["generic", "defaultMode", "proMode", "words", "electric-guitar", "acoustic-guitar", "bass", "drums", "piano"];

describe("toolTips: every locale has English's slots, variants and placeholders", () => {
  const enLeaves = leaves(en);
  // Leg tc3: 1,305 -> 1,210 lines. The five instruments' `fatigue` slots are
  // cut (80 lines) and generic's goes from 24 lines to 9 plain break tips
  // (15 cut):
  // nothing in the app detects fatigue, so no line may sound as if it did.
  it("English has the 1,210 lines of the catalogue and its 13 words", () => {
    expect(enLeaves.length).toBe(1223);
  });
  for (const lang of langs) {
    it(`${lang}`, () => {
      const theirs = new Map(leaves(read(lang)));
      const drift: string[] = [];
      for (const [p, e] of enLeaves) {
        const t = theirs.get(p);
        if (typeof t !== "string" || t.trim() === "") drift.push(`${p}: missing`);
        else if (placeholders(t) !== placeholders(e as string)) drift.push(`${p}: [${placeholders(t)}] vs [${placeholders(e as string)}]`);
      }
      expect(theirs.size, `${lang} has a slot or variant English lacks`).toBe(enLeaves.length);
      expect(drift).toEqual([]);
    });
  }
});

describe("toolTips: the sections still in English are named", () => {
  const pending = JSON.parse(fs.readFileSync(PENDING_FILE, "utf8")) as Record<string, string[]>;
  it("the pending file is the list above", () => {
    expect(pending).toEqual(STILL_PENDING);
  });
  it("names only real locales and sections", () => {
    for (const [lang, sections] of Object.entries(pending)) {
      expect(langs).toContain(lang);
      for (const s of sections) expect(SECTIONS).toContain(s);
    }
  });
  for (const lang of langs) {
    it(`${lang}: a section marked done is translated, and has no "!"`, () => {
      const skip = new Set(pending[lang] ?? []);
      const theirs = new Map(leaves(read(lang)));
      const bySection = new Map<string, { n: number; same: number }>();
      const bangs: string[] = [];
      for (const [p, e] of leaves(en)) {
        const s = sectionOf(p);
        if (skip.has(s)) continue;
        const t = theirs.get(p) as string;
        const c = bySection.get(s) ?? { n: 0, same: 0 };
        c.n++;
        if (t === e) c.same++;
        bySection.set(s, c);
        if (/[!！]/.test(t)) bangs.push(p);
      }
      for (const [s, c] of bySection) {
        // A few short lines may read the same ("BPM"); half of a section may not.
        expect(c.same / c.n, `${lang}/${s}: ${c.same} of ${c.n} identical to English`).toBeLessThan(0.5);
      }
      expect(bangs).toEqual([]);
    });
  }
});

describe("toolTips: the loader", () => {
  const pending = JSON.parse(fs.readFileSync(PENDING_FILE, "utf8")) as Record<string, string[]>;
  afterAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("English reads exactly the file", () => {
    const r = toolTipsFor("en");
    expect(r.lang).toBe("en");
    expect(JSON.stringify(r.catalog)).toBe(JSON.stringify(en.catalog));
    expect(r.words).toEqual(en.words);
  });

  it("an unknown language reads English", () => {
    expect(toolTipsFor("xx").lang).toBe("en");
    expect(toolTipsFor(undefined).lang).toBe("en");
  });

  for (const lang of langs) {
    it(`${lang}: its own sections, pending ones fall back (instrument to its generic, generic to English)`, () => {
      const skip = new Set(pending[lang] ?? []);
      const file = read(lang);
      const r = toolTipsFor(lang);
      if (skip.has("generic")) {
        expect(r.lang).toBe("en");
        expect(r.catalog).toEqual(toolTipsFor("en").catalog);
        return;
      }
      expect(r.lang).toBe(lang);
      for (const v of Object.keys(en.catalog as Tree)) {
        if (skip.has(v)) expect(r.catalog[v as keyof typeof r.catalog]).toBeUndefined();
        else expect(r.catalog[v as keyof typeof r.catalog]).toEqual((file.catalog as Tree)[v]);
      }
      expect(r.words).toEqual(skip.has("words") ? en.words : file.words);
      expect(r.defaultMode).toEqual(skip.has("defaultMode") ? en.defaultMode : file.defaultMode);
    });
  }

  it("the exported catalogues follow i18n.language, and the rephrase is English only", async () => {
    const done = langs.find((l) => !(pending[l] ?? []).includes("generic"));
    await i18n.changeLanguage("en");
    expect(toolTipsLanguage()).toBe("en");
    const enLine = pickTemplate(TEMPLATE_CATALOG, createShuffleState(), {
      vocab: "generic",
      scenario: "session_start_cold",
      severity: "neutral",
      rng: () => 0,
    });
    expect((en.catalog as Tree).generic).toBeDefined();
    expect(((en.catalog as { generic: Tree }).generic.session_start_cold as Tree).neutral).toContain(enLine);
    if (!done) return; // nothing translated yet: every language reads English
    await i18n.changeLanguage(done);
    expect(toolTipsLanguage()).toBe(done);
    const theirs = read(done).catalog as { generic: Tree };
    const line = pickTemplate(TEMPLATE_CATALOG, createShuffleState(), {
      vocab: "drums",
      scenario: "session_start_cold",
      severity: "neutral",
      rng: () => 0,
    });
    const own = (pending[done] ?? []).includes("drums")
      ? (theirs.generic.session_start_cold as Tree).neutral
      : ((read(done).catalog as Tree).drums as Tree).session_start_cold;
    expect(JSON.stringify(own)).toContain(JSON.stringify(line).slice(1, -1));
    expect(DEFAULT_MODE_CATALOG.generic).toEqual(toolTipsFor(done).defaultMode.generic);
  });

  it("the gatekeeper's English direction tokens become the language's words", async () => {
    await i18n.changeLanguage("en");
    expect(localizeTipContext({ biasMs: 14, direction: "before", correctionDirection: "later" })).toEqual({
      biasMs: 14,
      direction: "before",
      correctionDirection: "later",
    });
    expect(toolTipWords().change.separator).toBe("; ");
    const done = langs.find((l) => !(pending[l] ?? []).includes("words") && !(pending[l] ?? []).includes("generic"));
    if (!done) return;
    await i18n.changeLanguage(done);
    const w = read(done).words as { direction: Record<string, string> };
    expect(localizeTipContext({ direction: "after" }).direction).toBe(w.direction.after);
  });
});

/**
 * The honesty lint over English (ROADMAP's voice rules): no cause claimed for
 * a mistake, no claim about the body or technique the coach cannot hear,
 * nothing about tuning, "the pass mark", never "the bar", for a threshold,
 * no pitch word in a timing line and no guitar word in the generic text.
 */
const LINT: [string, RegExp][] = [
  ["tuning", /\btun(e|ed|es|er|ers|ing)\b|in tune|out of tune/i],
  ["cause", /\bbecause\b|\bdue to\b/i],
  ["body", /\btension\b|\btense[sd]?\b|\bposture\b|\bwrists?\b|\bshoulders?\b/i],
  // "across the bar" / "per bar" is a bar of music; "the bar" as a threshold is not.
  ["threshold called a bar", /(?<!\b(across|per|in|within|through|over|of|each|every) )\b(the|your) bar\b(?! (line|by bar))/i],
];

/**
 * The body's state, said anywhere as a fact or a cause (leg tc2): the app
 * measures timing against the click, not fatigue, stiffness, strain or pain.
 * "Stop if anything hurts" is the one way a line may mention pain.
 */
// Leg tc2b: + pain / painful (not "painless", which says nothing hurts),
// exhausted, worn out, numb, hydrate; "stamina" only as a claim about the
// player's ("your stamina", "stamina wall"), since a Path grades `stamina`
// and the scenario is called that. "tension" and "posture" are in LINT above.
const BODY_STATE =
  /\b(tired|tiring|fatigue[ds]?|sore|aches?|aching|cramp\w*|stiff(en\w*)?|injur\w*|tendons?|strain(s|ed|ing)?|pains?|painful|exhausted|worn out|numb|hydrat\w*)\b|\byour stamina\b|\bstamina(?:'s)? (wall|is|runs?|fad\w*|drop\w*|gone)\b|\bgetting heavy\b|\bfeel(s|ing)? (heavy|tight|locked)\b|\bworking (too hard|harder than)\b|\bpast (your )?peak\b|(?<!\b(anything|something) )\bhurt(s|ing)?\b/i;
/**
 * The slots that fire on time played or on accuracy falling at one tempo
 * (fatigue, check_in, stamina) offer a break and say what was measured; they
 * do not mention the body at all, not even as an instruction ("shake it out",
 * "breathe", "come back fresh"). "Long stretch" is time; the guitar's neck is
 * not the player's.
 */
const BREAK_SCENARIO = /^(fatigue|check_in|stamina)$/;
// Not "a touch" (an amount: "drop the BPM a touch"), "no pressure" or
// "fresh start" (leg tc2b). "drink" and "water" are body advice (leg tc2b).
// "Keeps practice fresh" is about the practice, not the player (leg tc3b: the
// owner's own example of a plain break tip); "come back fresh" is the player.
const BODY_WORD =
  /\b(hands?|fingers?|wrists?|arms?|forearms?|shoulders?|limbs?|grip\w*|body|breath\w*|breathe|relax\w*|loose\w*|tight\w*|tense|shake|recover\w*|heav(y|ier)|attack|drink|water|(your|lower|upper) back|you (tend to )?fade)\b|(?<!\bkeeps? (practice|it|things|the session|your practice) )\bfresh\b(?! start)|(?<!\bno )\bpressure\b|(?<!\ba )\btouch\b|(?<!\b(long|quiet|solid|steady|uninterrupted|clean|this|that|a) )\bstretch(es|ing)?\b|(?<!\b(on|up|down|along|across|off) the )\bneck\b(?! (pickup|position))/i;

/**
 * The `stamina` slot (leg tc2b). `detectStaminaPattern` compares a preset's
 * oldest third of sessions with its newest third, in one BPM band, and
 * `{staminaMinutes}` is the AVERAGE LENGTH of those sessions: nothing scores
 * a session minute by minute. So a stamina line may say "your sessions here
 * run about {staminaMinutes} minutes" and "the recent ones scored lower", and
 * never that something happens at, around or past minute N.
 */
const STAMINA_PER_MINUTE =
  /\bminute \{staminaMinutes\}|\{staminaMinutes\}[- ]minute (mark|point)|\b(around|at|past|after|by) (the )?minute\b|\bat this tempo\b/i;

/**
 * A hand, a limb or the body, anywhere in the catalogue (leg tc3). The app
 * hears one stream of onsets and times it against the click: it cannot tell
 * which hand, foot or finger played a note, so no line credits one ("Picking
 * hand is landing before the click", "Left and right re-synced"), and no line
 * instructs the body ("breathe", "stay loose", "tap your foot", "drop your
 * hands to your lap"). Music may breathe: "let the pulse breathe" is allowed;
 * "take the numbers loosely" is not about the body. "Hands separately" /
 * "hands together" is the piano's practice method and claims nothing (leg
 * tc3b), so "hands" followed by those words is let by.
 */
const HAND_BODY =
  /\bhands?\b(?! (separately|separate|together)\b)|\b(fingers?|fingertips?|wrists?|arms?|forearms?|elbows?|shoulders?|palms?|thumbs?|feet|foot|legs?|limbs?|body|grip\w*|muscles?|relax\w*|loose|loosen\w*|breath|breaths|breather|breathing)\b|(?<!\blet(ting)? (it|the \w+) )\bbreathe\b|\b(left|right) and (left|right)\b/i;
/**
 * A drum of the kit named as the one that rushed, dragged or locked (leg
 * tc3): kick, snare and hi-hat are one onset stream to the app, as the limbs
 * that play them are. An instruction naming a drum ("play just the kick") is
 * fine; a timing claim about one is not. Leg tc3b: it runs for every
 * instrument (bass lines said "lagging the kick"), takes a verb as well as a
 * participle ("The snare rushes on beat 2"), and catches the kick as what
 * the player is timed against ("locked with the kick", "bass-kick lock"):
 * the only reference the app has is the click.
 */
const DRUM_VOICE =
  /\b(kick|snare|hi-?hat|hat)(-snare)?(('s| is| are) (rushing|racing|dragging|drifting|behind|ahead|pushing|lagging|leading|locked|lock|held|late|early)|( (rushes|rushed|races|raced|drags|dragged|drifts|drifted|lags|lagged|leads|led)))\b|\bkick-snare (lock|relationship|locked)\b|\bkick held\b|\btracking the kick\b|\bkick's got\b|\bthe kick, the hat\b|\b(lagging|leading|ahead of|behind|after|before) the kick\b|\b(lock(ed|ing)?|sync(ed|ing)?|tight) (with|to|on) the kick\b|\bbass-kick\b|\bkick lock\b/i;
/**
 * One part of the playing credited with timing (leg tc3b). rushing_trend and
 * dragging_trend are ONE mean offset over every hit of the last 16 beats: no
 * stroke direction and no beat position. So "Down-picks are leading", "The
 * down-strum is arriving before the click" and "Backbeat's late" claim what
 * was not measured. An instruction naming one ("meet it on the down-pick",
 * "push beats 2 and 4 forward") is fine.
 */
const PART_TIMED =
  /\b(down|up)[- ]?(picks?|strums?|strokes?)('s| is| are)( \w+)? (leading|lagging|early|late|arriving|rushing|racing|dragging|ahead|behind|landing|drifting)\b|\bback-?beat('s| is)?( \w+)? (late|early|rushing|dragging|ahead|behind|lagging|leading|drifting)\b|\b(beats? (\d|one|two|three|four)( and (\d|one|two|three|four))?|down-?beats?|up-?beats?|off-?beats?)('s| is| are) (late|early|rushing|dragging|ahead|behind|lagging|leading|drifting|arriving)\b/i;
/**
 * An instruction to the body's posture, or an idiom a translator turns into
 * one (leg tc3b): "lean back into the seat", "sit back into the beat", "lean
 * forward", "sit in it", "eyes closed", "sit up straight and unclench your
 * jaw"; and "stay flat", which reads as pitch. Said as a sentence's command
 * (after a stop, a dash, "and" or "then"). "You're sitting late", "sit ON the
 * click" and "both parts sit together" are about the notes and are let by.
 */
const POSTURE =
  /(?:^|[.?;:—–,]\s*|\band\s+|\bthen\s+)(lean|sit)\s+(back|forward|in|into|deeper|further|up|down|straight|tall|with|here)\b|\b(lean|leaning) (back|forward)\b|\bseat\b|\beyes (closed|shut)\b|\bclose your eyes\b|\bunclench\w*|\bjaw\b|\bstand (up|tall|straight)\b|\bstay flat\b/i;
/**
 * A guess at what the player feels, in any slot (leg tc3b; before, only the
 * fatigue slot was held to it): "you seem tired", "sounds like you're getting
 * tired", "you've slowed since the start". The app measures timing against
 * the click, not the player.
 */
const FEEL_GUESS =
  /\b(you seem|you look|sounds? like you're (tired|getting)|you're getting (tired|slower|sloppy|worn))\b|\byou've (slowed|faded|tired)\b/i;
/**
 * A quality of the stroke, in any slot (leg tc4): "Pick attack is even", "The
 * pick attack's settled", "Stick attack's heavy", "Touch is clean again",
 * "Down-up alternation is steady", "The pick's catching", "picking clean",
 * "pattern stayed". The onset stream carries a time, an amplitude and a
 * confidence per note; no trigger reads an attack, a touch, a stroke
 * direction's balance or a pattern. "Light" is left out: muddy_hits measures
 * weak, low-confidence onsets, which "the pick attack is light" describes.
 */
const STROKE_QUALITY =
  /\b(pick|stick|pluck|string)[- ]?attack('s| is| are| was| stayed)?( \w+)? (even|heavy|settled|clean|steady|solid|consistent|right)\b|\btouch('s| is) (clean|even|heavy|light|back)\b|\bdown-up (alternation|balance)\b|\b(pick|strum|stroke)('s| is)( getting)? (catching|caught)\b|\b(picking|strumming|pattern|groove) (clean|held|stayed)\b/i;
/**
 * `ramp_complete` (leg tc4) fires when the ramp reaches its target BPM
 * (useToolCoach's true -> false edge of the ramp); it reads nothing about how
 * the ramp was played. So no judgement of it: "Solid climb", "Good ramp",
 * "You held it to {endBpm}", "picking clean".
 */
const RAMP_JUDGED = /\b(solid|good|great|clean|even|steady|held|stayed|nailed)\b/i;
/**
 * `low_confidence` (leg tc4) fires once when the mean calibration confidence
 * of the scored beats is under 0.5 for 30 s; that confidence is how full the
 * 16-slot buffer of matched onsets is (timing.rs), which never shrinks. It
 * means "few notes have matched the click so far", nothing more: not noise,
 * the microphone, the room, cymbals, the pedal or the low end, not "the last
 * half-minute", and not that the player sounds fine. "Check the input level"
 * as a conditional suggestion is let by.
 */
const LOW_CONF_CAUSE =
  /\b(noise|noisy|mic|microphone|cymbals?|pedal|low end|room|murky|muddy|haze|hazy|fuzzy|blur\w*|bleed\w*|wash\w*|smear\w*|crowd\w*|signal|audio|clarity|half-minute|connection|usb|you sound|playing fine|on the beat)\b|\blast (30 ?s|thirty seconds|half)/i;
/**
 * `check_in` (leg tc4) fires five minutes after the coach last SPOKE; it says
 * nothing about how the player played, and the coach cannot listen for one
 * part of the playing on request. So no pocket ("locked in", "deep in it",
 * "solid run", "steady session", "holding it down"), no "nothing to flag" (a
 * written tip may have shown), no "I'll listen / watch for it", no offer to
 * separate picking from rhythm, strumming from chord changes, a walking line
 * from root notes; and not "since my last tip" (leg tc3b).
 */
const CHECK_IN_CLAIM =
  /\b(pocket|locked in|deep in (it|the)|solid (run|pocket)|steady (pocket|session)|been steady|holding it down|in the groove)\b|\b(nothing|no issues) to (flag|call out)\b|\bI'll (watch|listen|lean|catch|call)\b|\b(listen|listening|watch) for\b|\bwhere to listen\b|\bcall out (picking|rhythm|the strumming|the chord)|\b(picking|strumming|chord changes|fingerpicking|walking line|root notes)\b|\bsince my last tip\b/i;
/**
 * personal_best_streak, new_band_locked and recovery_confirmed (leg tc4)
 * compare with nothing outside the session: a streak of non-miss beats longer
 * than this session's best, a hit rate held a minute in one 10-BPM band,
 * three hits after a drop. So not "today", "tightest", "best timing" (a
 * streak counts hits, not how close they were), "new ceiling / floor /
 * baseline", "progress", "feels easy", or "accuracy's back" for three hits.
 */
const SESSION_COMPARE =
  /\b(today|tightest|best timing|new (ceiling|floor|baseline|band)|progress|feels? easy|accuracy'?s back|all[- ]time|ever|personal best)\b|\bthan (last|yesterday|before)\b/i;
/**
 * A drum told to move in a rushing or dragging line (leg tc4): the trend is
 * one mean over every hit, so "Bring the kick up to meet it" or "lift the hat
 * back onto the beat" says that drum was the late one; "sticks" leaves the
 * kick out. A practice step ("Play just the kick with the click for a bar")
 * is let by. And "stop the fill" anywhere: nothing detects a fill.
 */
const DRUM_INSTRUCT = /\b(bring|lift|push|put|let|play|hold) (the|your) (kick|snare|hi-?hat|hat|cymbals?)\b|\bsticks\b/i;
const FILL_CLAIM = /\b(stop|end|finish) the fill\b/i;
/**
 * The `fatigue` slot (leg tc3, the owner's rule of 2026-11-21): nothing in
 * the app detects fatigue (the gatekeeper has no detector; only tests force
 * the scenario), so its lines are plain break tips. None says what was played
 * ("misses are up", "same tempo, falling accuracy") or what the player seems
 * to feel, and only `generic` has the slot. Leg tc3b: minutes are refused
 * only as time the player has played ("after 20 minutes", "minutes in"); a
 * general habit ("Many players take a break every 20 minutes or so") passes.
 */
const FATIGUE_DETECT =
  /\b(you seem|seems?|sounds? like|you're getting|getting|same tempo|accuracy|misses|scores?|slipping|dropping|falling|drifting)\b|\bminutes? (in|into|of playing)\b|\b(for|past|after|over|in) (the )?(last )?(\d+|\{\w+\}|a few|several|five|ten|fifteen|twenty|thirty) minutes\b|\baround minute\b|\byou've (been )?play(ed|ing) for\b/i;

/** A pitch word in a line about timing ("a half-step earlier"). */
const PITCH_WORD = /\bhalf[- ]steps?\b|\bwhole[- ]steps?\b|\bsemitones?\b/i;
const TIMING_SCENARIO = /^(rushing|dragging|rushing_trend|dragging_trend|bias_only|oscillating|grid_lost|grid_discontinuity|pace_coaching|ic_placement_drift|ic_spacing_drift|accuracy_drop|recovery)$/;
/** "Pick attack" is a guitar word: the instrument-neutral `generic` (catalogue and overlays) may not say it. */
const GUITAR_WORD = /\bpick(ing)? attack\b|\bpick hand\b|\bstrum/i;

// Empty since leg tc1 (2026-11-21), which reworded the 42 lines this lint and
// the second readers caught (plans/coach/progress/tc1.md); leg tc2 widened it
// to BODY_STATE and the break slots' BODY_WORD and reworded the 98 lines those
// caught (plans/coach/progress/tc2.md); leg tc3 added HAND_BODY, DRUM_VOICE
// and FATIGUE_DETECT, reworded 169 lines and cut 95 (tc3.md); leg tc3b ran DRUM_VOICE for every
// instrument and added PART_TIMED, POSTURE and FEEL_GUESS (56 lines, tc3b.md); leg tc4 added STROKE_QUALITY,
// RAMP_JUDGED, LOW_CONF_CAUSE, CHECK_IN_CLAIM, SESSION_COMPARE, DRUM_INSTRUCT and FILL_CLAIM (131 lines,
// tc4.md). A new hit is a line to reword, not a
// line to list here.
const LINT_KNOWN: string[] = [];

describe("toolTips: the English honesty lint", () => {
  it("catches only the lines already reported", () => {
    const hits = leaves(en)
      .filter(([p, v]) => {
        if (p.startsWith("words.")) return false;
        const s = v as string;
        if (LINT.some(([, re]) => re.test(s))) return true;
        // catalog.<vocabulary>.<scenario>... and <overlay>.generic.<scenario>...
        const [, vocabulary, scenario] = p.split(".");
        if (BODY_STATE.test(s)) return true;
        if (HAND_BODY.test(s)) return true;
        if (DRUM_VOICE.test(s) || PART_TIMED.test(s) || POSTURE.test(s) || FEEL_GUESS.test(s)) return true;
        if (STROKE_QUALITY.test(s) || FILL_CLAIM.test(s)) return true;
        if (scenario === "ramp_complete" && RAMP_JUDGED.test(s)) return true;
        if (scenario === "low_confidence" && LOW_CONF_CAUSE.test(s)) return true;
        if (scenario === "check_in" && CHECK_IN_CLAIM.test(s)) return true;
        if (/^(personal_best_streak|new_band_locked|recovery_confirmed)$/.test(scenario) && SESSION_COMPARE.test(s)) return true;
        if (/^(rushing_trend|dragging_trend)$/.test(scenario) && DRUM_INSTRUCT.test(s)) return true;
        if (scenario === "fatigue" && (vocabulary !== "generic" || FATIGUE_DETECT.test(s))) return true;
        if (BREAK_SCENARIO.test(scenario) && BODY_WORD.test(s)) return true;
        if (scenario === "stamina" && STAMINA_PER_MINUTE.test(s)) return true;
        if (TIMING_SCENARIO.test(scenario) && PITCH_WORD.test(s)) return true;
        return vocabulary === "generic" && GUITAR_WORD.test(s);
      })
      .map(([p]) => p);
    expect(hits.sort()).toEqual([...LINT_KNOWN].sort());
  });

  // The lint's edges (leg tc2b): what it must catch and what it must let by.
  it("catches the body and the per-minute claim, and lets ordinary words by", () => {
    for (const s of [
      "Tension creeping in.",
      "Stop if there's any pain.",
      "That's painful to keep up.",
      "You sound exhausted.",
      "Worn out? Take five.",
      "Fingers going numb?",
      "90 seconds off, hydrate, return.",
      "Your stamina is fading.",
      "You've hit the stamina wall.",
    ])
      expect(BODY_STATE.test(s) || LINT.some(([, re]) => re.test(s)), s).toBe(true);
    for (const s of [
      "A painless way back in: drop 5 BPM.",
      "This exercise grades stamina: hold it for the whole Take.",
      "Stop if anything hurts.",
    ])
      expect(BODY_STATE.test(s), s).toBe(false);
    for (const s of ["Lighten your touch.", "Come back fresh.", "Take the pressure off.", "A drink of water, then back in."])
      expect(BODY_WORD.test(s), s).toBe(true);
    for (const s of ["Drop the BPM a touch.", "No pressure — pause if you want.", "Fresh start at the same BPM.", "Long stretch since my last tip."])
      expect(BODY_WORD.test(s), s).toBe(false);
    for (const s of [
      "Your scores dip around minute {staminaMinutes}.",
      "Past the {staminaMinutes}-minute mark your timing slips.",
      "Accuracy dips at minute {staminaMinutes}.",
      "Your scores at this tempo slip.",
    ])
      expect(STAMINA_PER_MINUTE.test(s), s).toBe(true);
    expect(STAMINA_PER_MINUTE.test("Your sessions here run about {staminaMinutes} minutes, and the recent ones scored lower.")).toBe(false);
  });

  // Leg tc3's edges.
  it("catches a hand, a limb, a drum credited with timing, and a fatigue line that sounds measured", () => {
    for (const s of [
      "Picking hand is landing before the click.",
      "Left and right re-synced. Stay there.",
      "Limbs talking. Keep it.",
      "Stay loose.",
      "Take a breath and lock in.",
      "Take a breather.",
      "Tap your foot on every subdivision.",
      "Let it become muscle memory.",
      "Stop, breathe, and lock back in.",
    ])
      expect(HAND_BODY.test(s), s).toBe(true);
    for (const s of [
      "Let the pulse breathe.",
      "Try letting the downbeats breathe a little.",
      "Take the numbers loosely.",
      "Lead with the bass, not the melody.",
      "Play just the kick on every click for four bars.",
    ])
      expect(HAND_BODY.test(s), s).toBe(false);
    for (const s of ["Snare's rushing.", "Kick-snare locked.", "Hi-hat's behind.", "Kick held the ramp."])
      expect(DRUM_VOICE.test(s), s).toBe(true);
    for (const s of ["Push the hi-hat ahead; the kick should sit ON the click.", "Lock the kick to the click before adding the snare."])
      expect(DRUM_VOICE.test(s), s).toBe(false);
    for (const s of ["Same tempo, falling accuracy. A short rest is an option.", "Misses are up. Brief rest, then back in.", "You seem tired."])
      expect(FATIGUE_DETECT.test(s), s).toBe(true);
    expect(FATIGUE_DETECT.test("A short break between runs is an option.")).toBe(false);
  });

  // Leg tc3b's edges: where each new check stops.
  it("catches the kick as the reference, a timed stroke or beat, a posture, a guess at the player", () => {
    for (const s of [
      "Plucks are lagging the kick — push slightly into each note.",
      "Locked with the kick.",
      "Bass-kick lock — hold it.",
      "The snare rushes on beat 2.",
      "Snare's late.",
    ])
      expect(DRUM_VOICE.test(s), s).toBe(true);
    for (const s of [
      "Lock the kick to the click before adding the snare.",
      "Stop the whole kit. One bar of just the click, then come in with the kick.",
      "Locked with the click.",
    ])
      expect(DRUM_VOICE.test(s), s).toBe(false);
    for (const s of [
      "Down-picks are leading — land the up-picks right on the click.",
      "Up-picks are lagging — meet the click on the down.",
      "The down-strum is arriving before the click. Let it wait.",
      "Backbeat's late. Push beats 2 and 4 forward.",
      "Beats 2 and 4 are early.",
    ])
      expect(PART_TIMED.test(s), s).toBe(true);
    for (const s of [
      "You're landing behind the click. Meet it on the down-pick.",
      "You're late on the click. Push beats 2 and 4 forward.",
      "Strums are landing early. Land the down-strum right on the click.",
      "Pulse is creeping up. Play the backbeat a shade later than feels right.",
    ])
      expect(PART_TIMED.test(s), s).toBe(false);
    for (const s of [
      "Edge of rushing. Lean back into the seat and ride the click.",
      "You're rushing. Sit back into the beat.",
      "You're landing behind the click. Lean into the next beat.",
      "A little behind — lean forward, you're close.",
      "That's the groove. Sit in it.",
      "Eyes closed. Keep going.",
      "Sit up straight and unclench your jaw before the next run.",
      "Stay flat — no climbing yet.",
    ])
      expect(POSTURE.test(s), s).toBe(true);
    for (const s of [
      "You're sitting late — start the stroke a fraction sooner.",
      "Push the tempo down five BPM until you can sit ON the click.",
      "{bpmLow} BPM is new. Stay at this tempo until both parts sit together.",
      "Still early. Count the in-betweens and land each note right on the click.",
      "Set up, settle in, then start playing whenever.",
    ])
      expect(POSTURE.test(s), s).toBe(false);
    for (const s of ["You've slowed since the start; a break might help.", "You seem tired.", "Sounds like you're getting tired."])
      expect(FEEL_GUESS.test(s), s).toBe(true);
    for (const s of ["Sounds like you're rushing a little.", "Five-plus minutes in. What's next?"])
      expect(FEEL_GUESS.test(s), s).toBe(false);
  });

  // Leg tc4's edges: where each new check stops.
  it("catches a stroke quality, a judged ramp, a guessed cause, a pocket check-in, an outside comparison, a drum told to move", () => {
    const yes = (re: RegExp, ss: string[]) => { for (const s of ss) expect(re.test(s), s).toBe(true); };
    const no = (re: RegExp, ss: string[]) => { for (const s of ss) expect(re.test(s), s).toBe(false); };
    yes(STROKE_QUALITY, [
      "Pick attack is even. Yes.",
      "Held 120–129 BPM clean. The pick attack's settled.",
      "Stick attack's heavy. Lift earlier.",
      "Touch is clean again.",
      "Down-up alternation is steady at 120–129 BPM.",
      "The pick's catching — ease the pressure.",
      "The strum's getting caught.",
      "Ramp from 80 complete — picking clean.",
      "Ramp from 80 complete — pattern stayed.",
    ]);
    no(STROKE_QUALITY, [
      "You're landing the beats but the pick attack is light — try a firmer stroke.",
      "Every strum landing. Yes.",
      "Mute the strings and pick down-up to the click for a bar.",
      "Clean again.",
      "Drop the BPM a touch.",
    ]);
    yes(RAMP_JUDGED, ["Solid climb.", "Good ramp from 80 on the keys.", "You held it to 120 BPM.", "Strumming held through the climb."]);
    no(RAMP_JUDGED, ["Ramp done: 80 to 120.", "You reached 120 BPM. Ramp from 80 done.", "You drove it from 80 on the kit."]);
    yes(LOW_CONF_CAUSE, [
      "Cymbals are bleeding into everything.",
      "Mic's catching some noise, but you're playing fine.",
      "My read on the audio is fuzzy. You sound on the beat though.",
      "Lower signal clarity for the last half-minute.",
      "Pedal is smearing the attacks.",
      "The low end is hard to read.",
      "The room is crowding your signal.",
      "Detection confidence has been lower for the last 30s.",
    ]);
    no(LOW_CONF_CAUSE, [
      "Only a few of your notes have matched the click so far. Keep playing.",
      "Not many notes have matched the click. If this keeps up, check the input level.",
      "My timing read is still settling. Take the numbers loosely.",
      "Few notes matched so far. Check that the input meter moves when you play.",
    ]);
    yes(CHECK_IN_CLAIM, [
      "You've been deep in it. Anything you want to focus on next?",
      "Five-plus minutes locked in.",
      "Pocket's been steady.",
      "Solid run going.",
      "You've been holding it down.",
      "Nothing to call out yet.",
      "Five minutes in, nothing to flag.",
      "Tell me what you're working on and I'll watch for it.",
      "Want me to call out picking, rhythm, or both?",
      "Strumming? Chord changes? Tell me where to listen.",
      "Long groove going — pick a target and I'll lean into it.",
      "Five minutes since my last tip.",
    ]);
    no(CHECK_IN_CLAIM, [
      "Five-plus minutes in. What are you working on next?",
      "Long groove going. Keep it, or try another tempo.",
      "Quiet from me for a while. Anything you want feedback on?",
      "Been at it a while. Keep going, or take a short break.",
      "Long stretch with the guitar — riff, chords, something specific?",
    ]);
    yes(SESSION_COMPARE, [
      "Best run yet today.",
      "Tightest stretch yet.",
      "Best timing of the session right here.",
      "Held this tempo clean — new ceiling.",
      "120 BPM feels easy now. That's progress.",
      "That's the new floor.",
      "New baseline.",
      "Accuracy's back. Keep this feel.",
      "Faster than last time.",
    ]);
    no(SESSION_COMPARE, [
      "Longest run of hits this session.",
      "New session best — locked in.",
      "Three clean beats in a row. Keep this feel.",
      "Held this tempo clean for a minute.",
      "Next session, start here.",
    ]);
    yes(DRUM_INSTRUCT, [
      "Sitting behind the click. Bring the kick up to meet it.",
      "The groove is leaning late — lift the hat back onto the beat.",
      "Play the snare where you think it is, not after.",
      "Push the hi-hat ahead.",
      "Sticks are leading.",
    ]);
    no(DRUM_INSTRUCT, [
      "Pause the kit. Play just the kick with the click for a bar, then bring in the rest.",
      "Hits are leading. Hold them back, and let the metronome arrive first.",
      "Bring each hit up to meet it.",
    ]);
    yes(FILL_CLAIM, ["Grid tracking dropped — stop the fill, find the pulse."]);
    no(FILL_CLAIM, ["Lost the grid there. Intentional fill, or drifting off the click?"]);
  });

  it("lets by the honest sentences the tc3 review named", () => {
    expect(HAND_BODY.test("Play the piece hands separately first, then together.")).toBe(false);
    expect(HAND_BODY.test("Hands together now, at the same tempo.")).toBe(false);
    expect(HAND_BODY.test("Your left hand is rushing.")).toBe(true);
    expect(HAND_BODY.test("Both hands are dragging.")).toBe(true);
    // The fatigue / break slot: a general habit with minutes, the owner's own example.
    for (const s of ["Many players take a break every 20 minutes or so.", "A short break now and then keeps practice fresh."]) {
      expect(FATIGUE_DETECT.test(s), s).toBe(false);
      expect(BODY_WORD.test(s), s).toBe(false);
      expect(BODY_STATE.test(s) || HAND_BODY.test(s) || POSTURE.test(s) || FEEL_GUESS.test(s), s).toBe(false);
    }
    for (const s of ["After 20 minutes your timing slips. Take a break.", "Twenty minutes in. Rest a moment.", "You've been playing for a while."])
      expect(FATIGUE_DETECT.test(s), s).toBe(true);
    expect(BODY_WORD.test("Come back fresh.")).toBe(true);
  });
});
