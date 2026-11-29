# fw-wizard: the first run, reworked (one idea per screen), and a fresh install opens in Ember

Branch `fw-wizard` from `fixwave2` 8bc010ba, worktree `../yames-fw-wizard`. Leg of the fix wave, 2026-11-28
(Personal board card #146). Presentation only: no change to the curriculum, the Paths, which Path an answer
recommends, or the planner. Nothing here is merged by this leg.

## What the owner said

On a fresh Android install: "This is a bad welcome wizard, it should also show some other theme on first load".
Then, with screenshots of "Where do you start?" and "You're ready" (in `fw-shots/wizard/owner/`): "All screens are
too busy, wizard needs entire rework at least on phone".

## What a player sees now

- **A phone asks four things, one per screen:** the welcome (with the look), the guitar, where to start, then
  "You're ready". It was six screens (welcome, guitar, start, input, sound and look, ready).
- **A computer:** welcome, guitar, start, input (and "hear it work"), coach, footswitch, ready. "Sound & look" is gone
  on both.
- **First load:** a fresh install opens in **Ember**, before the wizard is drawn.
- **Welcome:** the Yames mark (the Y tile, in the theme's accent and ink), the two buttons, and six theme swatches
  under them. The theme in use is ringed and named ("Theme: Ember"); a tap repaints the whole app at once and
  persists it. "More themes in Settings" is a link. A theme in use that is not one of the six is shown first.
  On a phone the button reads "Set me up" (no minutes promised: the run is four short screens).
- **Where do you start?** One line says the question and that it is optional ("Pick what you want most, or press
  Next to start where most players do"). Four answers in one column, each naming the Path(s) it starts; the chosen
  one has the accent border, a tint and a filled check. "Choose a Path yourself" opens every Path grouped by track
  (Foundations, How harmony works, Technique, Styles), as pills. Under them, one card: the Path, why, "Level in
  <Path>" (the chosen Level filled with the accent) and where that Level starts. No Skip on this step: with no
  answer, Next starts Rhythm Foundations, which is also what a skip left.
- **You're ready:** one line ("Your first Session is waiting on Today."), the first Session (its Path and Level as
  the subtitle, each Step's name over its role on its own line, a Step that comes back named by its role the second
  time), "Go to Today", and "Show me around" as a link. No recap of instrument, sound, theme, grading, input, coach,
  footswitch or always-on-top: Back walks to the steps that set them, and Settings has them all.
- **Notifications:** the note on the phone's Ready step is gone. It was stale: the phone has not asked on the first
  Play for a while; `YamesMobilePlugin.kt` asks after the click was needed in the background, at a calm moment, and
  the system's own prompt explains it there.
- **Grading on a phone** is no longer asked in the wizard. It stays unset, which is "ask": the first Session asks
  whether to grade, and asks for the microphone then.
- **Headings** inside steps (the Level, the tracks) are words in the theme's heading face, not letter-spaced
  capitals.

## The default theme, and why Ember

The mark is an orange-gradient tile with a near-black Y. Of the thirteen themes:

- **Ember** (burnt orange `#ff7a3c` on warm brown-black, Barlow Condensed over Outfit) is the mark's own colours and
  reads as designed at 360 px. Chosen.
- **Obsidian** (amber on black) is close in colour, but its display face is a letter-spaced monospace: that is the
  heavy "You're ready" in the owner's screenshot.
- **Aurora**, **Velvet**, **Neon** are cold (cyan, violet) and say nothing of the mark. **Prism**, **Ivory** and
  the other light themes are paper; a first screen in a light theme on a phone at night is a flashbang, and none is
  orange.

## Existing players keep their theme

How the store records it: `theme` in `settings.json`; the backend's default is Mono (`state.rs`), `lib.rs` restores
a stored value over it, and `persist_state` writes every key (theme included) on any settings command. So an absent
key means Mono, and a stored "mono" can be a default written by any command.

The rule (`firstRunTheme`, `useOnboarding.ts`): only first-run case 1 (no onboarding version and no prior use: no
chosen instrument, no saved session, no preset), only when the stored theme is absent or Mono, and only once
(`onboarding.firstRunTheme` is stamped). The backend default is unchanged, so absent still means Mono for anybody
who has run Yames before. Case 2 (an existing player meeting the wizard schema) and case 3 (a stamped store) never
touch the theme. A player who quit an earlier first run mid-wizard on an older build, with no prior use, is case 1
and does get Ember (accepted: they never chose Mono).

The theme is painted at once (`applyTheme`) and then written through `set_theme`. What is left: the main window is
shown by `app_ready` at mount, so the first frames (before the store has been read) are the backend's Mono. Removing
those needs the decision in Rust (an empty store restores as Ember in memory, unpersisted); see the follow-up.

## Review panel (opus, medium effort; owner's screenshots, before/after at 360 and 1280 in Ember, Mono, Ivory)

- **Designer: ship with fixes.** Busyness 1-5, before -> after, phone: welcome 2 -> 3, instrument 2 -> 2, start
  5 -> 3.5, input 5 -> gone, sound and look 5 -> gone, ready 5 -> 2. Fixed: the Level's chosen state (now filled),
  the swatch ring (now the theme's ink, which shows in Mono), the duplicate "One note a click" rows on Ready, the
  Path list's toggle cut under the footer at 360 px (now directly under the answers), the result card trimmed (the
  Level's own description line is gone). Not taken: dropping the Paths under each answer (the guitarist found them
  the most useful line), removing Back on Ready, a check on W1's default card (the owner's wiz1 rule: no card is
  checked that the player did not press), cutting the tagline and version footer, desktop's coach and footswitch
  steps (follow-up).
- **Intermediate guitarist: good with fixes.** Fixed: "Level in <Path>" always (it read as "my level at the
  guitar"), the Skip beside Next on the start step, the cut toggle, the duplicate rows. Not taken: renaming "Go to
  Today" and "Just give me the click" (strings used elsewhere; owner's call), a line about grading on Ready (the
  first Session asks).
- **Tech: approve with fixes.** Fixed: the theme painted at once rather than after the backend's round trip, the
  Path list opening when a re-run's progress arrives late, a `.catch` on the swatch tap, a machine test that jumped to
  the removed step id. Noted: the case-1 player from an older build (above).

The fixes were re-read by the same three reviewers:

- **Designer: ship.** Busyness now welcome 3, start 3, ready 2. Optional: drop the why line above the Level (kept:
  it says why this Path), the Ivory swatches' dark discs (each swatch is its theme's own page colour, by design).
