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

## LOCALES-UNREAD

(none yet)
