# c3d3j: the router branch's UI findings (session 12, 2026-11-22)

Branch `coach-c3d3j` from `coach-c3d3b` ba844500. No Rust. `ROUTER_OFFERED` false throughout.
Findings from `/tmp/coach-orch/s11/c3d3g-review.md`.

## Done

- **M1** (a stock download pressed in the wizard / confirm dialog while the Ask helper downloads was
  dropped silently). Chosen: disable with the reason, plus a said refusal as the safety net.
  - Wizard (`CoachStep.tsx`, `WizardCoachEnv.routerDownloading?`, passed by `MainWindow.tsx`):
    Standard / Studio cards that would need a download are disabled and read "The Ask helper is
    downloading. One download at a time: this one can start when it finishes."; Next is disabled
    while such a tier is staged (nothing set, nothing started); Off and Skip go on; a tier
    complete on disk stays offered.
  - Confirm dialog (`CoachDownloadConfirmDialog`, reads the loader's snapshot): Download disabled,
    the same sentence under the cards; "Use" stays.
  - Hook (`useCoachDownload.handleStartDownload`): a refused press closes the dialog
    (`setPendingDownloadTier(null)`) and sets `downloadRefused`; `MainWindow` shows the bottom bar
    with the sentence as it is (`DownloadErrorBar` `message` prop, not "Download failed: ..."),
    cleared on dismiss, on any started download and when the router's download ends.
- **L3**: `withRouterState` maps "No model downloaded" to `statusRouterChosen` ("Ask helper chosen,
  not loaded — tips, notes and reports stay rule-made") when the helper is chosen and on disk, and to
  `statusNoCoachModel` ("No coach model downloaded — the coach uses short written tips. The Ask helper
  is on disk, not chosen") when on disk and not chosen. `withRouterTiers` hides the tiers line under
  the helper's loading / chosen line. "Update" and "Download voices" read "Downloading…" only for a
  stock download (`stockDownloading`), with the busy sentence as their `title` during the helper's.
  The capabilities refetch also follows `model.router?.state` (with the router chosen `model.state`
  stays "off").
- **L4**: `coachModel.router.what` "pick an answer", fifteen locales; the two router-row assertions.
- **L1**: `coachLoader` keeps a router generation floor (`routerDownloadEventCurrent`), raised on
  every router Download press and to the number Rust returns; the hook drops router events below it.
- Strings: 3 new keys + 1 changed, fourteen locales by sonnet translators, each language second-read
  by a sonnet reader given only the English and the translation; their fixes applied
  (`/tmp/coach-c3d3j/i18n-brief.md`, `reader-brief.md`, `fixes.md`). fr's `what` keeps its existing
  elliptical "Aide seulement Demander à…" (mirrors the English "Only helps Ask…"; pre-existing).

- **Item 5** (handoff s11, "left by the legs"): the router chosen in an app language outside its
  four is not loaded (`routerLangHere()` in `reconcile`); a stock model resident then is unloaded as
  with Off; it stays chosen and loads on a language change into one of the four
  (`i18n.on("languageChanged")`, acting only while the router is chosen). A router already
  resident is not unloaded by a language change (nothing loads it again).

## Gates (DGX queue, all on 2ed5b238)

- `coach-c3d3j-tsc3`: tsc clean.
- `coach-c3d3j-vitest1`: 13 files, 207 tests pass (coachStatus, useCoachDownload router + brainTier,
  coachLoader, CoachStep, CoachDownloadStatus, CoachSettingsSection router/tiers/groups,
  CoachModelSelector.router, i18n.coverage, i18n.locales, routerPin).
- `coach-c3d3j-vitest2`: 11 files, 409 tests pass (coachLoader with item 5, the Ask router/H1 tests,
  AskPanel, settings surfaces with language changes).
- `coach-c3d3j-layout1`: coach-router, coach-model, coach-settings, firstrun: 79 passed; pictures in
  `/tmp/coach-c3d3j/shots/` (router-*-<w>.png with "pick an answer"; coach-wizard-*, coach-settings-*
  as today's, router not offered).
- `coach-c3d3j-layout2`: settings: 17 passed.

## The read (`/tmp/coach-orch/s12/c3d3j-review.md`, VERDICT: MERGE) and its fixes

- 1 (LOW) pt-BR, ru, pl, vi `busy` said the held download "will start": now "can start".
- 2 (LOW) de `tiersRouter` "die passende Antwort" → "eine Antwort".
- 3 (LOW) the router row's state line read "Loads when the app is idle" where item 5 never loads
  it: `routerStateText` says `coachModel.router.notLoadedHere` ("Downloaded, not loaded: not used in
  this language") for a waiting row outside its languages; fifteen locales, second-read (nl, ru fixed;
  pl's "niewczytany" kept: participles with "nie" are written together).
- N2 the L1 comment now says what a reload does; N3 the dialog's note only where a Download is held
  back for it; N4 the refusal bar only while the router's download runs; N5 Settings' Standard and
  Studio tooltips give the reason during it.
- N1 (startup language race: the gate may open before the stored language lands, and a router
  loaded under "en" then stays resident) left: likely-ordered, and a router resident is by design
  not unloaded on a language change.
- Gates after the fixes: `coach-c3d3j-tsc4` clean; `coach-c3d3j-vitest3` 16 files, 307 tests pass;
  `coach-c3d3j-layout3` coach-router, coach-model, coach-settings, firstrun, settings: 96 passed.

## Open

- No picture of M1's screens: the shot harness offers the router only to the selector's row
  (`src/shots/routerRow.ts`), not to the loader the wizard and dialog read; the vitest tests hold them.
- Settings' Update / Download voices give the reason as a `title` (hover) only; the buttons are
  disabled with their own words.
