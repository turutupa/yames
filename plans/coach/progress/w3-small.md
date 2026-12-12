# w3-small (wave 3, 2026-12-09): five small fixes from the Personal board

Branch `w3-small` (from `wave3`), plus one commit on `publish-local`. Nothing pushed or merged.

| Card | Commit | Verdict | Test that fails without it |
|---|---|---|---|
| #165 | `fe2f685ce7` on **publish-local** (yames-publish) | FIXED | `src/beta/buildApkPublish.test.ts`: runs build-apk-publish.sh against a stand-in build with a stale APK in gradle's outputs; "no signed APK found" without the fix |
| #155 | `f2deab1abe` | FIXED | `src/beta/betaFeedGuard.test.ts` (6 of 10 fail without) |
| #161 | `6b6b04fdf0` | FIXED, reviewed (opus) | `src/themes.firstFrame.test.tsx`, `src/App.firstFrame*.test.tsx`, `useOnboarding.test.ts`, Rust `state::first_run_theme_tests` |
| #163 | `624ab330b2` | FIXED | layout `tour.spec.ts` "under the phone's top bar" (fails without, passes with) |
| #156 | `0b722fb93b` | FIXED, reviewed (opus), designer-first | `src/settings/updateChannel*.test.tsx`, `useAndroidBetaUpdate.test.ts`, Rust `update_channel::tests` |

## What each does
- **#165** build-apk-publish.sh removes `src-tauri/gen/android/app/build/outputs/apk` before the build: gradle leaves an up-to-date APK older than the run's overlay and build-android-local.sh's `find -newer` rejected it.
- **#155** beta.yml reads the live `latest.json` and `android-beta.json` (scripts/ci/beta-live-feed.sh; a failed read is fatal, no more `|| true`) in `prepare` (before any build) and again in `publish`, and refuses a version not strictly above both by semver (`beta-feed.mjs newer`). CI's `1.3.0-beta.N` is below the local `1.3.1-beta.24`, so CI beta runs now stop until the base version moves. `mergeLatest` keeps the `windows-aarch64*` entries from an older live feed when the run does not build them, with a `::warning::`. Not triggered.
- **#161** Rust starts an empty settings.json in Ember and marks it (`onboarding.freshStore`); useMetronome paints no placeholder (Mono) theme before the backend answers; App shows the hidden window once the theme is painted (max 1 s). Existing player with an empty store + sessions → put back on Mono.
- **#163** Tour: a target under the phone's sticky bar is scrolled to just under it (`coveredTop`, by hand: `scrollIntoView` "nearest" moved a tall target 2 px).
- **#156** Settings → About → Updates, "Get beta updates": desktop check/install through Rust `update_check`/`update_install` with the endpoint chosen and a strict semver comparator (never a downgrade). Off by default on stable, on on beta. Android: only the test build has the switch (no stable Android feed, said in the note); off shows "Update checks are off". Mocks: `/home/dgx-personal/projects/fw-shots/small/mocks/png/v3`, built-vs-mock: `fw-shots/small/built/compare`.

## Gates (job queue)
tsc clean; full vitest 54832 passed, the 7 failures were the IPC/parity surface (fixed: handler list, manifest) and one `useSessionRun.chosen` test that passed on rerun; `cargo test --lib` 1481/1482, the one failure `timing::restart_within_session_does_not_drop_post_resume_beats` is sleep-based and passed 3/3 alone (machine load ~190); layout settings + tour + phone-* 274 passed; mobile bundle gate clean for the store build and the beta build.

## Shared files touched
MainWindow.tsx, SettingsView.tsx, AboutSection.tsx, App.tsx, useMetronome.ts, themes.ts, useOnboarding.ts, Tour.tsx, ipc.ts, src-tauri/src/lib.rs, state.rs, Cargo.toml/lock (semver, desktop deps), chrome.css, global.css, settings.css, 15 `settings.json` locales, parity manifest.json, shots/mockIpc.ts, scripts/beta-feed.mjs, scripts/check-mobile-bundle.mjs, .github/workflows/beta.yml. No audio callback or engine change.

## For the owner / relay
- #155: the kept `windows-aarch64` entry points at the older ARM64 installer under a newer feed version, so an ARM64 PC would be offered (and reinstall) that older build until publish-beta-local.sh republishes ARM64. Kept because the brief asked; the alternative is dropping it (ARM64 gets no update). A re-run of a publish whose feed already went up to this version is now refused (equal is refused).
- #155: the beta.yml/publish-beta-local `--config` updater endpoint no longer decides the desktop channel (the app does since #156); comments there still say it does.
- #156 follow-ups from the panel (app-wide, not done): the off switch's outline is 2:1 contrast everywhere in Settings; "Checking…" sits far from the switch at 2560.
- `checkForUpdate` still swallows errors (a failed manual check reads "up to date"), as before.
