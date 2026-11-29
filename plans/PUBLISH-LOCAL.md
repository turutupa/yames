# Publishing a test build from the DGX (and rolling it back)

`scripts/publish-beta-local.sh` publishes to the same place as `.github/workflows/beta.yml`: the
rolling GitHub pre-release tagged **`beta`**. Installed test builds read their feeds from
`releases/download/beta/<name>`, so they update from inside the app. The difference from CI is where
the builds come from:

- **Windows on ARM.** A native `aarch64` NSIS installer, built on the RTX by hidden jobq jobs
  (`plans/coach/tools/rtx/installer-rtx.sh`, as `dgx-delgado`, lock `coach-rtx-build`), then
  fetched back to the DGX by one more hidden job (`scp.exe -B` to `dgx:`).
- **Android.** The arm64 APK, built on the DGX by this checkout's `scripts/build-apk-publish.sh` as a
  low-priority jobq job (as `dgx-delgado`, in the worktree `~/projects/yames-publish-apk`), signed
  with the TEST key (the same certificate as every CI beta and the hand-installed relay builds, so
  each one updates the last). It runs the commit's own `scripts/build-android-local.sh` with the
  version given whole (`X.Y.Z-beta.N`, so `--base` applies to Android too) and a cargo target of its
  own (`~dgx-delgado/scratch/yames-target-publish-apk`); see "Android build" below.
- **Signing.** The updater signature is made **on the DGX** by a pinned private copy of the Tauri
  CLI's `signer sign` (`--setup-signer`, never `npx`), with the key in `~/secrets/tauri-updater.key`.
  The key never goes to the RTX.

## What it publishes

What CI publishes, plus one platform:

| | CI (`beta.yml`) | Local (`publish-beta-local.sh`) |
|---|---|---|
| Release | tag `beta`, pre-release, `--latest=false`, title `Yames test build X.Y.Z-beta.N` | the same |
| Version | minor after `tauri.conf.json`, `-beta.<run number>` | the same rule, with `-beta.<N you give>` |
| Windows | `Yames_<v>_x64-setup.exe` → `windows-x86_64[-nsis]` | `Yames_<v>_arm64-setup.exe` → `windows-aarch64[-nsis]` |
| Android | `Yames_<v>_aarch64.apk` + `android-beta.json` | the same files, the same checks (versionName, versionCode, `REQUEST_INSTALL_PACKAGES`, the test certificate) |
| Feeds | `latest.json` (`beta-feed.mjs latest`), `android-beta.json` (`beta-feed.mjs android`) | the same code, the same merge |
| Stale sweep | `beta-feed.mjs stale` | the same |

The tag is **`beta`**, not `v1.3.0-beta.N`. The installed betas' updater endpoint is
`releases/download/beta/latest.json` (from `beta-feed.mjs overlay`), so a release with any other tag
would never be read. The version is in the release title, the asset names and the feeds.

**One feed, one version.** `latest.json` has one `version`. When a local build is published, the
CI-built `windows-x86_64` entries of an older build leave the feed, as they would in a CI run that
skipped Windows. x64 testers keep what they have until an x64 build of a newer version is published.
The same goes the other way: a CI run drops `windows-aarch64`.

