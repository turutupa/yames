# w3-polish2, work package C (Settings): progress

Branch `w3-polish2-c`, from `w3-polish2` at 13a31efa. Spec: fw-shots/w3-polish2/mocks (DECISIONS.md, NOTES.md, PANEL-tech.md,
PANEL-guitarist.md). Built pictures: fw-shots/w3-polish2/after/ (the mocks' file names). Logs: fw-shots/w3-polish2/logs/c/.

## Verdicts

| Item | Verdict | Commit | The test that fails without the fix (checked by reverting it) |
|---|---|---|---|
| #180-22: Settings' tonal ink in light themes, the coach's Remove | FIXED | 6fa820bc | `tests/layout/settings-ink.spec.ts`: with chrome.css/settings.css at 6fa820bc^, 13 of 15 fail (Test, MIDI refresh, Reset ink in all 6 light themes; Removes + BETA in all 7 themes) |
| #180-16: BETA pill on --btn-tint / --btn-tint-ink | FIXED | 6fa820bc | the same spec's pill check (ink, fill, and AA contrast from rendered pixels), fails without |
| #180-15: About after a failed install | FIXED | f1a36c32 | `AboutSection.test.tsx` "after a failed install" (2 tests), fail with AboutSection.tsx at HEAD^ |
| extra 11: brainHint + "Nudges" | FIXED | f677e91e | `CoachSettingsSection.groups.test.tsx` "heads the unasked group Nudges", fails with en/settings.json reverted |
| extra 23: CoachStep "already downloaded" reason | FIXED | 7fbb970f | `CoachStep.test.tsx` "keeps the recommended tier's reason when another downloaded tier is chosen", fails without |
| S2: Settings rail next to the column at >=1700 | FIXED | a6da90dd | `settings.spec.ts` "the section index next to the column" at 1700/2000/2560 fail with chrome.css + SettingsTimeline.tsx at a6da90dd^ |
| extra 18: role="switch", aria-checked, aria-labelledby | FIXED | 1bf7e593 | `settingsSurface.test.tsx` "is a switch named by its row" (4), fail with General/Tools sections reverted |

### What changed
- **22.** chrome.css's Settings action rules for `.coach-download-btn`, `.input-test-btn`, `.hotkey-defaults-btn`, `.midi-refresh-btn` (and the
  midi size override, and the solid `.coach-download-btn` rule, so the order between them holds) carry a `:root ` prefix: 0,4,0 beats global.css's
  0,3,1 light-theme ink rule. global.css untouched. The `.toggle-btn` selectors in that list were NOT raised: at 0,4,0 the later tonal rule would
  have beaten `.toggle-group .toggle-btn.active` (also 0,4,0). The coach's Removes (each tier, the older copy, and "Remove models and voices",
  which got a `coach-remove-all` class) are tonal via one `:root … .coach-download-btn:is(.coach-tier-remove, .coach-remove-all):not(:disabled)`
  rule; they keep `.coach-download-btn` so settings.css's pair margin holds. Download (voices) is the one solid.
- **16.** settings.css `.experimental-badge`: `--btn-tint` fill, `--btn-tint-ink`, no border, padding 3px 8px. Type unchanged.
- **15.** AboutSection: "failed" shows the alert glyph + `settings.about.betaFailed` ("The update did not work"), the solid "v… available —
  Install" while `latestVersion` is known, "Check again" (tonal) when not. `settings.about.failed` deleted in 15 locales, in DELIBERATELY_REMOVED.
- **11.** `settings.coach.brainHint` and `settings.coach.groups.suggestions` ("Nudges") in 15 locales.
- **23.** CoachStep: the recommendation's reason is hidden only when `staged === recommendation.tier` (and that tier is already here).
- **S2.** `SettingsTimeline.measure()`: at `innerWidth >= 1700` sets `--stl-left = column right + 48px` and `data-anchored` on the rail;
  `railFits` also needs the ticks inside the window; `labelFits` measures the label on the tick's right. chrome.css `@media (min-width:1700px)`:
  `body .settings-timeline[data-anchored]{right:auto;left:var(--stl-left);align-items:flex-start}` and the tooltip on the right with
  `max-width: calc(100vw - var(--stl-left) - 40px)`. Below 1700 neither the attribute nor the rule applies, so 1440 and the phone are unchanged
  (the phone has no rail; a 1440 test pins `right: 18px`, not anchored, labels on the left).
