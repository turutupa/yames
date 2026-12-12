/**
 * P2: deleting a feature together with its strings has to fail.
 *
 * `i18n.coverage.test.ts` says every key has a call site, and
 * `i18n.locales.test.ts` says fifteen languages hold the same keys. Both are
 * right, and both pass when a feature and all of its strings leave in the same
 * commit, because then nothing disagrees. Every user-visible string is a key, so
 * the keys are the most complete inventory of the product there is. This freezes
 * them: a key that disappears fails here until somebody says so, below, by name.
 *
 * Adding strings needs nothing. To protect a new one as well, run
 *
 *   UPDATE_PARITY_MANIFEST=1 npx vitest run src/test/parity/localeKeys.test.ts
 *
 * which only ever adds to the snapshot.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const LOCALES = path.resolve(process.cwd(), "src/locales");
const SNAPSHOT = path.resolve(process.cwd(), "src/test/parity/locale-keys.en.json");

/**
 * Keys taken out on purpose, each one a decision somebody made. Keep the reason
 * in the commit. A key listed here must really be gone, so this cannot go stale.
 */
const DELIBERATELY_REMOVED: readonly string[] = [
  // Ask answers typed questions without a model since the help set and search
  // (leg c2cb, DESIGN 5.5): "typed questions need a model" went, and the empty
  // text, the plain statement and the footer moved to help.json (`help.ui.*`).
  "ask.empty.noModel",
  "ask.empty.phone",
  "ask.reply.noModel",
  "ask.reply.phone",
  "ask.footer.model",
  "ask.footer.local",
  "ask.footer.phone",
  // Today's line (c1b2a, DESIGN 6.1) absorbs "Where you left off": its last
  // number moved into the line's "back" sentence, and "Today starts slower"
  // (said whatever the plan did) went.
  "session.today.leftOff",
  "session.today.leftOffValue.even",
  "session.today.leftOffValue.heard",
  "session.today.leftOffValue.accents",
  "session.today.leftOffValue.notes",
  "session.today.leftOffPlain",
  // Today's header says the plain fact, "Last Session: 12 days ago", in place
  // of "Welcome back. It has been 12 days" (owner, the 1k questions, item 4):
  // the new key counts with i18next's plurals, so the old one went.
  "session.today.leadBack",
  // Grading is a choice, not a switch (owner, 2026-11-18). Played ungraded
  // on purpose, the ready screen says nothing about the input ("Not graded:
  // grading is off in Settings." is gone), and the bar's chip is the quiet
  // "Not graded · Grade me", so "Grading off" / "Turn on grading" went with it.
  "session.ungraded.readyOff",
  "session.input.gradingOff",
  "session.input.turnOnGrading",
  // W3 leads with the Session's keys under "In a Session" (2026-11-17); the
  // old "Keyboard" heading over the tools' keys has nothing left to head.
  "onboarding.handsFree.keyboard.title",
  // The learning pages' polish (UX audit, 2026-11-17). Today's "Running: …"
  // line is gone (TODAY-6); "No mic yet? Set up input" is the header's input
  // chip now (TODAY-10, `shell` transport.setUpInput); "Go to step N" is
  // "Continue · Step N" (PATH-4); Progress lost its one headline chart for a
  // card per Path (PROG-1) and its one-line empty state for a real one (PROG-2).
  "session.today.running",
  "session.today.noMic",
  "session.today.setUpInput",
  "session.paths.openStep",
  "session.progress.empty",
  "session.progress.cleanTempo",
  "session.progress.bpmOn",
  "session.progress.chartLabel",
  "session.progress.noClean",
  "session.progress.exercises",
  // The Session's result polish (UX audit SES-2 to SES-4, 2026-11-18). "The
  // bar is 85%" is the ✓/✗ bar chip beside the number now; the paragraph
  // saying the notes could not be heard is one honest clause in the coach's
  // line plus a "Right notes: not checked" row; "Again, 80 BPM" is "Go again,
  // 80 BPM", the same words as the big button.
  "session.result.barIs",
  "session.result.barIsCount",
  "session.result.unmeasuredNotes",
  "session.result.againSame",
  // The wizard catches up with the app (2026-11-18). W3's Session card shows
  // pause, restart, view and Escape now, with faster and slower on one row;
  // its two folded "Getting around" and "In the tools" cards are one quiet
  // line. W7's coach row is "Coach model" (Settings' word) with the tier's
  // name, not "Practice coach: On".
  "onboarding.handsFree.session.faster",
  "onboarding.handsFree.session.slower",
  "onboarding.handsFree.nav.title",
  "onboarding.handsFree.tools.title",
  "onboarding.ready.rows.coach",
  "onboarding.ready.coachOn",
  // The wizard's rework (fw-wizard, 2026-11-28; the owner: "All screens are
  // too busy"). "Sound & look" left the wizard (the theme is on the first
  // screen, the click sound is a default), "You're ready" stopped recapping
  // every setting and lost the stale notification note, and "Where do you
  // start?" asks its one question as the subtitle, with the Paths by track.
  "onboarding.ready.alwaysOnTop",
  "onboarding.ready.asNow",
  "onboarding.ready.coachTiming",
  "onboarding.ready.controlFootswitch",
  "onboarding.ready.controlKeyboard",
  "onboarding.ready.grading.ask",
  "onboarding.ready.grading.off",
  "onboarding.ready.grading.on",
  "onboarding.ready.inputNone",
  "onboarding.ready.instrumentNone",
  "onboarding.ready.notificationNote",
  "onboarding.ready.rows.control",
  "onboarding.ready.rows.grading",
  "onboarding.ready.rows.input",
  "onboarding.ready.rows.instrument",
  "onboarding.ready.rows.path",
  "onboarding.ready.rows.sound",
  "onboarding.ready.rows.theme",
  "onboarding.ready.subtitle",
  "onboarding.ready.subtitleNext",
  "onboarding.soundLook.current",
  "onboarding.soundLook.moreThemes",
  "onboarding.soundLook.soundHeading",
  "onboarding.soundLook.subtitle",
  "onboarding.soundLook.subtitleTouch",
  "onboarding.soundLook.themeHeading",
  "onboarding.soundLook.title",
  "onboarding.start.goalOptional",
  "onboarding.start.goalQuestion",
  "onboarding.start.pathHeading",
  "onboarding.start.subtitle",
  "onboarding.start.subtitleNext",
  // The neck's numbers are fingers everywhere (acceptance pass 4, P1-1,
  // 2026-11-18): "next" no longer says "then 8, 7", frets the player read as
  // fingers. It says "next" alone.
  "session.practice.then",
  // Read by nothing since Today became the front door (card #23, 2026-11-18):
  // the "Here for the tools?" offer and its two buttons went with the tools
  // door on the rail, and the Session says what grading needs on its big
  // button (`session.input.turnOnAndStart`), not in a line of its own.
  // `session.today.leadFirst` stays: W7's first-session card reads it.
  "session.today.needsInput",
  "session.today.toolsOffer",
  "session.today.toolsOfferOpen",
  "session.today.toolsOfferAlways",
  // Ask is the coach panel (leg c2a1, DESIGN 7): its close button, its text
  // box and its Send are Ask's own (`ask.close`, `ask.placeholder`,
  // `ask.send`); the old card's collapse, chat placeholder and send went.
  "coachCard.collapse",
  "coachCard.askPlaceholder",
  "coachCard.send",
  // The coach's note (DESIGN 4.2, leg c1b1, 2026-11-20): the result's list of
  // other checks and its own bar strip are one note now, with the strip inside
  // it and one fact line under it (`session.note.fact.*`, `session.note.strip.*`).
  // The "Bar by bar" title and each cell's spoken label stay.
  "session.result.notesNotChecked",
  "session.result.barsHeld",
  "session.result.barsHeld_other",
  "session.result.barsMet",
  "session.result.legatoAll",
  "session.result.legatoSome",
  "session.result.bendsAll",
  "session.result.bendsSomeFlat",
  "session.result.vibratoHeard",
  // No Start button (DESIGN 7, leg c2a2, 2026-11-20). "Coach listens when you
  // press play" was never how the code worked (Play never turned the input
  // on); the slot is the Listen switch now (`transport.listen`), in every
  // tool, the drill's "stays quiet mid-step" with it.
  "transport.coachOnPlay",
  "transport.coachQuiet",
  // With it, the panel's Start and End, its Feed and History tabs and its
  // empty state ("Press Start at the top of this panel…") went (DESIGN 7):
  // the tools' coach is Listen, a line and a note under the stage, and the
  // History is Progress → Tool runs (`session.progress.toolRuns`). The feed's
  // "Segment" label and its spinner's "Coach is preparing to speak" went with
  // the feed renderer; Ask's "Ask | Tools coach" sections with the section.
  "coachCard.end",
  "coachCard.start",
  "coachCard.feed",
  "coachCard.history",
  "coachCard.emptyTitle",
  "coachCard.emptyHint",
  "coachReport.segment",
  "coachReport.thinkingAria",
  "ask.sections.ask",
  "ask.sections.tools",
  // The wizard's coach step asks one thing (leg c6a, DESIGN 8): "Should the
  // coach also answer in its own words?". Its Off card is "Off" now
  // (`onboarding.coach.off`), the report line under "what it does" went with
  // the old coach session, and "Try the listening feature anyway" left the
  // step (judgement call 29: an input and eight beats, a microphone push in
  // the coach's step; W5 runs before it on every run, so it had no other home).
  "onboarding.coach.what2",
  "onboarding.coach.timing.title",
  "onboarding.coach.timing.desc",
  "onboarding.coach.tryListening.label",
  "onboarding.coach.tryListening.hint",
  // Leg c3c: Ask no longer calls the old free chat, so "No answer came back this
  // time." has no turn to end; and the model writes words of its own in English
  // only, so the non-English lines that promised them went.
  "ask.reply.nothing",
  "help.ui.empty.searchLoading",
  "help.ui.empty.searchModel",
  "help.ui.reply.searchLocal",
  // The app's own words carry one label in Ask (e2e finding 16, leg e2fb):
  // a refusal and "That one is yours" said "The app" while a help answer said
  // "Worked out by the app". Both read `coachBlocks.source.app` now.
  "coachTools.source.app",
  // No streak anywhere (e2e finding 7, owner 2026-11-22, as DESIGN says): the
  // recap's "Streak 1 day" went, and Progress's "Day streak" card is "Takes"
  // (`session.progress.statTakes`). A count a missed day resets is not a fact
  // of the playing.
  "session.recap.statStreakLabel",
  "session.recap.statStreak",
  "session.recap.statStreak_other",
  "session.progress.statStreak",
  // The 3D neck is an opt-in since w3-neck (2026-12-09): the Appearance row is
  // "Realistic neck: Off / On", and "Auto" (the 3D neck by default) went.
  "settings.appearance.neck3dModes.auto",
  // W3's footswitch card said "Outside a Session, a tap plays and stops the
  // tools." under the gestures, the second half of the step's own subtitle
  // ("…and it still plays and stops the tools"). Said once now (w3-polish,
  // 2026-12-09): the feature stays, the repeat went.
  "onboarding.handsFree.pedal.tools",
  // Ready's button has one label for a new and a returning player, "Go to my
  // Session" (w3-polish mocks, panel 2026-12-10): it says where it goes, not
  // which Session it is, so "My next Session" went.
  "onboarding.ready.startNext",
  // A phone's tool bar names the tool ("Metronome", "Drill") where it said
  // "Unsaved", a warning about nothing (w3-polish ph-toolname, 2026-12-10).
  "presets.unsaved",
  // The Notebook's goal block repeated its kicker as a question line ("What
  // you're working toward" / "What are you working toward?"); the kicker
  // stays (w3-polish nb-heading).
  "notebook.ui.goalQuestion",
  // Jam's band header said "drums alone until you ask", wrong whenever Bass or
  // Keys was on; the lanes' switches say who plays (w3-polish jam-band).
  "jam.band.lead",
  // About after a failed install said "Check failed", which was untrue: the
  // install failed. It says "The update did not work" (settings.about.betaFailed,
  // the Android row's words) with the Install again (w3-polish2 #15).
  "settings.about.failed",
];

