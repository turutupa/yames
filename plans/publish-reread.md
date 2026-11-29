# Re-read before the first real publish (1.3.1-beta.23)

Date: 2026-11-28. Branch `publish-local` at 61cdf4a8 (`git log fixwave2..publish-local`: 6 commits).
Files read: `scripts/publish-beta-local.sh`, `scripts/beta-feed.mjs`, `plans/PUBLISH-LOCAL.md`, and the
signer setup and check (`--setup-signer`, `check_signer`, the sign subshell at lines 446-477).

The dry run used the real arguments without `--notes-file`. It passed (rc 0):
- live `beta`: pre-release, titled 1.3.0-beta.8, 4 assets (latest.json, android-beta.json,
  `_1.3.0-beta.8_aarch64.apk`, `_1.3.0-beta.8_x64-setup.exe`);
- signature OK, key 2B85AC56CCEE2523;
- stale sweep: **empty** (nothing gets deleted);
- `windows-x86_64[-nsis]` leave latest.json;
- releases/latest is v1.2.2 before and after the run.
- Planned writes: PATCH refs/tags/beta, `release edit beta --prerelease --latest=false
  --draft=false`, upload the exe, then upload latest.json. All four target `beta` only.

## Verdict: GO

None of the findings is high severity on this run's path. Two conditions:
1. Just before the run: `git -C ~/projects/yames-publish status --porcelain` is empty and HEAD is 61cdf4a8
   (see M1: the script that handles the key can be written by dgx-delgado).
2. The owner accepts that the installer's provenance is checked only by its name and version resource (M3).

## The five questions

1. **Key.** It never goes on argv. It is read with `$(<file)` in a subshell, exported only into the
   signer's environment, and that environment is cleaned first. It does not reach the logs:
   sign.log holds only the signature and a path. No file of ours holds it: the work dir is 700
   with no ACL, and ~/.local is 700. The signer is a pinned copy (700, sha-256 manifest) run by
   root-owned /usr/bin/node. Gaps: M1, and L4 (the signer's working directory).
   Context: `sudo -l -U dgx-delgado` shows `(ALL) NOPASSWD: ALL`, so file permissions do not keep
   the key from that account. They only stop accidents.
2. **Stable guard.** I found no path to releases/latest, the latest flag, or v1.2.2. Every write
   goes through `gh_write`, which only allows `beta`. Every argument names `beta`. Edit and create
   both pass `--latest=false`. The stale list is computed only from the beta release's own assets.
   releases/latest is checked before and after.
3. **Partial failure.** The order is right: the new installer goes up under a new name before
   latest.json, and nothing is deleted on this run. But gh's `--clobber` deletes the old asset
   *before* it uploads (`gh release upload --help`: "If the upload fails, the original assets
   will be lost"). See M2 for what that means for latest.json and for rollback.
4. **latest.json.** Correct for Tauri 2:
   - `version` is 1.3.1-beta.23 (valid semver, above 1.3.0-beta.8);
   - `notes`, and `pub_date` in RFC 3339;
   - `platforms.windows-aarch64` and `windows-aarch64-nsis`, each with the signature (the base64
     .sig content, the same as the .sig file once trimmed) and the url
     `.../releases/download/beta/Yames_1.3.1-beta.23_arm64-setup.exe`, which is exactly the
     uploaded asset name.
   - At the commit, `createUpdaterArtifacts: true` (v2), so the signed setup.exe is the updater
     artifact.
5. **Other high-severity issues.** None.

## Findings

| # | Sev | Where | Scenario | Fix |
|---|---|---|---|---|
| M1 | Medium | the whole checkout; `bash` reads the script as it runs | `~/projects/yames-publish` has `user:dgx-delgado:rwx` (default ACL) on `scripts/publish-beta-local.sh` and `beta-feed.mjs`, and on the shared `.git`. Any process running as dgx-delgado (unattended Codex lanes) that edits the script, even mid-run, gets code executed with the key in reach. The pinned signer protects node_modules but not its caller. | Today: check that the checkout is clean at 61cdf4a8 right before the run. Later: run from a private copy (`git archive 61cdf4a8 scripts \| tar -x -C ~/.yames-publish/tools/61cdf4a8`, 700) and have the script refuse to run from a path another account can write. |
| M2 | Medium | 216-217 (rollback), 612 (feeds) | `--clobber` deletes before it uploads. (a) Rollback re-uploads *every* backup asset, including ones that are live and unchanged (the beta.8 APK, which android-beta.json names, and the beta.8 x64 exe). For the length of a 60 MB upload, or for good if it fails, a live feed names a missing asset. (b) Publish: if the latest.json upload fails after the delete, the release has no latest.json. Clients fail quietly; nothing is broken. But STATE (609) still says "feeds still the old ones (clients unaffected)". | (a) In rollback, skip an asset whose live digest equals the backup's, and upload only those that are missing or different. (b) Change the line-609 STATE to "the old latest.json may be gone if the next upload fails: re-run or --rollback". Optionally, upload `latest.json.new` and rename it over the old one through the assets API. |
| M3 | Medium (accepted in the doc) | 446-449 | `--windows-file` is checked only by its name. The exe's VS_VERSION_INFO does read FileVersion/ProductVersion `1.3.1-beta.23`, which I checked, so there is no version mismatch or update loop. The updater endpoint and YAMES_CHANNEL inside cannot be verified. If this was built without the beta overlay, testers who install it fall back to the stable feed (1.2.2 is lower, so they stay put but stop getting betas). Its sha256 b08c00a4... matches `<work>/stage`, which a run of this script produced. | Accept for this run. Later: keep the RTX PASS line and the build log next to a given file, and check them. |
| L1 | Low | 598-605 | If the tag PATCH succeeds and `release edit` then fails, STATE still says "nothing written to GitHub yet", but the tag has moved. Clients are unaffected. | Set STATE right after the PATCH. |
| L2 | Low | 609 | The recovery hint names `--windows-file $STAGE/$WIN_NAME`. With a given `--windows-file`, stage is not where the file is (it happens to be there for this run). | Use `$WIN_FILE`. |
| L3 | Low | 300 | `chmod 700 "$(dirname "$WORK")"`. A `--work ~/x` would chmod `$HOME` to 700. That zeroes the ACL mask, cuts dgx-delgado's traverse, and breaks the as_build jobs. Not reached with the default work dir. | Chmod only `$WORK`, and refuse a parent another account can write. |
| L4 | Low | 459-467 | The signer runs with cwd `$here` (writable by delgado). `signer sign` should not read the project, but nothing requires that. | `cd "$WORK"` inside the subshell before the `exec`. |
| L5 | Low | rollback 195-206 | The backup is checked for each file's presence, not its hash. Rollback also does not check `beta_busy` before it writes. | Compare sha256 with `release.json`'s `digest`, and call `beta_busy`. |
| L6 | Low | `PUBLISH-LOCAL.md` line 14 | It still says the signature is made with `npx tauri signer sign`. It is now the pinned copy. | Doc fix. |
| I1 | Info | feed | x64 beta testers (1.3.0-beta.8) leave the feed. `checkForUpdate` swallows the "platform not found" error, so it fails quietly, as the doc says. Their exe stays (it matches android's `_1.3.0-beta.8_`). | None. |
