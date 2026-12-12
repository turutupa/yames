# w3-zoomfix: the desktop zoom on macOS 10.15 and on Windows WebView2 (card #178, 2026-12-10)

Branch `w3-zoomfix` (from `wave3` 68a6f0fe, which has w3-scale's zoom).

## 1. macOS 10.15: the webview zoom call crashes there (FIXED)

**The risk, confirmed by reading the source** (not run on a 10.15 Mac; none here):
- `uiZoom.ts` zooms through `invoke("plugin:webview|set_webview_zoom")` (`setWebviewZoom`, `src/ipc.ts`), which
  is Tauri 2.10.3's `Webview::set_zoom` -> wry 0.54.4 `InnerWebView::zoom`
  (`wry-0.54.4/src/wkwebview/mod.rs:933`): `self.webview.setPageZoom(scale_factor)`, with only a comment
  "Available: macOS 11+, iOS 14+". No `respondsToSelector:` and no OS check.
- `setPageZoom:` is macOS 11+. On 10.15 the WKWebView does not know the selector: an Objective-C
  "unrecognized selector" exception on the main thread, which Rust cannot catch: the app aborts.
- It is the only zoom path in wry's WKWebView code (no zoom hotkeys are turned on: no `zoomHotkeysEnabled`
  in `tauri.conf.json`). The minimum is still `"minimumSystemVersion": "10.15"`; **not changed** (owner decision).

**The fix** (commit 37ed1d32):
- Rust `src-tauri/src/ui_zoom.rs`: command `ui_zoom_supported`. On macOS it reads the Darwin release from
  `uname` (kernel 20 = macOS 11; the kernel number, because macOS 11 reports "10.16" to apps built with an old
  SDK); anything unreadable is "no". Windows and Linux: yes. Registered in `lib.rs` (3 lines).
- `uiZoom.ts`: `zoomSupport()` asks once. **Every webview zoom call waits for a plain `true` first** (inside
  `applyZoom`, the one place that calls `setWebviewZoom`), so neither start-up nor a key pressed before the
  answer can reach the webview. When the answer is no: `setUiZoom` does nothing, the keys and Ctrl+wheel are
  not taken (left to the page), and Settings > Appearance shows "Zoom needs macOS 11 or later." instead of the
  control (`AppearanceSettingsSection.tsx`, `ZoomSetting`; new key `settings.appearance.zoomNeedsMacos11` in
  all 15 locales). A failed or odd answer is no.
- Chosen over a CSS-zoom fallback: uiZoom.ts's own header explains why CSS zoom does not work here (vw/vh and
  media queries do not follow), so the small, safe move is "off, and say why".
- The macOS branch (`uname`) was type-checked with `cargo check` for x86_64- and aarch64-apple-darwin in a
  scratch crate (not linked; no macOS SDK here).

**Tests (each fails without the guard; checked by reverting the guard in uiZoom.ts: 2 fail):**
- `src/settings/uiZoom.test.ts` "a Mac older than macOS 11": no webview call from start-up, Settings, the
  keys or the wheel; a zoom chosen before the answer never reaches the webview; a failed/odd answer is no;
  asked once.
- `AppearanceSettingsSection.zoom.test.tsx`: the note instead of the radiogroup.
- `tests/layout/zoom.spec.ts` "on a Mac older than macOS 11" (Chromium, `?zoomUnsupported=1`): the note,
  no radiogroup, Ctrl/⌘+= and Ctrl+wheel make no webview call and no toast.
- `src-tauri/src/ui_zoom.rs`: Darwin 19.x (10.15) no, 20.x+ yes, unreadable no, non-macOS yes.
- Parity manifest: `ui_zoom_supported` / `uiZoomSupported` recorded as additions (3b8eb6ed).

## Gates (DGX, jobq low)
- tsc: OK. vitest: 54908 passed, the only failure was the parity manifest's "added on purpose" (recorded in
  3b8eb6ed; surface.test.ts then 247/247). Zoom-related files: 424/424.
- cargo test --lib --no-default-features: 1486 passed, 0 failed (ui_zoom 4/4).
- playwright tests/layout/zoom.spec.ts + scale.spec.ts: 28/28.

## 2. Windows WebView2 (RTX)
- Submitted through the queue as dgx-delgado (branch fetched into ~dgx-delgado/yames-coach-build as
  `w3-zoomfix`): `gates-rtx.sh w3-zoomfix --no-node zoom scale`. `coach-rtx-37ed1d32-sync` PASS (2 s).
  `coach-rtx-37ed1d32-layout` was **still queued after an hour**: the dispatcher holds Yames behind another
  project's RTX job (#8410 needs 16 GB of 12; then #9349). Not cancelled, not reordered. Read it with
  `sudo -n -u dgx-delgado bash /home/dgx-delgado/yames-coach-build/plans/coach/tools/rtx/gates-rtx.sh --summary 37ed1d32`.
- **What that gate can prove, even when it passes:** the layout harness is Playwright's headless Chromium
  on Windows ARM64, with the mocked IPC, where "zoom" is CSS `zoom` on the root (`mockIpc.ts`). It proves
  the Settings row, the keys/wheel handling and the page's layout at the scaled sizes on Windows fonts. It
  does **not** run WebView2, Tauri's `set_webview_zoom`, WebView2's `SetZoomFactor`, or the 3D neck's
  devicePixelRatio under a real zoom.
- **What is known about WebView2 from source:** wry 0.54.4 `webview2/mod.rs` zooms with
  `ICoreWebView2Controller::SetZoomFactor` (a supported API on every WebView2 runtime), and WebView2's zoom
  is Edge's page zoom: CSS viewport and devicePixelRatio follow it. Not observed in a running app here.
- **The owner's manual check** (installed beta, Windows): Ctrl +, Ctrl −, Ctrl 0 and Ctrl+wheel each step
  the whole window and show the toast; open a Session at 67% and at 150% and check the 3D neck is sharp
  (not blurry, not pixelated) and fills its slot; Settings > Appearance > Zoom shows the same step.

## Shared files touched
`src-tauri/src/lib.rs` (mod + handler, 4 lines), `src/ipc.ts` (+`uiZoomSupported`),
`src/containers/settings/AppearanceSettingsSection.tsx` (+`ZoomSetting`), all 15
`src/locales/*/settings.json` (one key), `src/test/mocks.ts` (default `ui_zoom_supported: true`),
`src/shots/mockIpc.ts` (`?zoomUnsupported`), `src/test/parity/manifest.json`,
`src/containers/settings/AppearanceSettingsSection.test.tsx` (its ipc mock). No audio callback or engine line.