- **Guitarist: good to go.** Optional: a few px under the result card at 360 px (done: 8 px), the two button names
  (the owner's call, card #162).
- **Tech: approve.** Nits done in the last commit: the Level's description, left only as a `title`, is gone with its
  dead CSS; a backend that refuses the first-load theme leaves the page in its theme and the stamp unwritten, so the
  next launch tries again (test, mutation-checked).

## Commits

1. `f3efd2f9` feat(wizard): the rework and the first-load theme.
2. `fc20506f` fix(wizard): the panel's fixes.
3. the last commit: the tech re-read's nits and the 8 px.

Every behaviour change has a test that fails without it (mutation-checked by reverting each fix locally): the
first-load rule and its stamp (`useOnboarding.test.ts`), W0's swatches, focus and persistence, W7's single line and
repeated rows (`OnboardingWizard.test.tsx`), the phone's four steps and Ready (`mobileComposition.test.tsx`), the
start step's lead, answers, track list, late progress and no Skip (`StartStep.test.tsx`).

## Gates (through the queue, on the last commit's code)

- `tsc --noEmit`: clean.
- Full vitest: 575 files passed, 1 skipped; 54802 tests passed, 20 skipped.
- Layout: `wizard-shots` (new: every step, phone 360 and desktop 1280, Ember/Mono/Ivory, fresh install opens in
  Ember, nothing cut), `firstrun`, `settings`, `phone-header`, `phone-learning`, `phone-tabs`, `phone-transport`,
  `theme-faces`, `themes-polish-shots` (skipped without `THEME_SHOTS_OUT`, as always), `tour`, `paths-prereq`,
  `coach-settings`: 435 passed, 143 skipped, 0 failed.
- No vitest snapshot or Playwright golden covers these screens; the pictures are in `fw-shots/wizard/`.
- Locales: every new or moved string in all 15 locales, listed in `plans/coach/LOCALES-UNREAD.md`; removed keys in
  `DELIBERATELY_REMOVED` (`src/test/parity/localeKeys.test.ts`); the new store key in `manifest.json`.

## Pictures

`/home/dgx-personal/projects/fw-shots/wizard/`: `owner/` (the owner's two), `before/` and `after/` (each step,
`phone-*` at 360 and `desktop-*` at 1280, in ember, mono and ivory; `*-welcome-fresh-*` is a fresh install),
`review/` (the strips the panel read).

## Left for the owner

- The first frames of a fresh install are still Mono until the store is read (card #161: decide it in Rust; needs
  the settings-store reviewer).
- Desktop's Coach and Footswitch steps are still the busiest screens; "Go to Today" and "Just give me the click"
  could be clearer (card #162, ideas).
- Not checked on a real phone: the pictures are the phone build in Chromium at 360 px.