**Build numbers.** CI's N is its run number (8 on 2026-11-28); local builds have reached 23. A CI
run now would publish `beta.9`, which is older than `beta.23`. Installed betas would never take it, and
it would push `windows-aarch64` out of the feed. Before using CI again, make its N larger than the
last local one (for example, add an offset in `beta.yml`'s Version step). The local script refuses
to go backwards: N must be higher than both live feeds' N, or equal with `--republish`.

## Versions above the hand-installed builds (`--base`)

The Windows test installers built by hand (`build-windows-arm64.ps1` without `-BetaVersion`) are
`1.3.0-local.<stamp>`. Under semver, `beta` sorts below `local`, so a `1.3.0-beta.N` would never be
offered to them, and an NSIS install of one over them counts as a downgrade. `--base 1.3.1` publishes
`1.3.1-beta.N` instead, which sorts above every `1.3.0-*`. Every later build must keep `--base 1.3.1`
(or higher) with a higher N. The script compares the full version with the live feeds (semver, the way
the updater compares) and refuses to go backwards. Until the next stable release, betas are
`1.3.1-beta.N`. After stable 1.3.0, the default base becomes 1.4.0, which is higher again.

Those `-local` builds read the **stable** feed, because their endpoint is compiled in. They never
update from inside the app: the first beta goes on by hand, and only then does it update itself. A
later hand-built `-local` installer would take that PC off the beta channel again. Build test
installers as betas (`BETA_VERSION=` in `installer-rtx.sh`, or this script) from now on.

The APK is built as the same version. Its versionCode is `(X*10000 + Y*100 + Z)*10000 + N`
(`build.gradle.kts`, `betaVersionCode`): `1.3.1-beta.24` is `103010024`, above `1.3.0-beta.22`'s
`103000022`. The script refuses an APK whose code is not above both the live `android-beta.json`'s
and `APK_MIN_CODE` (default `103000022`, the highest build installed by hand), because Android only
takes a strictly higher code as an update.

## Android build

`scripts/build-apk-publish.sh` (run by the script, never by hand) does what
`~dgx-delgado/scratch/yames-android/build-apk.sh` does for the relay lanes, plus two things:

- **The version.** A copy of the commit's `build-android-local.sh` (in the worktree's ignored `build/`)
  has its `VERSION=` line replaced by `YAMES_BETA_VERSION`. It stops if that line is not found.
- **Tauri's generated files.** `tauri`'s build script writes
  `gen/android/app/src/main/java/com/yames/metronome/generated/TauriActivity.kt` and
  `app/proguard-tauri.pro` into the worktree. It has no `rerun-if-env-changed` for the project path,
  so a cargo target shared with another worktree never writes them into a new one, and
  `MainActivity.kt` fails with `Unresolved reference: TauriActivity` (2026-11-28). The publish worktree
  has its own target (the first build there is cold), and if the files are missing anyway, the
  builder removes tauri's `run-build-script` fingerprint so cargo runs it again. After the build it
  checks both files exist.

