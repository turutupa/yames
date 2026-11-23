# Leg router (session 15): offer the Ask helper in English

The owner's word, 2026-11-22 23:45 PT (OWNER-UPDATES): set `ROUTER_ARTIFACT`'s URL to the
published file and `ROUTER_OFFERED` true for `en` only (23:35: English only; de, fr, zh-CN
measured and unoffered). Name on screen "Ask helper". Its own revertable commit.

## The pin, checked before the switch

`src-tauri/src/models.rs` at bac25048: file name `yames-router-1.7b-q8_0.gguf`, 1,834,426,208
bytes, SHA-256 `ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d`. All three equal
the owner's entry character by character. Nothing in the pin changed.

## Commit 1, the switch (fe7d31db)

- `ROUTER_URL` = `https://github.com/turutupa/yames/releases/download/router-1.7b-cv1/yames-router-1.7b-q8_0.gguf`,
  `ROUTER_ARTIFACT.artifact.url = ROUTER_URL`, `ROUTER_OFFERED = true`.
- `ROUTER_LANGS = ["en"]` (comment: de, fr, zh-CN passed and are unoffered by the owner's word).
- Tests: the "ships off" asserts now say "offered, English only"; every not-offered test kept
  (parameter-driven in Rust; language-driven in TS). German asserted to behave as Off for Ask
  (`askModelTurn.router.test.ts`, every router state) and to not load the router
  (`coachLoader.test.ts`).
- Revert: `git revert fe7d31db` puts back "not offered" (and the four-language list, dark).

## The real download check (job `coach-router-dlcheck`, DGX, 2026-11-22 23:59 to 00:00 PST)

Script `/tmp/coach-router/download-check.sh`, into `~/scratch/yames-router-dl/` (not the app's
folders). Redirect chain: `HTTP/2 302` to `release-assets.githubusercontent.com`, then `HTTP/2 200`,
`content-length: 1834426208`, `application/octet-stream`. 54 s for the file.

    size: 1834426208 (pin 1834426208)
    sha256: ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d (pin ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d)
    DOWNLOAD-CHECK PASS

## The app's own downloader and the redirect

`fetch_router_in` -> `curl_fetch` runs the system `curl` with `-L` (follows redirects), `-C -`
(resumes a part), `--retry 3`, `--speed-time 60 --speed-limit 10240`, no host allow-list. It is
a child process, not the webview: Tauri's CSP and capabilities do not apply to it. The stock tiers
(Hugging Face, also a redirect to another host) use the same path. No `--fail`: an error page
would be written into the part, and the size and SHA-256 check before the rename refuses it.

A Rust test of the app's own downloader against the real URL, skipped unless
`YAMES_TEST_ROUTER_DOWNLOAD` is set: `models::router_tests::the_published_router_downloads_and_checks_with_the_app_s_own_downloader`
(writes into a folder of its own under the temp dir).

Run once through the queue inside `coach-router-gates1` (`YAMES_TEST_ROUTER_DOWNLOAD=1`):
`... the_published_router_downloads_and_checks_with_the_app_s_own_downloader ... ok` (over 60 s:
the real 1.8 GB through `curl -L`, the size, the SHA-256, the marker, `router_status_in` on disk).

## What the offered state needed (each its own commit, each with a test seen failing first)

1. **458bcdc4, the selector in a language it is not offered in.** With `ROUTER_LANGS = ["en"]`, a
   German, French or Chinese player would have seen a fourth row "Works with requests in English
   only, not in the language this app is set to, so it is not offered here." The selector now
   draws the row only in English, or when something of the helper is already here (chosen, on
   disk, a kept or running download): then that line, greyed, no press but Cancel for a kept
   part. Settings lists it (for Remove) only when its folder has bytes, as before. Tests:
   `routerRowShown` cases; the selector in de (menu text unchanged when Rust offers it) and es;
   `coach-router.spec.ts` in de, es, zh-TW, ru. Seen failing with the rule disabled (job
   `coach-router-failcheck`: the two selector tests ×).
2. **7e53c932, the startup language race (HANDOFF-S12 item 6).** A chosen helper resident while
   the language is not English (loaded before the stored language was read, or the player
   switched) held 1.8 GB that nothing asks. The loader unloads it; it stays chosen; the row reads
   "Downloaded, not loaded: not used in this language"; it loads again in English. Test in
   `coachLoader.test.ts`; seen failing with the rule disabled (`coach-router-failcheck2`).
3. **029bc9a5**, the third placeholder-era Rust assert (`the_router_is_not_a_brain_tier...`)
   failed with the switch on (`coach-router-gates1`); it now holds either way of the switch.

## The walk (English; German in brackets)

- Offered, not downloaded: "Ask helper · Qwen3 1.7B · 1.8 GB", "Not downloaded", "Only helps Ask
  pick an answer for what you type. It writes nothing: tips and notes stay rule-made.", "Works
  with requests in English.", Download. [de: no row; Ask as with Off.]
- Downloading: "Downloading… 0.7 of 1.8 GB", Pause, Cancel; then "Checking the download against
  its published checksum… N%". Cancel: "Cancelled. What had downloaded was removed."
- Quit halfway: the part stays (`-C -`); next start "Paused at X of 1.8 GB. Resume carries on
  from there." Resume, Cancel. Nothing is loadable until the check passes and the marker is
  written (`router_on_disk_in`).
- Wrong hash: the part is removed; "The downloaded file didn't match its published checksum, so
  it was removed. Nothing you already had was changed." Try again.
- Network down mid-way: "The download stopped: curl exited with status exit status: N" (the
  stock tiers' wording, raw; the part is kept and Try again resumes). Left as the stock rows are.
- No room: "Not downloaded. Needs X, Y free", no Download; mid-way "Not enough room: ...".
- Loading (or waiting, warming) while a question is asked: Ask answers from its rules, as with
  no helper (after review M2; it used to say "The model is still getting ready."). Ready: Ask's choice step goes to the helper (tools and cards only: it writes
  nothing); tips, notes and reports stay rule-made. Memory line: "Takes at least 1.8 GB of this
  computer's N GB of memory" (the helper is loaded alone, in place of Standard / Studio).
- Off: unloaded, Ask as with Off. Load fails: "Couldn't load (reason). Choose it to try again";
  Ask from its rules.
- The wizard's download during the helper's: refused with "The Ask helper is downloading. One
  download at a time: this one can start when it finishes." The other order: the helper's row
  shows no Download while a stock download runs (no line says why: LOW, left).
- Phone: "Not on this device" (as the stock rows), never downloadable or loadable; in other
  languages no row.
- CPU backend: before a choice turn is measured, `asksUseModel` says no on `cpu` (as for the
  stock models), so a loaded helper on a CPU-only backend is not asked: the row says "Loaded and
  ready". Same as the stock tiers; left.

## Pictures

`/tmp/coach-router/shots/router-<state>-<width>.png` (job `coach-router-layout`). Read:
`router-notDownloaded-1440.png` (the menu: Off ticked, Standard and Studio "Not downloaded" with
Download, then "Ask helper · Qwen3 1.7B · 1.8 GB", "Not downloaded", the what-line, "Works with
requests in English.", Download; inside the menu, nothing cut), `router-not-here-de-700.png`
(German, on disk: "Fragen-Helfer · Qwen3 1.7B · 1,8 GB", greyed, "Heruntergeladen, nicht
geladen", the English-only line).

## For TEST-TOMORROW (the orchestrator's top section)

How to switch it on: open Ask (C), press the coach model button at its foot, "Ask helper · Qwen3
1.7B · 1.8 GB" → Download (a 1.8 GB download from the app's GitHub release; checked against its
SHA-256 before it is used), then press the row to choose it. It loads alone, in place of Standard
or Studio. What changes: typed questions in Ask are matched to a tool or a card by the helper
instead of the word search; it writes nothing, so tips, notes and reports stay rule-made. English
only: in another language there is no row and Ask works as before. Revert: `git revert 29381192`
(a helper already downloaded keeps its 1.8 GB until "Remove models").

## The reads, and the switch as its own last commit (00:30 to 00:50)

First read (`/tmp/coach-orch/s15/router-review.md`): MERGE AFTER 1, 2.
- **M1**: `git revert fe7d31db` alone was neither clean nor green (later tests assumed de
  unoffered). Fixed: every router test now pins the list itself (`__setRouterLangsForTests` or
  an explicit list; Rust reads the switch); 7f50b145 puts the router back to dark and is gated
  on its own (job `coach-router-gates-dark2`: tsc, 13 vitest files 331 passed, build, test:rust
  1325 passed 0 failed, `cargo check --features coach-llm`); **29381192 is THE SWITCH**, the last
  code commit: the three values plus the two tests that pin them. `git revert 29381192` gives the
  dark commit's tree exactly. fe7d31db stays in history (the first switch-on, superseded).
- **M2**: with the helper chosen in English and waiting (a whole Take), loading or warming,
  Ask said "The model is still getting ready. Ask again in a moment." Fixed (e86cfe8d): only a
  ready helper is a model turn; otherwise the rules answer, as with no helper. Test
  `askModelTurn.router.test.ts`, seen failing (job `coach-router-failcheck3`, 4 ×).
Second read of the fixes (`router-review2.md`): VERDICT: MERGE.

Gates on 29381192 (job `coach-router-gates-on`): tsc 0; 14 vitest files 334 passed; build 0;
test:rust 1326 passed 0 failed; `cargo check --features coach-llm` 0. Layout:
`coach-router-layout2`, coach-router + coach-model + coach-settings specs, 49 passed (the de
layout case moved to the unit tests: 50 before).

Left (LOW): curl has no `--fail` (an error page is caught by the size and hash check, after a
wasted transfer); a curl child is not stopped when the app quits (older than this leg); the raw
"curl exited with status ..." reason (the stock rows' wording); no reason shown for the missing
Download while a stock download runs; a CPU-only backend never asks the helper (as the stock
tiers); two comments (`askModelTurn.ts:5-6`, `askTyped.ts:140`) and one unreachable test branch;
"no row in German" is covered by unit tests, not the layout suite; after a revert, a downloaded
helper's 1.8 GB stays on disk, listed nowhere, until "Remove models". HANDOFF-S12 item 6's stale
router event after a webview reload and the warm-up held over 5 s stay as they were.

## LOCALES-UNREAD

(none: no locale key was added or changed)
