# w3-polish: player-eye friction audit, what's left (2026-12-10)

The screens outside the Take were walked as an intermediate guitarist would, at
1440×900 and 412×915, in Ember and Ivory (pictures:
`~/projects/fw-shots/w3-polish/before/`). Two auditors (desktop, phone) checked
each finding in the code. What was small and safe was fixed this wave (see
`w3-polish.md`); this file is the rest, ranked by what a player feels most.
Nothing here adds content. "Copy ×15" means one string in each of the 15 locales.

## Needs your decision (each is small once decided)

1. **One word for "Today plans from this Path".** A Path page shows a
   "SUBSCRIBED" chip, an "Unsubscribe" button and an "In my daily mix" switch
   together; Today says "Paths: My daily mix"; elsewhere it is "follow up to 4
   Paths", "Add it to your Paths too?" and "Practise only this today". A player
   cannot tell subscribed from in-the-mix. Proposal: one verb everywhere ("Add
   to my Paths" / "Remove from my Paths"), drop the chip. Copy ×15 (S). Merging
   Subscribe and the mix switch into one control is the real fix (L, touches
   mix state). `PathsView.tsx:701-735`, `session.json:551-558, 588-589, 602-606`.
2. **The input chip outside a Session.** On Today, Paths and Progress the top
   bar says "Input off" with a crossed mic, which reads as a fault; it is the
   door to input setup. The designer's "Set up input" was dropped because the
   chip also shows for a player whose input works (the stream is simply closed
   until a Session opens it). Choose: hide the chip on those pages when a
   device is configured, or show a neutral readout (the device's name).
   `MainHeader.tsx:615-627`, `MainWindow.tsx:2730`.
3. **A Path page's biggest button only opens the Step page.** "Start · Step 1"
   / "Continue · Step 1" goes to the Step, where "Play this" is the real start:
   a misleading verb and an extra tap. The designer proposed "Open Step 1"
   (mock: `mocks/ph-path-start-*`); it was held back because it reverses your
   PATH-4 decision ("Go to step N" became "Continue · Step N"). Either the
   label changes (copy ×15, S) or the button starts the Session (M, start flow).
4. **"Find my edge", "Push the tempo", "Test out".** One action has two names
   (the Step page's button "Find my edge"; the Today row's role "PUSH THE
   TEMPO"), and "Test out" does not say it skips the Step. Proposal: "Push the
   tempo" in both places; "Skip this Step: test me". Copy ×15 (S).
   `session.json:117, 369, 376, 378, 557`.
5. **"Step" means two things.** A Path has Steps; Drill says "Step 6 · Bar
   3/8" and "16 steps · 128 bars"; a Setlist has "4 steps". Proposal: Drill
   says "Tempo 6 of 16", Setlist says "parts" (Today already says "3 PARTS").
   About 30 keys ×15 (M). `drill.json:4, 37`, `setlist.json`.
6. **Today's coach shorthand.** "Easy, under your clean 70." and "The next one
   in On the beat." (a Step title pasted in unmarked). Proposals: "…under your
   clean tempo of 70" and "Next in “On the beat”". Held back because
   `TodayView.test.tsx:155-160` pins both from your screenshot ("no BPM in a
   row's reason"). Copy ×15 (S).
7. **The phone's bottom bar changes shape inside a tool or Settings.** Two
   unlabelled icons (Library, Zen) join after a divider and the five tabs
   squeeze (Settings moves from x≈366 to 276), which breaks thumb memory.
   Library is also the only way to saved setlists, jams and songs on a phone.
   Proposal: five fixed tabs; Library and Zen move to the tool's top bar or its
   "…" menu (M). `MobileTabBar.tsx:123-181`.
8. **An exercise you added has no way off Today.** The "YOUR EXERCISE" row has
   no Remove; its note says "take one off in My exercises", which is at the
   bottom of Paths with no link. The removal exists (`chosenToday.ts`); wire
   the existing "Remove from today" button to it (M). `TodayView.tsx:577-585`.
9. **Hands-free step: only when a footswitch or gamepad is connected?** (card
   #162's open question.) The step is now four keys and one footswitch row, so
   it costs a player about five seconds; showing it only with a device
   connected would drop it for most players. Your call.

## Small, safe, not done this wave

10. **The tools' own switches fail 3:1 too.** Settings' Off switches were
    fixed (3.64:1 at worst). Measured the same way, the jam chord-sheet
    switches (`.transport-switch`) read 1.47 to 1.78:1 and the Paths mix switch
    (`.session-mixswitch`) 1.39 to 1.85:1 in every theme. The same
    `--ui-control-edge` ring would fix both (S, CSS + the contrast spec).
11. **Settings → Practice coach explanation.** "A model on this computer may
    put the tools' Listen notes in its own words. A Session's notes and Ask's
    answers stay the app's own; Off keeps every note the app's." Hard to parse.
    Copy ×15 (S). `settings.json:60`. On the phone the same section shows the
    heading "SUGGESTIONS" over a row labelled "Suggestions".
12. **Metronome and Drill control names.** "Group starts" (accent option);
    Drill's "Zigzag" mode beside a separate "Up and down" toggle. Copy ×15 (S).
    `metronome.json:32`, `drill.json:13, 26`.
13. **Progress week card.** The heading "No clean tempo moved that week, over 4
    Sessions." is hard to parse, and the unlabelled tiles under it are all-time
    numbers next to a "That week" line. An "All time" kicker is one new key.
14. **Songs on a phone says "Drop the file anywhere on this screen".** One
    phone string ×15 (S). `songs.json:59`.
15. **After a failed INSTALL, Settings → About reads "Check failed".** Not
    true (the check worked). Show "Install" again there and retire the string
    (S; rewrites two assertions in `AboutSection.test.tsx`).
16. **The BETA pill is a hard-coded amber** (`#f59e0b`, about 2:1 on an Ivory
    card). `settings.css:53-55`; use `--btn-tint-ink` in light themes (S).
17. **"Metronome" ellipsizes in the phone header at 360 px** (whole from 390
    up; the full name is in `title`). Fitting it needs the right-hand chips to
    give room, or a 15 px name with a 34 px save box at ≤374 px, which the
    designer judged too tight to hold across fonts and locales.
18. **Only one Settings switch says `role="switch"`** (the beta one); the other
    eleven read to a screen reader as an "On"/"Off" button (S).
19. **German: "Diese Woche" for "That week"** in the Progress week footer
    (`de/companion.json`, older than this wave).
20. **Swap on a phone is a bare ⇄ glyph** below 440 px (hidden on purpose); a
    musician can read it as a repeat sign.
21. **Jam's Bass lane clips its note chips at the slider** ("E" cut), also in
    the before picture.
22. **Ivory: several Settings buttons take text-primary ink instead of the
    tonal ink** (`.input-test-btn`, `.midi-refresh-btn`, `.hotkey-defaults-btn`,
    `.coach-download-btn`; cause `global.css:~208`, the light-theme `button:not(…)`
    rule out-specifies them). Worst is the coach's "Remove": dark ink on its
    dark accent fill. The update buttons were fixed the same way this wave (S).
23. **Coach step, both models on disk and Studio staged:** Standard's
    "Recommended" badge loses its "already downloaded" reason (cosmetic).

## For other legs

- **scale:** at 2560 px wide, Today (and Today with Ask) shows the browser's
  page colour (#ffffff in Ivory, #121212 in Ember) instead of the theme's page;
  correct at 1440. The w3-scale shots show it too.
  The Settings section rail sits at the window's far edge at 2560, about 600 px
  from the content; the designer's mock anchors it 48 px right of the column
  above 1700 px (`mocks/settings-rail-practice-2560-*`). It needs `measure()` in
  `SettingsTimeline.tsx` and `chrome.css:667` flipped, and depends on the
  column width this leg owns.
  Songs' top bar in Ivory cuts the title to "Practice pie…" (the serif face).

## Screens that are fine

Today in all its states (one solid primary; every row says why it is there),
the no-Paths state, the Paths list, the Progress empty state, Jam, Settings
General, Appearance, Devices, Tools, Songs and About. Ivory follows the theme
everywhere that was looked at.