The script then checks the APK: versionName, versionCode, package, `REQUEST_INSTALL_PACKAGES`, the
test certificate, the beta bundle (`check-mobile-bundle.mjs --beta`), and the launcher icon
(`scripts/apk-icons-check.py`: every density of `mipmap/ic_launcher` and the adaptive icon's layers
have the commit's pixels; aapt2 renames the files and clears fully transparent pixels). It writes
`android-beta.json` (`{version, versionCode, url, sha256, size, notes}`, what `BetaUpdate.kt` reads;
under 64 KiB) and, after the upload, downloads both the feed and the APK again and compares the
sha-256.

## Publish

```sh
cd ~/projects/yames-publish            # any checkout with this script, its tools committed
scripts/publish-beta-local.sh --beta 24 --base 1.3.1 --commit fixwave2 --notes-file notes.txt --dry-run   # first
scripts/publish-beta-local.sh --beta 24 --base 1.3.1 --commit fixwave2 --notes-file notes.txt             # then
```

- `--commit` is what gets built. It must be on GitHub for a real publish, because the tag is moved to
  it. The build tools (installer flow, `build-windows-arm64.ps1`, `beta-feed.mjs`) are always this
  checkout's committed HEAD, so a commit from before the beta mode can be built.
- `--notes-file` defaults to the commit message, with trailers stripped.
- `--windows-file F` / `--apk F` take ready files and skip the build. `--no-windows` /
  `--no-android` leave that feed as it is.
- Once per machine: `scripts/publish-beta-local.sh --setup-signer`. This copies `@tauri-apps/cli` into
  `~/.local/share/yames-signer` (700, no ACL) with a SHA-256 manifest. The key is only ever given to
  that pinned copy, never through `npx` (node_modules under `~/projects` is writable by another
  account), and the signer runs with a cleaned environment.
- The work folder is `~/.yames-publish/<version>` (700, no ACL) and holds the backups. Only the work
  folder itself is chmod'ed; a `--work` whose parent another account can write is refused.
- `--dry-run` builds, signs, writes the feeds and checks everything, but writes nothing to GitHub. It
  prints each GitHub command it would run.
- The whole run takes about as long as the Android job: about an hour, or less with a warm cache.
  The Windows build takes 6 to 15 minutes on the RTX. Both run at once.

The order of the GitHub writes is chosen so that a failure at any point leaves the clients working:

1. **Backup** of the live release into `<work>/backup-<stamp>/`: `release.json` (title, body, tag
   commit, asset list) and every asset file.
2. The tag `beta` is moved to the commit with `PATCH git/refs` (never deleted: deleting a published
   release's tag turns it into a draft). Then `gh release edit --prerelease --latest=false`, or
   `create` if there is no release.
3. The installers are uploaded.
4. The feeds go up **last**. Until then, the feeds still name the old installers, which are still
   there.
5. Stale assets are removed.
6. A fresh `curl` of both feeds from the URLs the apps read. Each installer the feeds name is
   downloaded, compared by SHA-256 with what was signed, and its signature is checked against the
   pubkey in `tauri.conf.json` at the commit, the way `tauri-plugin-updater` checks it (minisign,
   BLAKE2b prehash, key id `2B85AC56CCEE2523`). `releases/latest` must still be what it was before
   the run.

If a step fails, the script names it and says what GitHub was left in. Re-run with the files it
names (`--windows-file`/`--apk` from `<work>/stage`). A live asset may only be re-uploaded with the
same bytes, so a rebuild of a version that is already up needs a new N (and one already live with
those bytes is not uploaded again). Once a feed is already at the
new version, add `--republish`. Just before the first write, the script reads the release again. If
anything changed while it built (a CI run, another publish), it stops and writes nothing.

Guards: the release must be a pre-release or the script will not touch it. No `beta.yml` run may be
queued or running. One publisher runs at a time (`~/.cache/yames-publish-beta.lock`). gh must be
logged in as `turutupa`. The key file must be ours and mode 600. Every GitHub write goes through one
function that refuses any target but `beta` unless `--stable` is given.

## Roll back

**Back to the previous build:**

```sh
scripts/publish-beta-local.sh --rollback ~/.yames-publish/1.3.1-beta.23/backup-<stamp> --dry-run
scripts/publish-beta-local.sh --rollback ~/.yames-publish/1.3.1-beta.23/backup-<stamp>
```

This restores the title, the body, the tag's commit, every asset and both feeds as they were, and
removes the assets the backup does not have. Each backup file is checked against the digest the
release had, and an asset already live with those bytes is not uploaded again. It refuses while a
`beta.yml` run is queued or running. **No installed app goes down a version.** A tester
already on the new build stays on it until a newer one is published. To get them off it, publish a
fixed build with a higher N.

**Take the beta channel down entirely:**

```sh
gh release delete beta -R turutupa/yames --cleanup-tag -y
```

Installed betas then find no feed. Their check fails quietly (`checkForUpdate` catches it) and they
keep running what they have. Stable users are unaffected either way: their endpoint is
`releases/latest/download/latest.json`, and a pre-release is never `latest`. The next publish, CI's
or local, creates the release again.

**By hand**, if the script is not available: download the backup's assets back up with
`gh release upload beta <files> --clobber`, installers first and `latest.json` /
`android-beta.json` last. Then `gh release edit beta --title ... --notes-file ...` and move the tag
with `gh api -X PATCH repos/turutupa/yames/git/refs/tags/beta -f sha=<old> -F force=true`.

## Why a stable v1.2.2 user is never offered a beta

- The stable app's updater endpoint is compiled in: `tauri.conf.json` →
  `https://github.com/turutupa/yames/releases/latest/download/latest.json`. That is the same at
  `v1.2.2` and on every branch, because betas change it only through a `--config` overlay at build
  time. `checkForUpdate` (`src/ipc.ts`) calls the plugin's `check()`, which reads only that URL.
- `releases/latest` is never a pre-release. The script creates and edits `beta` with `--prerelease
  --latest=false`, and checks `releases/latest` before and after the run.
- The stable Android "newer version" check (`src/mobile/newerVersion.ts`) reads
  `api.github.com/.../releases/latest`, which has the same guarantee. The beta-only Android feed code
  (`src/beta/*`) is behind `IS_BETA`, which is folded out of a stable bundle.
- Nothing in the repository runs on a tag or a release event, so moving `beta` triggers nothing.
  winget and Homebrew are fed only by `release.yml` on a `release …` commit to `main`.

## Known limits

- **gh's `--clobber` deletes before it uploads.** If a feed's upload fails, that feed is missing until
  a re-run or `--rollback`; the failure message says which. Installed apps fail their check quietly
  meanwhile. Rollback skips any asset already live with the backup's bytes.
- **`--windows-file` is checked only by name.** The endpoint inside an NSIS installer cannot be read.
  Pass only a file that this script, or an RTX build with `BETA_VERSION`, produced.
- **CI is behind.** `beta.yml` would now publish `1.3.0-beta.<run ~9>`, which is older than the
  local builds, and it would drop `windows-aarch64` from the feed. Don't run it until its version
  rule accounts for the local builds.
- The pinned signer is trusted on first use: `--setup-signer` copies what `node_modules` holds at
  that moment.

## `--stable` (production, not used yet)

Production releases stay `release.yml`'s job: `tauri-action` builds x64 Windows (NSIS + MSI), Linux
(AppImage/deb/rpm) and macOS, creates `vX.Y.Z` as the latest release, and uploads every bundle, its
`.sig` and a `latest.json`. winget, Homebrew and the website follow from it. The local path does
**not** replace any of that, and it must never create or re-flag a stable release.

What `--stable` does is **add** the Windows ARM64 installer to a stable release that `release.yml`
has already published:

```sh
scripts/publish-beta-local.sh --stable --version 1.4.0 --commit v1.4.0 --no-android --dry-run
scripts/publish-beta-local.sh --stable --version 1.4.0 --commit v1.4.0 --no-android
```

- Refused unless `vX.Y.Z` exists and is neither a pre-release nor a draft, its tag is the commit
  given, `tauri.conf.json` there is `X.Y.Z` with the stable endpoint, and `--no-android` is given
  (the stable APK is signed with the Play upload key by `android.yml`, which this DGX does not use).
- It builds with `build-windows-arm64.ps1 -Stable`: the stable version and endpoint, and no
  `YAMES_CHANNEL`. The script checks the build log for that.
- It uploads `Yames_X.Y.Z_arm64-setup.exe` **and its `.sig`**, as `tauri-action` names and uploads
  them. Then it merges `windows-aarch64` and `windows-aarch64-nsis` into the release's `latest.json`
  (`beta-feed.mjs stable-latest`). The merge only adds: it refuses to change an entry that
  `release.yml` wrote, and it never changes `version`, `notes` or `pub_date`.
- It must match `release.yml`'s outputs: the asset naming (`Yames_<v>_<arch>-setup.exe` + `.sig`),
  the `latest.json` shape and platform keys (`{os}-{arch}` and `{os}-{arch}-{installer}`), and the
  same pubkey. If `release.yml` changes any of these (for example, `tauri-action` starts writing
  API asset URLs differently, or another installer becomes the default for `windows-*`), update
  `stableMerge` and the stable branch of the script first.
- A stable ARM64 entry has never been published. Before the first one, do a `--dry-run` against the
  real release and check the merged `latest.json` by hand.