function englishKeys(): string[] {
  const merged: Record<string, unknown> = {};
  for (const f of fs.readdirSync(path.join(LOCALES, "en"))) {
    Object.assign(merged, JSON.parse(fs.readFileSync(path.join(LOCALES, "en", f), "utf8")));
  }
  const walk = (o: Record<string, unknown>, prefix = ""): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      v !== null && typeof v === "object"
        ? walk(v as Record<string, unknown>, `${prefix}${k}.`)
        : [`${prefix}${k}`],
    );
  return walk(merged).sort();
}

const now = englishKeys();

if (process.env.UPDATE_PARITY_MANIFEST === "1") {
  const held: string[] = fs.existsSync(SNAPSHOT)
    ? (JSON.parse(fs.readFileSync(SNAPSHOT, "utf8")) as string[])
    : [];
  const merged = [...new Set([...held, ...now])].sort();
  fs.writeFileSync(SNAPSHOT, `${JSON.stringify(merged, null, 0).replace(/","/g, '",\n"')}\n`);
}

const frozen = JSON.parse(fs.readFileSync(SNAPSHOT, "utf8")) as string[];

describe("the English strings", () => {
  it("is comparing something: a silent zero here would pass everything", () => {
    expect(frozen.length).toBeGreaterThan(1900);
    expect(now.length).toBeGreaterThan(1900);
  });

  it("has lost none of them", () => {
    const present = new Set(now);
    const allowed = new Set(DELIBERATELY_REMOVED);
    const lost = frozen.filter((k) => !present.has(k) && !allowed.has(k));
    expect(lost, "these strings left, and a feature probably left with them").toEqual([]);
  });

  it("names no removal that has not happened", () => {
    const present = new Set(now);
    expect(DELIBERATELY_REMOVED.filter((k) => present.has(k))).toEqual([]);
  });
});
