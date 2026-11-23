# The journeys on Windows (ARM64): a plan, not run

Nothing here has been run on a Windows machine. It says how the journeys
(`tests/e2e/journeys`, README "Journeys") could drive the installed Windows
ARM64 build on the owner's RTX PC, what that would show on its desktop, and
what it would need.

## What drives the app

- **`tauri-driver` on Windows** speaks the same W3C WebDriver the journeys'
  small client (`lib/webdriver.mjs`) speaks, and hands it to Microsoft's
  **`msedgedriver.exe`**, which drives the app's WebView2 (Tauri's own WebDriver
  docs, v2.tauri.app/develop/tests/webdriver). Nothing in `lib/webdriver.mjs`
  or the journeys' steps is Linux-specific except the store path and the
  environment (below).
- **ARM64 builds.** Microsoft publishes `edgedriver_arm64.zip` for every Edge
  release (msedgedriver.microsoft.com, "Windows ARM64"); its version must match
  the **WebView2 runtime** on the PC (the Evergreen runtime follows Edge; read
  it from the registry, `HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}` `pv`,
  or from `msedge.exe --version`). `tauri-driver` is a Rust crate:
  `cargo install tauri-driver --locked` builds it for
  `aarch64-pc-windows-msvc` with the toolchain the RTX already has (the coach's
  RTX builds use it). Pass the driver with `tauri-driver --native-driver C:\yt-coach\e2e\msedgedriver.exe`.
- **The app** is the installed build (`C:\Program Files\Yames\yames.exe` or
  wherever the NSIS installer put it), or a `--no-bundle` build from
  `scripts/build-windows-arm64.ps1`; `--app <path>` takes either.

## What replaces the Linux pieces

| Linux (lib/env.mjs) | Windows |
|---|---|
| A temp `HOME` / `XDG_*` profile | Tauri keeps the store under `%APPDATA%\com.yames.metronome` (and `%LOCALAPPDATA%` for caches). WebView2 data under `%LOCALAPPDATA%\com.yames.metronome\EBWebView`. A clean profile means pointing `APPDATA`/`LOCALAPPDATA` at a temp folder for the app's process (tauri-driver passes its environment on), or a separate Windows user. **Never the owner's own `%APPDATA%\com.yames.metronome`**: the journeys seed and change settings. |
| Xvfb, a display of its own | None. WebView2 needs a real desktop session: the app's window **appears on the PC's desktop** (see below). A second Windows user's session (RDP to localhost, or a disconnected session) would keep it off the owner's screen, at the cost of setting that user up once. |
| A private D-Bus | Not needed. |
| A private PipeWire with two null sinks (`yames_out`, `guitar`) | A virtual audio cable pair: the app's output to cable A, the guitarist plays into cable B, which the app takes as its input. Candidates: VB-Audio's VB-CABLE (check its ARM64 driver before anything), or a WASAPI loopback of a virtual output. Installing a driver changes the PC: the owner's say-so first. Without one, only the journeys that need no input (below). |
| `pacat` / `parec` for the guitarist | The same player code with its two streams moved to WASAPI (a small Node addon, or `ffmpeg -f dshow` / `-f wasapi`) on the cable pair. |
| `node:sqlite` on `practice.db` | The same, at the Windows path. |

## Which journeys work with no audio input

- **No input needed:** `new-player` (the wizard with "No, just the click and the
  visuals", or "Skip, I'll set this up later" on the input step; the Hear it
  work step skipped), `ask-off` (all of Ask on Today, Paths and the Metronome;
  its Session part with grading off: "Just play"), `ask-model` (the selector,
  loading, the questions: and on the RTX the advice card really shows, because
  the build is Vulkan, not the DGX's CPU build), `settings-notebook`,
  `songs-jam`'s Jam half (finisher, Today's rows, Remove and Undo),
  `looks-languages` with grading off.
- **Need the virtual input:** `practice-day` (graded Takes, the coach's notes
  after them, the loop), `tools`' Listen runs and Tool runs, `songs-jam`'s song
  attempt, `new-player`'s input meter and Hear it work.
- A `--no-input` switch for the runner would set `session.grading: "off"` and
  make each graded step say "skipped: no input" instead of failing.

## What it would show on that PC's desktop

A visible Yames window (800 x 900, or 1280 x 960 for the journeys that resize
it) that opens, clicks through screens by itself and closes, several times per
journey (each relaunch is a new window), for about 45 minutes for the whole
suite. It would take focus when it opens. **The owner's rule: nothing opens on
that desktop without their say-so.** So it runs only at a time the owner names,
through the queue with the lock `rtx-ui` (the lock for anything that drives the
RTX's desktop), and never from `ssh rtx-visible`.

## The exact steps and files it would need

1. Owner's word on a time, and on installing a virtual audio cable (or not:
   then the no-input journeys only).
2. On the RTX, in the coach's own folder (`C:\yt-coach\e2e\`, never the owner's
   trees): `cargo install tauri-driver --locked --root C:\yt-coach\e2e`;
   `edgedriver_arm64.zip` of the WebView2 runtime's exact version, unzipped
   there; Node 22.5+ (for `node:sqlite`; the RTX's Node is used by the gates).
3. Code, in this branch, not written yet:
   - `tests/e2e/lib/env-windows.mjs`: the `Env` interface (`up`, `down`, `env`,
     `dirs`, `spawnLogged`) with a temp `APPDATA`/`LOCALAPPDATA`, no display,
     no bus, and the cable pair's device names instead of the null sinks;
     `appDataDir` returning the Windows store path.
   - `lib/player.mjs`: the two streams behind a small interface so a WASAPI
     pair can replace `pacat`/`parec`.
   - `journeys/run.mjs`: `--platform windows` choosing that env, `--native-driver`
     passed to `tauri-driver`, `--no-input`.
   - A wrapper `tests/e2e/journeys/rtx-journeys.ps1` (hidden PowerShell, as the
     other RTX scripts) that fetches this branch's commit into `C:\yt-coach\e2e\repo`,
     runs `node tests\e2e\journeys\run.mjs --no-build --app <installed exe>
     --out C:\yt-coach\e2e\reports`, and zips the reports for the DGX to pull.
4. Submit from the DGX: `job submit --name yames-e2e-rtx-journeys --env windows
   --lock rtx-ui --ram 4G --est 60m -- C:\yt-coach\e2e\repo\tests\e2e\journeys\rtx-journeys.ps1`,
   at the owner's time, then copy the reports back and run the look pass
   (`journeys/REVIEW.md`) on them as on Linux.