- **18.** The 11 `setting-switch` buttons without a role (General ×2, Tools ×3, Songs, Widget, Support keep-takes, Recording session, Test
  inbox, OpenOnRow) get `role="switch"`, `aria-checked`, `aria-labelledby` (an id on the row's `<label>`); `aria-pressed` dropped. About's beta
  switch already had them (12 in all). settingsSurface.test queries them as switches.

## Files touched
Package files: AboutSection.tsx (+test), CoachSettingsSection.tsx (one class), CoachSettingsSection.groups.test.tsx, CoachStep.tsx (+test),
the switch rows (GeneralSettingsSection, ToolsSettingsSection, SongsSettingsSection, WidgetSettingsSection, SupportSection, RecordingSessionRow,
TestInboxRow), settingsSurface.test.tsx, settings.css, settings/*.json ×15, new tests/layout/settings-ink.spec.ts, new opt-in
tests/layout/polish2-c-shots.spec.ts (skipped unless YAMES_SHOT_DIR).

**Shared files, exact hunks (S2 and others):**
- `src/styles/chrome.css`: 339-357 and 382-405 (#22, the Settings action rules); **1456-1470 (S2, inside the existing `@media (min-width:1700px)`)**.
- `src/containers/settings/SettingsTimeline.tsx`: **113-160, inside `measure()` only (S2)**.
- `tests/layout/settings.spec.ts`: **88 (2560 added) and 131-189 (new S2 describe)**.
- `src/test/parity/localeKeys.test.ts`: 240-243 (DELIBERATELY_REMOVED, `settings.about.failed`). w3-neck also appends here: trivial conflict.
- `src/containers/session/OpenOnRow.tsx`: 26 and 31-33 (item 18, outside the settings folder; it is a Settings switch row).
- Not touched: global.css, settings-timeline.css, locale-keys.en.json, LOCALES-UNREAD.md.

## LOCALES-UNREAD rows (for the integrator)
| `settings:settings.about.failed` (removed) | f1a36c32 | w3-polish2 | "Check failed" (About, after a failed install; now settings.about.betaFailed) |
| `settings:settings.coach.brainHint` (changed) | f677e91e | w3-polish2 | "Standard and Studio put the tools' Listen notes in their own words, on this computer. A Session's notes and Ask's answers stay the same." (Settings → Practice coach → Coach model) |
| `settings:settings.coach.groups.suggestions` (changed) | f677e91e | w3-polish2 | "Nudges" (Settings → Practice coach, the group over Suggestions and Practice reminder) |

## Built screens against the mocks (after/ beside mocks/)
Taken: p180-settings-ink-devices-{1440,412}, p180-settings-ink-coach-{1440,412}, p180-about-failed-failed-{1440,2560}, s2-settings-rail-practice-{1440,2560},
each in Ember and Ivory. The changed elements match: Test / refresh / Reset / Remove tonal with the tonal ink in Ivory; Removes tonal in Ember;
the BETA pill a tint pill; "NUDGES"; the new hint; "The update did not work" with the glyph and the solid Install; at 2560 the rail ~48px right of
the column, ticks left, names right; at 1440 the rail where it was.

Deviations, deliberate:
- The mocks are cut down (only the changed rows). The built pictures show the real neighbouring rows: e.g. the coach card's Answers line,
  Voice group, and the existing "Remove models and voices" button (now tonal, as the decision says every Remove is). The mock's tier rows are
  boxed wells; the app's tier rows are plain lines: unchanged existing layout, not part of the decision.
- BETA pill type: the app's Settings pill is `600 12px` display (chrome.css 149); the mock drew `700 10px` body. NOTES says "10px/700 caps stay",
  meaning the type stays as it is, so only the colours changed.
- p180-settings-ink-coach-412: the phone's coach section has no Coach model row (no model on a phone), so the mock's model row and Removes have no
  phone counterpart; the phone picture shows BETA, Answers and NUDGES.
- p180-about-failed-failednoversion-*: not photographed. A failed install with no version known is reachable only in an edge (the feed switch
  clears the version but also resets the status), so the harness cannot put the app there without a hook; the unit test covers it
  ("with no version known, says so and offers Check again").

## Gates
- `npx tsc --noEmit`: clean.
- vitest: AboutSection (12), CoachSettingsSection.groups (9), CoachSettingsPhone, CoachNotebookGroup, CoachStep (35), settingsSurface (118),
  localeKeys + i18n.locales + i18n.coverage + i18n.jaPunctuation: green. All settings/*.test.tsx: green except
  `SupportSection.test.tsx` "Export my practice data" which also fails with SupportSection.tsx at its pre-WP-C version (not caused here; the export
  spy is never called in this environment).
- Layout (queue, job yames-w3-polish2-c-revert): settings-ink.spec + settings.spec 40/40 passed with the fixes; without them the failures above.
- polish2-c-shots (opt-in): 12/12.

## Left
- Nothing open in WP-C. The integrator appends the three LOCALES rows.
