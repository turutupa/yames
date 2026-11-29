#!/usr/bin/env bash
# Publish a Yames TEST build from the DGX to the rolling `beta` pre-release, the
# same release .github/workflows/beta.yml publishes, so installed betas update
# from inside the app. Docs: plans/PUBLISH-LOCAL.md (how to publish, roll back,
# and what --stable would do).
#
#   scripts/publish-beta-local.sh --beta 23 [--commit <sha|ref>] [--notes-file F] [--dry-run]
#   scripts/publish-beta-local.sh --version 1.3.0-beta.23 ...          (the same, spelled out)
#   scripts/publish-beta-local.sh --rollback <backup-dir> [--dry-run]  (put the release back as it was)
#   scripts/publish-beta-local.sh --stable --version X.Y.Z --commit <tag> ...   (production; see the doc)
#
# Steps, in order (each says what it is doing; a failure names the step and what
# state GitHub was left in):
#   1. preflight   commit, version, the beta release as it is now, the key file, gh, locks
#   2. build       Windows ARM64 installer on the RTX (hidden jobq jobs, installer-rtx.sh as
#                  dgx-delgado) and the arm64 APK on the DGX (scripts/build-apk-publish.sh job) -- in parallel;
#                  or take given files (--windows-file / --apk), or skip one (--no-windows / --no-android)
#   3. sign        the pinned `tauri signer sign` of the -setup.exe ON THE DGX (the key never leaves it),
#                  then verified against the pubkey the app at <commit> trusts
#   4. feed        latest.json (scripts/beta-feed.mjs latest, merged with the live one exactly as
#                  beta.yml merges it) and android-beta.json (beta-feed.mjs android)
#   5. publish     backup of the live release -> create/edit `beta` (pre-release, --latest=false)
#                  -> installers -> the two feeds LAST -> stale assets removed   [skipped by --dry-run]
#   6. verify      fresh download of both feeds from the URLs the apps read, each installer they
#                  name (sha-256 against ours), the updater signature, releases/latest unchanged
#                  [--dry-run: the same checks on the local files]
#
# Options:
#   --beta N | --version X.Y.Z-beta.N   the build number; X.Y.Z is the minor after tauri.conf.json's
#                         version at <commit> (1.2.2 -> 1.3.0), as beta.yml. N must be above the live
#                         feeds' N (--republish allows equal: a re-run of the same version)
#   --base X.Y.Z          the beta's X.Y.Z, when it must be above the default (e.g. 1.3.1 so that
#                         1.3.1-beta.N sorts above the 1.3.0-local.* builds installed by hand); never below
#                         the default; the APK is built as the same X.Y.Z-beta.N
#   --commit REF          what to build (default HEAD); must be on GitHub for a real publish
#   --notes-file F        notes for testers (default: the commit message, trailers stripped)
#   --dry-run             everything except GitHub writes (it still builds, signs and checks)
#   --windows-file F      a ready ARM64 -setup.exe built for this version (skips the RTX build)
#   --apk F               a ready signed APK built for this version (skips the Android build)
#   --no-windows / --no-android   leave that platform's feed as it is (beta.yml's rule)
#   --work DIR            work folder (default ~/.yames-publish/<version>; 700, its parent must be private)
#   --setup-signer        (once) copy this checkout's @tauri-apps/cli 2.x into a private 700 folder
#                         ($SIGNER_DIR) with a sha-256 manifest; signing only ever runs that copy
#   --stable              PRODUCTION: attach the ARM64 installer to the stable release that
#                         release.yml already published (see the doc). Without it, nothing but the
#                         `beta` pre-release is ever written.
#
# Secrets: the updater key is read from $TAURI_KEY_FILE (default ~/secrets/tauri-updater.key, must be
# mode 600 and ours) into the signer's environment only; never echoed, never on a command line.
set -Eeuo pipefail
umask 077

REPO_SLUG=turutupa/yames
BETA_TAG=beta
BETA_BASE="https://github.com/$REPO_SLUG/releases/download/$BETA_TAG"
TAURI_KEY_FILE=${TAURI_KEY_FILE:-$HOME/secrets/tauri-updater.key}
TAURI_PASS_FILE=${TAURI_PASS_FILE:-$HOME/secrets/tauri-updater.pass}
# The account that owns the build tooling (jobq on the RTX, the Android SDK view, the scratch dirs).
BUILD_USER=${BUILD_USER:-dgx-delgado}
BJ=${BUILD_JOB:-/home/$BUILD_USER/.local/bin/job}
# The APK builder is this checkout's (committed, like the Windows tools); it runs as $BUILD_USER.
APK_BUILDER=${APK_BUILDER:-}
APK_OUT=${APK_OUT:-/home/$BUILD_USER/scratch/yames-test-out}
FETCH_ROOT=${FETCH_ROOT:-/home/$BUILD_USER/scratch/yames-publish}
INST_OUT=${INST_OUT:-/home/$BUILD_USER/scratch/yt-coach/rtx}
SDK=${ANDROID_SDK:-/home/dgx-personal/android-sdk}
JDK=${JDK:-/home/dgx-personal/tools/jdk-17.0.21+9}
# The TEST key's certificate (CN=Yames test builds): every beta APK carries it, so each updates the last.
APK_CERT_SHA256=${APK_CERT_SHA256:-bddf4e6eab6e561d77c14a35834db5b8a66e0d1b2d33016456520617bbfd8d8f}
# The highest versionCode installed by hand (1.3.0-beta.22, the relay's APK): a new APK must be above it
# and above the live android-beta.json's, or Android refuses it as an update.
APK_MIN_CODE=${APK_MIN_CODE:-103000022}

here=$(cd "$(dirname "$0")/.." && pwd)
APK_BUILDER=${APK_BUILDER:-$here/scripts/build-apk-publish.sh}
abs() { [ -z "$1" ] || case "$1" in /*) printf '%s' "$1" ;; *) printf '%s/%s' "$PWD" "$1" ;; esac; }

say() { printf '[%(%H:%M:%S)T] %s\n' -1 "$*"; }
die() {
  printf '[%(%H:%M:%S)T] REFUSED: %s\n' -1 "$*" >&2
  if [ "${STATE:-nothing written to GitHub yet}" != "nothing written to GitHub yet" ]; then
    printf '[%(%H:%M:%S)T] GitHub state: %s\n' -1 "$STATE" >&2
    [ -z "${BACKUP:-}" ] || printf '[%(%H:%M:%S)T] backup of the release before this run: %s\n' -1 "$BACKUP" >&2
  fi
  exit 2
}
as_build() { sudo -n -u "$BUILD_USER" "$@"; }

# ------------------------------------------------------------------ arguments
SETUP_SIGNER=0; DRY=0; STABLE=0; BETA_N=""; BASE=""; VERSION=""; COMMIT=HEAD; NOTES_FILE=""; WIN_FILE=""; APK_FILE=""
DO_WIN=1; DO_ANDROID=1; WORK=""; ROLLBACK=""; REPUBLISH=0
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) DRY=1; shift ;;
    --stable) STABLE=1; shift ;;
    --beta) BETA_N=${2:?--beta N}; shift 2 ;;
    --base) BASE=${2:?--base X.Y.Z}; shift 2 ;;
    --version) VERSION=${2:?--version V}; shift 2 ;;
    --commit) COMMIT=${2:?--commit REF}; shift 2 ;;
    --notes-file) NOTES_FILE=${2:?--notes-file F}; shift 2 ;;
    --windows-file) WIN_FILE=${2:?--windows-file F}; shift 2 ;;
    --apk) APK_FILE=${2:?--apk F}; shift 2 ;;
    --no-windows) DO_WIN=0; shift ;;
    --no-android) DO_ANDROID=0; shift ;;
    --work) WORK=${2:?--work DIR}; shift 2 ;;
    --rollback) ROLLBACK=${2:?--rollback DIR}; shift 2 ;;
    --republish) REPUBLISH=1; shift ;;
    --setup-signer) SETUP_SIGNER=1; shift ;;
    -h|--help) sed -n '2,/^set -Eeuo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 0 ;;
    *) die "unknown option $1 (see --help)" ;;
  esac
done

for v in NOTES_FILE WIN_FILE APK_FILE WORK ROLLBACK; do printf -v "$v" '%s' "$(abs "${!v}")"; done
cd "$here"

STATE="nothing written to GitHub yet"
on_err() {
  local rc=$?
  printf '[%(%H:%M:%S)T] FAILED (exit %s) in step: %s\n' -1 "$rc" "${STEP:-?}" >&2
  printf '[%(%H:%M:%S)T] GitHub state: %s\n' -1 "$STATE" >&2
  [ -z "${win_job:-}${apk_job:-}" ] || printf '[%(%H:%M:%S)T] build jobs started by this run (left running; a finished one can be passed back with --windows-file/--apk): %s\n' -1 "${win_job:-} ${apk_job:-}" >&2
  if [ -n "${BACKUP:-}" ] && [ -f "$BACKUP/release.json" ]; then
    printf '[%(%H:%M:%S)T] backup of the release before this run: %s (--rollback %s)\n' -1 "$BACKUP" "$BACKUP" >&2
  elif [ -n "${BACKUP:-}" ]; then
    printf '[%(%H:%M:%S)T] there was no release before this run: to undo, gh release delete %s -R %s --cleanup-tag -y\n' -1 "$BETA_TAG" "$REPO_SLUG" >&2
  fi
  exit "$rc"
}
trap on_err ERR

# GitHub writes go through this, so --dry-run cannot reach one by accident, and so that
# nothing but the `beta` release (or, with --stable, the one stable tag) is ever named.
gh_write() {
  local target=$1; shift
  if [ "$STABLE" = 1 ]; then
    [ "$target" = "$STABLE_TAG" ] || die "internal: a stable run wrote to '$target', not $STABLE_TAG"
  else
    [ "$target" = "$BETA_TAG" ] || die "internal: refusing a GitHub write to '$target' (only '$BETA_TAG' without --stable)"
  fi
  if [ "$DRY" = 1 ]; then { printf '    [dry-run] gh'; printf ' %q' "$@"; printf '\n'; } >&2; return 0; fi
  gh "$@"
}

SIGNER_DIR=${SIGNER_DIR:-$HOME/.local/share/yames-signer}
private_dir_ok() { # dir: ours, 700, no ACL entry for anyone else
  [ -d "$1" ] && [ "$(stat -c '%U %a' "$1")" = "$(id -un) 700" ] || return 1
  ! { command -v getfacl >/dev/null && getfacl -p "$1" 2>/dev/null | grep -qE '^(user|group|default):[a-z]'; }
}
signer_manifest() { (cd "$SIGNER_DIR" && find node_modules -type f -print0 | sort -z | xargs -0 sha256sum); }
check_signer() {
  private_dir_ok "$SIGNER_DIR" || die "no private signer at $SIGNER_DIR (ours, 700, no ACL): run --setup-signer once"
  [ -f "$SIGNER_DIR/MANIFEST.sha256" ] || die "$SIGNER_DIR has no manifest: run --setup-signer"
  [ "$(signer_manifest)" = "$(cat "$SIGNER_DIR/MANIFEST.sha256")" ] || die "the signer in $SIGNER_DIR changed since --setup-signer; refusing to give it the key"
  [ ! -w /usr/bin/node ] && [ "$(stat -c %U /usr/bin/node)" = root ] || die "/usr/bin/node is not root's"
}
if [ "$SETUP_SIGNER" = 1 ]; then
  src=$(readlink -f "$here/node_modules/@tauri-apps")
  [ -f "$src/cli/tauri.js" ] || die "no @tauri-apps/cli in $here/node_modules"
  v=$(node -p 'require(process.argv[1]).version' "$src/cli/package.json")
  [[ "$v" == 2.* ]] || die "@tauri-apps/cli is $v, not 2.x"
  rm -rf "$SIGNER_DIR"; mkdir -p "$SIGNER_DIR/node_modules/@tauri-apps"; chmod 700 "$SIGNER_DIR"
  for d in "$src"/cli "$src"/cli-*; do [ -d "$d" ] && cp -a "$d" "$SIGNER_DIR/node_modules/@tauri-apps/"; done
  command -v setfacl >/dev/null && setfacl -R -b "$SIGNER_DIR" 2>/dev/null || true
  chmod -R go-rwx "$SIGNER_DIR"
  signer_manifest > "$SIGNER_DIR/MANIFEST.sha256"
  check_signer
  say "private signer: @tauri-apps/cli $v in $SIGNER_DIR ($(wc -l < "$SIGNER_DIR/MANIFEST.sha256") files pinned)"
  exit 0
fi

need() { command -v "$1" >/dev/null || die "$1 is not on PATH"; }
need gh; need node; need git; need sha256sum; need curl; need flock; need python3

STEP="preflight"
gh_user=$(gh api user --jq .login 2>/dev/null) || die "gh is not logged in"
[ "$gh_user" = turutupa ] || die "gh is logged in as $gh_user, not turutupa"

# "missing" only on a real 404; any other error stops the run.
release_state() { # tag -> prints "missing" or the release JSON (isPrerelease,isDraft,...)
  local out rc=0
  out=$(gh api "repos/$REPO_SLUG/releases/tags/$1" 2>&1) || rc=$?
  if [ "$rc" = 0 ]; then printf '%s' "$out"; return 0; fi
  if printf '%s' "$out" | grep -q 'HTTP 404'; then echo missing; return 0; fi
  die "could not read release $1 from GitHub: $(printf '%s' "$out" | tail -1)"
}
latest_tag() { gh api "repos/$REPO_SLUG/releases/latest" --jq .tag_name; }
LATEST_BEFORE=$(latest_tag)
[ -n "$LATEST_BEFORE" ] && [ "$LATEST_BEFORE" != "$BETA_TAG" ] || die "releases/latest is '$LATEST_BEFORE' -- fix that before publishing anything"

# ============================================================ rollback mode
if [ -n "$ROLLBACK" ]; then
  [ "$STABLE" = 0 ] || die "--rollback is for the beta release only"
  STEP="rollback"
  b=$ROLLBACK
  [ -f "$b/release.json" ] || die "$b has no release.json (a backup made by this script)"
  mkdir -p "$HOME/.cache"; exec 9>"$HOME/.cache/yames-publish-beta.lock"
  flock -n 9 || die "another publish-beta-local.sh holds the lock"
  rb_busy=$(gh run list -R "$REPO_SLUG" -w beta.yml -L 5 --json status --jq '[.[] | select(.status != "completed")] | length')
  [ "$rb_busy" = 0 ] || die "a beta.yml run is queued or running; roll back after it"
  node -e 'const r=require(process.argv[1]); if (r.tagName!=="beta"||r.isPrerelease!==true||!Array.isArray(r.assets)||!r.assets.length||!/^[0-9a-f]{40}$/.test(r.targetSha||"")) process.exit(1)' "$b/release.json" \
    || die "$b/release.json is not a backup of the beta pre-release (tagName beta, isPrerelease, assets, targetSha)"
  rs=$(release_state "$BETA_TAG")
  if [ "$rs" = missing ]; then live=missing; else live=$(node -p 'JSON.parse(process.argv[1]).prerelease' "$rs"); fi
  [ "$live" != false ] || die "release $BETA_TAG is NOT a pre-release; not touching it"
  old_sha=$(node -p 'require(process.argv[1]).targetSha' "$b/release.json")
  title=$(node -p 'require(process.argv[1]).name' "$b/release.json")
  node -p 'require(process.argv[1]).body' "$b/release.json" > "$b/body.md"
  names=$(node -e 'for (const a of require(process.argv[1]).assets) console.log(a.name)' "$b/release.json")
  mapfile -t want <<<"$names"
  [ ${#want[@]} -gt 0 ] && [ -n "${want[0]}" ] || die "the backup lists no assets"
  # Each backup file must be the bytes the release had (release.json's digest), not just present.
  for n in "${want[@]}"; do
    [ -f "$b/assets/$n" ] || die "backup lacks the asset file $n"
    d=$(node -e 'const a=require(process.argv[1]).assets.find(a=>a.name===process.argv[2]); console.log(a.digest||"")' "$b/release.json" "$n")
    [ -n "$d" ] || die "release.json gives no digest for $n; cannot check the backup"
    [ "$d" = "sha256:$(sha256sum "$b/assets/$n" | cut -d' ' -f1)" ] || die "the backup's $n is not the file the release had ($d)"
  done
  # What is live now, by digest: an asset already live with the backup's bytes is left alone
  # (--clobber deletes before it uploads, so re-uploading it would take it away for the upload's length).
  if [ "$rs" = missing ]; then live_assets='[]'; else live_assets=$(node -e 'console.log(JSON.stringify((JSON.parse(process.argv[1]).assets||[]).map(a=>[a.name,a.digest||""])))' "$rs"); fi
  needs_upload() { # name -> 0 if missing or different live
    node -e 'const l=JSON.parse(process.argv[1]), r=require(process.argv[2]); const b=r.assets.find(a=>a.name===process.argv[3]); const x=l.find(a=>a[0]===process.argv[3]); process.exit(x && x[1] && x[1]===b.digest ? 1 : 0)' "$live_assets" "$b/release.json" "$1"
  }
  say "rollback to: $title (tag at ${old_sha:0:10}), ${#want[@]} assets"
  if [ "$live" = missing ]; then
    gh_write "$BETA_TAG" release create "$BETA_TAG" -R "$REPO_SLUG" --prerelease --latest=false --target "$old_sha" --title "$title" --notes-file "$b/body.md"
  else
    gh_write "$BETA_TAG" api -X PATCH "repos/$REPO_SLUG/git/refs/tags/$BETA_TAG" -f sha="$old_sha" -F force=true
    STATE="rollback in progress: tag '$BETA_TAG' moved back to ${old_sha:0:10}; title, notes and assets not yet restored (re-run the rollback)"
    gh_write "$BETA_TAG" release edit "$BETA_TAG" -R "$REPO_SLUG" --prerelease --latest=false --draft=false --title "$title" --notes-file "$b/body.md"
  fi
  STATE="rollback in progress: release metadata restored, assets not yet"
  files=(); for n in "${want[@]}"; do
    case "$n" in latest.json|android-beta.json) continue ;; esac
    if needs_upload "$n"; then files+=("$b/assets/$n"); else say "  $n: live with the backup's bytes, left as it is"; fi
  done
  [ ${#files[@]} -eq 0 ] || gh_write "$BETA_TAG" release upload "$BETA_TAG" -R "$REPO_SLUG" --clobber "${files[@]}"
  STATE="rollback in progress: installers restored; the feeds next (if one upload fails after --clobber's delete, that feed is missing: re-run the rollback)"
  for n in latest.json android-beta.json; do
    [ -f "$b/assets/$n" ] || continue
    if needs_upload "$n"; then gh_write "$BETA_TAG" release upload "$BETA_TAG" -R "$REPO_SLUG" --clobber "$b/assets/$n"; else say "  $n: live with the backup's bytes, left as it is"; fi
  done
  STATE="rollback: backup's assets and feeds uploaded; extra assets may remain"
  if [ "$live" != missing ]; then
    while IFS= read -r n; do
      [ -n "$n" ] || continue
      printf '%s\n' "${want[@]}" | grep -qxF -- "$n" || { say "removing $n (not in the backup)"; gh_write "$BETA_TAG" release delete-asset "$BETA_TAG" "$n" -R "$REPO_SLUG" -y; }
    done < <(gh release view "$BETA_TAG" -R "$REPO_SLUG" --json assets --jq '.assets[].name')
  fi
  [ "$(latest_tag)" = "$LATEST_BEFORE" ] || die "releases/latest moved during the rollback!"
  STATE="rolled back to $b"
  say "done: $STATE. Installed apps never go DOWN a version: anyone already on the newer build stays on it."
  exit 0
fi

# ============================================================ publish mode
SHA=$(git rev-parse --verify "$COMMIT^{commit}") || die "no commit $COMMIT"
S8=${SHA:0:8}
CONF_VERSION=$(git show "$SHA:src-tauri/tauri.conf.json" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).version)')
PUBKEY=$(git show "$SHA:src-tauri/tauri.conf.json" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).plugins.updater.pubkey)')
ENDPOINT=$(git show "$SHA:src-tauri/tauri.conf.json" | node -e 'console.log(JSON.parse(require("fs").readFileSync(0)).plugins.updater.endpoints.join(" "))')

if [ "$STABLE" = 1 ]; then
  # ---- production guard: see docs/PUBLISH-LOCAL.md "--stable"
  [ -n "$VERSION" ] && [ -z "$BETA_N" ] || die "--stable needs --version X.Y.Z (and no --beta)"
  [[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "--stable: $VERSION is not X.Y.Z"
  [ "$VERSION" = "$CONF_VERSION" ] || die "--stable: tauri.conf.json at $S8 is $CONF_VERSION, not $VERSION"
  [ "$ENDPOINT" = "https://github.com/$REPO_SLUG/releases/latest/download/latest.json" ] || die "--stable: $S8's updater endpoint is $ENDPOINT"
  STABLE_TAG="v$VERSION"
  rel=$(gh release view "$STABLE_TAG" -R "$REPO_SLUG" --json isPrerelease,isDraft,tagName 2>/dev/null) \
    || die "--stable: release $STABLE_TAG does not exist. release.yml makes stable releases; this only adds the ARM64 installer to one"
  node -e 'const r=JSON.parse(process.argv[1]); if (r.isPrerelease||r.isDraft) process.exit(1)' "$rel" || die "--stable: $STABLE_TAG is a pre-release or a draft"
  tag_sha=$(gh api "repos/$REPO_SLUG/commits/$STABLE_TAG" --jq .sha)
  [ "$tag_sha" = "$SHA" ] || die "--stable: $STABLE_TAG is at ${tag_sha:0:8}, you asked for $S8 (pass --commit $STABLE_TAG)"
  [ "$DO_WIN" = 1 ] || die "--stable: only the Windows ARM64 installer is published this way; --no-windows leaves nothing"
  [ "$DO_ANDROID" = 0 ] || die "--stable: the stable APK is signed with the Play upload key by android.yml; pass --no-android"
else
  [[ "$CONF_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "tauri.conf.json at $S8 is '$CONF_VERSION', not a stable X.Y.Z"
  DEF_BASE=$(node scripts/beta-feed.mjs version "$CONF_VERSION" 1); DEF_BASE=${DEF_BASE%-beta.1}
  if [ -n "$VERSION" ]; then
    [[ "$VERSION" =~ ^([0-9]+\.[0-9]+\.[0-9]+)-beta\.([0-9]+)$ ]] || die "$VERSION is not X.Y.Z-beta.N (stable needs --stable)"
    [ -z "$BASE" ] || [ "$BASE" = "${BASH_REMATCH[1]}" ] || die "--version $VERSION does not match --base $BASE"
    [ -z "$BETA_N" ] || [ "$BETA_N" = "${BASH_REMATCH[2]}" ] || die "--version $VERSION does not match --beta $BETA_N"
    BASE=${BASH_REMATCH[1]}; BETA_N=${BASH_REMATCH[2]}
  fi
  [ -n "$BETA_N" ] || die "say which build: --beta N (or --version X.Y.Z-beta.N)"
  [[ "$BETA_N" =~ ^[1-9][0-9]{0,3}$ ]] || die "--beta must be 1..9999"
  BASE=${BASE:-$DEF_BASE}
  [[ "$BASE" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "--base $BASE is not X.Y.Z"
  # beta.yml's rule is the minor after stable; a higher base is allowed, a lower one never.
  [ "$(node scripts/beta-feed.mjs compare "$BASE" "$DEF_BASE")" != -1 ] || die "--base $BASE is below $DEF_BASE (the minor after $CONF_VERSION)"
  VERSION="$BASE-beta.$BETA_N"
  APK_CODE=$(node -e 'import("./scripts/beta-feed.mjs").then(m=>console.log(m.betaVersionCode(process.argv[1])))' "$VERSION")
fi
say "commit $SHA ($(git log -1 --format=%s "$SHA" | cut -c1-70))"
say "version $VERSION (tauri.conf.json $CONF_VERSION), $([ "$STABLE" = 1 ] && echo "STABLE release $STABLE_TAG" || echo "beta pre-release '$BETA_TAG'")$([ "$DRY" = 1 ] && echo ", DRY RUN")"

# The key: ours, 600, and the pubkey the app at <commit> trusts is the one it signs for.
[ -f "$TAURI_KEY_FILE" ] || die "no updater key at $TAURI_KEY_FILE"
[ "$(stat -c '%U %a' "$TAURI_KEY_FILE")" = "$(id -un) 600" ] || die "$TAURI_KEY_FILE must be owned by $(id -un), mode 600"
[ ! -e "$TAURI_PASS_FILE" ] || [ "$(stat -c '%U %a' "$TAURI_PASS_FILE")" = "$(id -un) 600" ] || die "$TAURI_PASS_FILE must be owned by $(id -un), mode 600"

on_github() { gh api "repos/$REPO_SLUG/commits/$SHA" --jq .sha >/dev/null 2>&1; }
if ! on_github; then
  [ "$DRY" = 1 ] || die "$S8 is not on GitHub: push a branch that contains it first (the tag must point at it)"
  say "WARNING: $S8 is not on GitHub yet; a real publish would refuse"
fi

# one publisher at a time (stable too), and never beside a beta.yml run (both merge latest.json)
mkdir -p "$HOME/.cache"
exec 9>"$HOME/.cache/yames-publish-beta.lock"
flock -n 9 || die "another publish-beta-local.sh holds the lock"
beta_busy() { gh run list -R "$REPO_SLUG" -w beta.yml -L 5 --json status --jq '[.[] | select(.status != "completed")] | length'; }
if [ "$STABLE" = 0 ]; then
  busy=$(beta_busy)
  [ "$busy" = 0 ] || die "a beta.yml run is queued or running; publish after it"
fi

# Private: outside ~/projects (whose default ACL lets another account write), mode 700, no ACL.
if [ -z "$WORK" ]; then
  mkdir -p "$HOME/.yames-publish"; chmod 700 "$HOME/.yames-publish"   # our own folder: safe to tighten
  WORK=$HOME/.yames-publish/$VERSION
fi
mkdir -p "$WORK"
WORK=$(cd "$WORK" && pwd)
# Only WORK itself is chmod'ed (a --work ~/x must never chmod $HOME). Its parent must not let another
# account swap the folder out: ours or root's, and not group/other-writable.
wp=$(dirname "$WORK")
wp_owner=$(stat -c '%U' "$wp"); wp_mode=$(stat -c '%a' "$wp")
{ [ "$wp_owner" = "$(id -un)" ] || [ "$wp_owner" = root ]; } && [ $(( 0$wp_mode & 022 )) = 0 ] \
  || die "$wp (the parent of the work folder: $wp_owner, $wp_mode) is writable by another account; use a --work folder under a private one"
if command -v getfacl >/dev/null && getfacl -p "$wp" 2>/dev/null | grep -qE '^(user|group):[a-z][^:]*:.w'; then die "$wp carries an ACL that lets another account write; use a --work folder under a private one"; fi
chmod 700 "$WORK"
command -v setfacl >/dev/null && setfacl -R -b "$WORK" 2>/dev/null || true
if command -v getfacl >/dev/null && getfacl -p "$WORK" 2>/dev/null | grep -qE '^(user|default):[a-z]'; then die "$WORK carries an ACL for another user; use a private --work folder"; fi
[ "$(stat -c '%U %a' "$WORK")" = "$(id -un) 700" ] || die "$WORK must be ours, mode 700"
STAGE="$WORK/stage"; BUILT="$WORK/built"; EXIST="$WORK/existing"
rm -rf "$BUILT" "$EXIST"; mkdir -p "$STAGE" "$BUILT" "$EXIST"
say "work folder $WORK"

# The live release, as it is now.
if [ "$STABLE" = 1 ]; then REL_TAG=$STABLE_TAG; else REL_TAG=$BETA_TAG; fi
snapshot() { # the release as it is: prints the JSON or "missing"
  local rs; rs=$(release_state "$REL_TAG")
  if [ "$rs" = missing ]; then echo missing; return; fi
  gh release view "$REL_TAG" -R "$REPO_SLUG" --json isPrerelease,isDraft,name,body,assets,tagName,targetCommitish
}
snapshot > "$WORK/live-release.json"
if [ "$(cat "$WORK/live-release.json")" != missing ]; then
  EXISTS=1
  if [ "$STABLE" = 0 ]; then
    node -e 'const r=require(process.argv[1]); if(!r.isPrerelease) process.exit(1)' "$WORK/live-release.json" \
      || die "release $BETA_TAG exists and is NOT a pre-release; refusing to touch it"
  fi
  # A feed the release lists MUST download: a failed download read as "no feed" would let the
  # stale sweep delete the installers that feed still names.
  for feed in latest.json android-beta.json; do
    [ "$STABLE" = 0 ] || [ "$feed" = latest.json ] || continue
    if node -e 'process.exit(require(process.argv[1]).assets.some(a=>a.name===process.argv[2])?0:1)' "$WORK/live-release.json" "$feed"; then
      gh release download "$REL_TAG" -R "$REPO_SLUG" -p "$feed" -D "$EXIST" --clobber || die "could not download the live $feed"
      node -e 'JSON.parse(require("fs").readFileSync(process.argv[1]))' "$EXIST/$feed" || die "the live $feed is not JSON"
    fi
  done
else
  EXISTS=0
  [ "$STABLE" = 0 ] || die "release $REL_TAG vanished"
fi
if [ "$STABLE" = 0 ]; then
  # Only the feeds this run replaces must be older than what it publishes (semver, as the updater compares).
  feeds=(); [ "$DO_WIN" = 0 ] || feeds+=("$EXIST/latest.json"); [ "$DO_ANDROID" = 0 ] || feeds+=("$EXIST/android-beta.json")
  for f in "${feeds[@]}"; do
    [ -f "$f" ] || { say "live $(basename "$f"): none"; continue; }
    lv=$(node -p 'require(process.argv[1]).version' "$f")
    say "live $(basename "$f"): $lv"
    c=$(node scripts/beta-feed.mjs compare "$VERSION" "$lv")
    [ "$c" != -1 ] || die "$(basename "$f") is already at $lv; $VERSION would be OLDER (installed betas would never take it)"
    [ "$c" != 0 ] || [ "$REPUBLISH" = 1 ] || die "$(basename "$f") is already $lv: pass --republish to publish the same version again"
  done
  if [ "$DO_ANDROID" = 1 ]; then
    # Android takes an APK as an update only with a strictly higher versionCode.
    # Always strictly above APK_MIN_CODE (a hand-installed beta); above the live feed's, or equal to it
    # only with --republish (the same version again).
    [ "$APK_CODE" -gt "$APK_MIN_CODE" ] || die "versionCode $APK_CODE ($VERSION) is not above APK_MIN_CODE $APK_MIN_CODE (a hand-installed beta): Android would refuse it"
    if [ -f "$EXIST/android-beta.json" ]; then
      lc=$(node -p 'require(process.argv[1]).versionCode' "$EXIST/android-beta.json")
      [[ "$lc" =~ ^[0-9]+$ ]] || die "the live android-beta.json has no numeric versionCode ($lc)"
      if [ "$REPUBLISH" = 1 ]; then [ "$APK_CODE" -ge "$lc" ] || die "versionCode $APK_CODE ($VERSION) is below the live feed's $lc"
      else [ "$APK_CODE" -gt "$lc" ] || die "versionCode $APK_CODE ($VERSION) is not above the live feed's $lc: Android would refuse it"; fi
    fi
    say "android versionCode $APK_CODE (above APK_MIN_CODE $APK_MIN_CODE${lc:+ and the live feed at $lc})"
  fi
  [ "$DO_WIN" = 1 ] || [ "$DO_ANDROID" = 1 ] || die "--no-windows and --no-android: nothing to publish"
fi

# ------------------------------------------------------------------ 2. build
STEP="build"
WIN_NAME="Yames_${VERSION}_arm64-setup.exe"
APK_NAME="Yames_${VERSION}_aarch64.apk"
TAG_SFX="p$(date +%m%d%H%M)"
win_job=""; apk_job=""

start_windows() {
  # installer-rtx.sh takes a branch of the repo it reads (as $BUILD_USER): a local branch at SHA.
  local common; common=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
  WBRANCH="publish-src-$S8"
  git branch -f "$WBRANCH" "$SHA" >/dev/null
  # The tools (installer flow + build-windows-arm64.ps1 + beta-feed.mjs) are this checkout's, committed.
  local tools=(plans/coach/tools/rtx/installer-rtx.sh plans/coach/tools/rtx/rtx-installer.sh plans/coach/tools/rtx/rtx-installer.ps1 scripts/build-windows-arm64.ps1 scripts/beta-feed.mjs)
  git diff --quiet HEAD -- "${tools[@]}" || die "commit the build tools first (they are copied to the RTX from HEAD): ${tools[*]}"
  local tsha; tsha=$(git rev-parse HEAD)
  local knob; if [ "$STABLE" = 1 ]; then knob="STABLE=1"; else knob="BETA_VERSION=$VERSION"; fi
  say "windows: RTX build of $S8 as $VERSION (tools at ${tsha:0:8}), jobs coach-inst-$S8-*-$TAG_SFX"
  as_build env REPO="$common" OUT="$INST_OUT" TAG="$TAG_SFX" TOOLS_SHA="$tsha" "$knob" \
    bash "$here/plans/coach/tools/rtx/installer-rtx.sh" "$WBRANCH" | sed 's/^/    /'
  win_job="coach-inst-$S8-build-$TAG_SFX"
}

APK_WT=${APK_WT:-$(dirname "$here")/yames-publish-apk}
start_android() {
  local common; common=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
  # A worktree of our own, owned by $BUILD_USER (the build writes into it), detached at SHA.
  if [ ! -e "$APK_WT/.git" ]; then
    as_build git -C "$common" worktree add --detach "$APK_WT" "$SHA" >/dev/null
  else
    as_build git -C "$APK_WT" checkout --quiet --detach --force "$SHA"
  fi
  [ "$(as_build git -C "$APK_WT" rev-parse HEAD)" = "$SHA" ] || die "$APK_WT is not at $SHA"
  # This checkout's node_modules (never an npm install); the main checkout's may be older.
  local nm; nm=$(readlink -f "$here/node_modules")
  [ -d "$nm/@tauri-apps/cli" ] || die "no node_modules at $here (link the revamp checkout's)"
  [ "$(readlink -f "$APK_WT/node_modules" 2>/dev/null)" = "$nm" ] || as_build ln -sfn "$nm" "$APK_WT/node_modules"
  # The builder runs from this checkout, committed (as the Windows tools are).
  if [ "$APK_BUILDER" = "$here/scripts/build-apk-publish.sh" ]; then
    git diff --quiet HEAD -- scripts/build-apk-publish.sh scripts/apk-icons-check.py \
      || die "commit the Android build tools first: scripts/build-apk-publish.sh scripts/apk-icons-check.py"
  fi
  as_build test -r "$APK_BUILDER" || die "$BUILD_USER cannot read $APK_BUILDER"
  apk_job="yames-pub-apk-b$BETA_N-$TAG_SFX"
  say "android: APK of $S8 as $VERSION (versionCode $APK_CODE), job $apk_job (worktree $APK_WT)"
  as_build "$BJ" submit --priority low --setenv JOBQ_PROJECT=yames --name "$apk_job" --ram 24G --est 90m \
    --cwd "$APK_WT" --setenv WT="$APK_WT" --setenv YAMES_BETA_VERSION="$VERSION" \
    --setenv APK_OUT="$APK_OUT" --setenv REAL_SDK="$SDK" --setenv JAVA_HOME="$JDK" -- bash "$APK_BUILDER" | sed 's/^/    /'
}

wait_job() { # name timeout-minutes
  local name=$1 left=$2 rc
  while :; do
    rc=0; as_build "$BJ" wait "$name" --timeout 10m >/dev/null 2>&1 || rc=$?
    [ "$rc" = 124 ] || break
    left=$((left - 10)); [ "$left" -gt 0 ] || { say "$name: still running after the time allowed"; return 124; }
    say "  $name still running ($left min left)"
  done
  if [ "$rc" != 0 ]; then
    as_build "$BJ" logs "$name" -n 40 2>&1 | sed 's/^/    | /' >&2 || true
    say "$name ended with $rc"; return 1
  fi
}

if [ "$DO_WIN" = 1 ] && [ -z "$WIN_FILE" ]; then start_windows; fi
if [ "$DO_ANDROID" = 1 ] && [ -z "$APK_FILE" ]; then
  [ "$STABLE" = 0 ] || die "internal: android in a stable run"
  start_android
fi

if [ -n "$win_job" ]; then
  wait_job "$win_job" 90
  wlog=$(as_build "$BJ" logs "$win_job" -n 400 2>&1)
  pass=$(grep -E '^PASS installer ' <<<"$wlog" | tail -1 || true)
  [ -n "$pass" ] || die "the RTX build printed no PASS line"
  read -r _ _ bsha bname bbytes bsum _ <<<"$pass"
  [ "${bsha:0:8}" = "$S8" ] || die "the RTX built $bsha, not $SHA"
  [[ "$bname" == "Yames_${VERSION}_arm64-setup_"*.exe ]] || die "the RTX built $bname, not a $VERSION installer"
  # The build log must show the channel this run asked for (the overlay and YAMES_CHANNEL).
  if [ "$STABLE" = 0 ]; then
    grep -q "overlay: .*$BETA_BASE/latest.json" <<<"$wlog" || die "the RTX build log does not show the beta updater endpoint"
    grep -q "building $VERSION from .*YAMES_CHANNEL=beta" <<<"$wlog" || die "the RTX build log does not show YAMES_CHANNEL=beta"
  else
    grep -q "building $VERSION from .*YAMES_CHANNEL=)" <<<"$wlog" || die "the RTX build log shows a channel on a stable build"
  fi
  say "windows: built $bname ($bbytes bytes, sha256 ${bsum,,})"
  fdir="$FETCH_ROOT/$VERSION-$TAG_SFX"
  as_build env OUT="$INST_OUT" TAG="$TAG_SFX" bash "$here/plans/coach/tools/rtx/installer-rtx.sh" --fetch "$S8" "$bname" "$fdir" | sed 's/^/    /'
  wait_job "coach-inst-$S8-fetch-$TAG_SFX" 30
  as_build cat "$fdir/$bname" > "$STAGE/$WIN_NAME"
  [ "$(sha256sum "$STAGE/$WIN_NAME" | cut -d' ' -f1)" = "${bsum,,}" ] || die "the fetched installer's sha256 is not the one the RTX built"
  WIN_FILE="$STAGE/$WIN_NAME"
fi
if [ -n "$apk_job" ]; then
  wait_job "$apk_job" 180
  alog=$(as_build "$BJ" logs "$apk_job" -n 2000 2>&1)
  grep -qF "building $VERSION from ${S8:0:7}" <<<"$alog" || die "the APK build log does not show 'building $VERSION from $S8'"
  src=$(as_build bash -c 'ls -t "$1"/Yames_"$2"_arm64_"$3"*.apk 2>/dev/null | head -1' _ "$APK_OUT" "$VERSION" "$S8")
  [ -n "$src" ] || die "no APK for $VERSION at $S8 in $APK_OUT"
  as_build cat "$src" > "$STAGE/$APK_NAME"
  APK_FILE="$STAGE/$APK_NAME"
  # the vite bundle the APK was made from: the beta's in-app updater is in, the store's cut holds
  # run as $BUILD_USER: the worktree is theirs, so none of its code runs as us
  as_build bash -c 'cd "$1" && node scripts/check-mobile-bundle.mjs --beta dist' _ "$APK_WT" | tail -3 | sed 's/^/    /'
fi

# ------------------------------------------------------------------ 3. sign (Windows)
if [ "$DO_WIN" = 1 ]; then
  STEP="sign"
  [ -f "$WIN_FILE" ] || die "no Windows installer $WIN_FILE"
  [[ "$(basename "$WIN_FILE")" == *"_${VERSION}_"* ]] || die "$(basename "$WIN_FILE") does not carry the version $VERSION"
  # collect's layout: <bundle>/nsis/<the one -setup.exe> + .sig next to it
  rm -rf "$WORK/bundle"; mkdir -p "$WORK/bundle/nsis"
  cp "$WIN_FILE" "$WORK/bundle/nsis/$WIN_NAME"
  say "sign: $WIN_NAME ($(stat -c %s "$WORK/bundle/nsis/$WIN_NAME") bytes) with the key in $TAURI_KEY_FILE"
  # The signer is a PRIVATE pinned copy of the Tauri CLI (scripts/publish-beta-local.sh --setup-signer),
  # never `npx`: node_modules is writable by another account, and the key is the one stable trusts.
  check_signer
  # The key goes to the signer through its environment, read from the file in this subshell:
  # never a command-line argument (ps), never echoed, and the signer gets a clean environment.
  (
    # a clean environment, made with builtins (an `env -i K=V` would put the key on argv)
    for v in $(compgen -e); do case "$v" in HOME|LANG) ;; *) unset "$v" 2>/dev/null || true ;; esac; done
    export PATH=/usr/bin:/bin
    cd "$WORK"   # private: the signer never runs in a folder another account can write
    TAURI_SIGNING_PRIVATE_KEY=$(<"$TAURI_KEY_FILE")
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD=$( [ -f "$TAURI_PASS_FILE" ] && cat "$TAURI_PASS_FILE" || true )
    export TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    exec timeout 300 /usr/bin/node "$SIGNER_DIR/node_modules/@tauri-apps/cli/tauri.js" signer sign "$WORK/bundle/nsis/$WIN_NAME" \
      </dev/null >"$WORK/sign.log" 2>&1 9>&-
  ) || die "the signer failed (its output, which never holds the key, is in $WORK/sign.log)"
  [ -s "$WORK/bundle/nsis/$WIN_NAME.sig" ] || die "the signer wrote no .sig"
  node scripts/beta-feed.mjs verify "$WORK/bundle/nsis/$WIN_NAME" "@$WORK/bundle/nsis/$WIN_NAME.sig" "$PUBKEY" | sed 's/^/    /'
  if [ "$STABLE" = 1 ]; then
    node scripts/beta-feed.mjs collect windows-arm64 "$VERSION" "$WORK/bundle" "$BUILT" --stable > "$WORK/fragment.log"
    cp "$WORK/bundle/nsis/$WIN_NAME.sig" "$BUILT/$WIN_NAME.sig"   # release.yml (tauri-action) uploads the .sig too
  else
    node scripts/beta-feed.mjs collect windows-arm64 "$VERSION" "$WORK/bundle" "$BUILT" > "$WORK/fragment.log"
  fi
fi

# ------------------------------------------------------------------ Android checks
if [ "$DO_ANDROID" = 1 ]; then
  STEP="android checks"
  [ -f "$APK_FILE" ] || die "no APK $APK_FILE"
  [ "$APK_FILE" = "$STAGE/$APK_NAME" ] || cp "$APK_FILE" "$STAGE/$APK_NAME"
  export QEMU_LD_PREFIX="$SDK/x86_64-root"
  BT="$SDK/build-tools/35.0.0"
  badging=$("$BT/aapt2" dump badging "$STAGE/$APK_NAME" | sed -n 1p)
  code=$(printf '%s' "$badging" | sed -n "s/.*versionCode='\([0-9]*\)'.*/\1/p")
  name=$(printf '%s' "$badging" | sed -n "s/.*versionName='\([^']*\)'.*/\1/p")
  pkg=$(printf '%s' "$badging" | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
  [ "$name" = "$VERSION" ] || die "APK versionName is '$name', expected '$VERSION'"
  [ "$code" = "$APK_CODE" ] || die "APK versionCode is '$code', $VERSION should be $APK_CODE"
  [ "$pkg" = com.yames.metronome ] || die "APK package is '$pkg', not com.yames.metronome"
  # The launcher icon is the commit's (mipmap/ic_launcher, every density, the adaptive icon's layers).
  rm -rf "$WORK/res"; mkdir -p "$WORK/res"
  git archive "$SHA" src-tauri/gen/android/app/src/main/res | tar -x -C "$WORK/res"
  python3 -I "$here/scripts/apk-icons-check.py" "$STAGE/$APK_NAME" "$BT/aapt2" "$WORK/res/src-tauri/gen/android/app/src/main/res" > "$WORK/icons.log" 2>&1 \
    || { sed 's/^/    /' "$WORK/icons.log" >&2; die "the APK's launcher icon is not the one at $S8"; }
  say "android: launcher icon matches $S8 ($(grep -c '^ok' "$WORK/icons.log") files)"
  grep -q REQUEST_INSTALL_PACKAGES <<<"$("$BT/aapt2" dump permissions "$STAGE/$APK_NAME")" || die "the APK does not declare REQUEST_INSTALL_PACKAGES (not a beta build)"
  cert=$(JAVA_HOME="$JDK" PATH="$JDK/bin:$PATH" "$BT/apksigner" verify --print-certs "$STAGE/$APK_NAME" | sed -n 's/^Signer #1 certificate SHA-256 digest: //p')
  [ "$cert" = "$APK_CERT_SHA256" ] || die "the APK is signed by $cert, not the test key every beta carries"
  say "android: $pkg $name (versionCode $code), test-key signature OK, REQUEST_INSTALL_PACKAGES present"
  cp "$STAGE/$APK_NAME" "$BUILT/$APK_NAME"
fi

# ------------------------------------------------------------------ 4. feed
STEP="feed"
if [ -n "$NOTES_FILE" ]; then
  [ -f "$NOTES_FILE" ] || die "no notes file $NOTES_FILE"
  cp "$NOTES_FILE" "$WORK/notes.txt"
else
  git log -1 --format=%B "$SHA" > "$WORK/notes.txt"
fi
if [ "$STABLE" = 1 ]; then
  [ -f "$EXIST/latest.json" ] || die "$STABLE_TAG has no latest.json"
  node scripts/beta-feed.mjs stable-latest "$VERSION" "$BUILT" "$EXIST/latest.json" "$BUILT/latest.json" > "$WORK/feed.log"
else
  if [ "$DO_WIN" = 1 ]; then
    node scripts/beta-feed.mjs latest "$VERSION" "$WORK/notes.txt" "$BUILT" "$EXIST/latest.json" "$BUILT/latest.json" > "$WORK/feed.log"
    node scripts/beta-feed.mjs check-feed "$BUILT/latest.json" "$VERSION" windows-arm64 | sed 's/^/    /'
    if [ -f "$EXIST/latest.json" ]; then
      dropped=$(node -e 'const o=require(process.argv[1]).platforms||{}, n=require(process.argv[2]).platforms; console.log(Object.keys(o).filter(k=>!n[k]).join(" "))' "$EXIST/latest.json" "$BUILT/latest.json")
      [ -z "$dropped" ] || say "NOTE: these platforms leave the feed (their build is older): $dropped -- they keep what they run until a build of theirs is published"
    fi
  fi
  if [ "$DO_ANDROID" = 1 ]; then
    node scripts/beta-feed.mjs android "$VERSION" "$code" "$BUILT/$APK_NAME" "$WORK/notes.txt" "$BUILT/android-beta.json" > "$WORK/android-feed.log"
    # The app reads at most 64 KiB of it (BetaUpdate.kt FEED_LIMIT); long notes would break every check.
    [ "$(stat -c %s "$BUILT/android-beta.json")" -lt 60000 ] || die "android-beta.json is over 60 KB (the notes): the app refuses a feed over 64 KiB"
  fi
fi
rm -f "$BUILT"/fragment-*.json
FEED_LATEST=$BUILT/latest.json; [ -f "$FEED_LATEST" ] || FEED_LATEST=$EXIST/latest.json
FEED_ANDROID=$BUILT/android-beta.json; [ -f "$FEED_ANDROID" ] || FEED_ANDROID=$EXIST/android-beta.json

{
  echo "**Test build ${VERSION}** — for testers. Not a release: stable users never get this."
  echo
  notes=$(node -e 'import("./scripts/beta-feed.mjs").then(m=>console.log(m.cleanNotes(require("fs").readFileSync(process.argv[1],"utf8"))))' "$WORK/notes.txt")
  if [ -n "$notes" ]; then printf '%s\n\n' "$notes"; fi
  echo "Install the first one by hand (Windows on ARM: the \`_arm64-setup.exe\`; Android: the \`.apk\`); after that the app updates itself. See TESTING.md."
  echo
  echo "Built from ${SHA} on the DGX/RTX (scripts/publish-beta-local.sh), not by beta.yml."
} > "$WORK/body.md"

say "assets to publish:"
for f in "$BUILT"/*; do printf '    %-44s %12s  %s\n' "$(basename "$f")" "$(stat -c %s "$f")" "$(sha256sum "$f" | cut -c1-16)"; done
if [ -f "$BUILT/latest.json" ]; then
  say "latest.json (signatures shortened):"
  node -e 'const j=require(process.argv[1]); for (const p of Object.values(j.platforms)) p.signature=p.signature.slice(0,24)+"…"; console.log(JSON.stringify(j,null,2))' "$BUILT/latest.json" | sed 's/^/    /'
fi
[ -f "$BUILT/android-beta.json" ] && { say "android-beta.json:"; sed 's/^/    /' "$BUILT/android-beta.json"; }

# ------------------------------------------------------------------ 5. publish
STEP="publish"
if [ "$STABLE" = 0 ]; then
  # Assets the release will no longer need once the feeds are replaced (beta.yml's sweep).
  if [ "$EXISTS" = 1 ]; then node -e 'for (const a of require(process.argv[1]).assets) console.log(a.name)' "$WORK/live-release.json" > "$WORK/assets-before.txt"; else : > "$WORK/assets-before.txt"; fi
  { cat "$WORK/assets-before.txt"; for f in "$BUILT"/*; do basename "$f"; done; } | sort -u > "$WORK/assets-after.txt"
  node scripts/beta-feed.mjs stale "$FEED_LATEST" "$FEED_ANDROID" "$WORK/assets-after.txt" > "$WORK/stale.txt"
  say "stale assets that would go: $(tr '\n' ' ' < "$WORK/stale.txt")"
fi

# The builds took a while: the world must be as it was when this run looked (no CI run since,
# no other publish, the same assets), or the feeds merged above are stale.
if [ "$STABLE" = 0 ]; then
  [ "$(beta_busy)" = 0 ] || die "a beta.yml run started while this one built; nothing written. Re-run after it"
fi
snapshot > "$WORK/live-release-now.json"
same=$(node -e 'const f=(p)=>{const t=require("fs").readFileSync(p,"utf8").trim(); if(t==="missing") return t; const r=JSON.parse(t); return JSON.stringify([r.tagName,r.isPrerelease,r.isDraft,r.assets.map(a=>[a.name,a.digest||a.size,a.updatedAt]).sort()])}; console.log(f(process.argv[1])===f(process.argv[2])?1:0)' "$WORK/live-release.json" "$WORK/live-release-now.json")
[ "$same" = 1 ] || die "release $REL_TAG changed while this run built (another publish?); nothing written. Re-run to merge with what is there now"
# --republish (same version): asset names do not change, so a different file under a live name would
# break the feed that still names it until the new feed lands. Only identical bytes may be re-uploaded.
if [ "$EXISTS" = 1 ]; then
  for f in "$BUILT"/*; do
    n=$(basename "$f"); case "$n" in latest.json|android-beta.json) continue ;; esac
    live=$(node -e 'const a=require(process.argv[1]).assets.find(a=>a.name===process.argv[2]); console.log(a ? (a.digest||"present") : "")' "$WORK/live-release.json" "$n")
    [ -n "$live" ] || continue
    [ "$live" = "sha256:$(sha256sum "$f" | cut -d' ' -f1)" ] || die "$n is already on the release with other bytes ($live): publish a new N instead of replacing a live file"
  done
fi

if [ "$DRY" = 0 ]; then
  # Backup first: the release as it is, every asset, so --rollback can put it back.
  BACKUP="$WORK/backup-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$BACKUP/assets"
  if [ "$EXISTS" = 1 ]; then
    tsha=$(gh api "repos/$REPO_SLUG/commits/$REL_TAG" --jq .sha)
    node -e 'const r=require(process.argv[1]); r.targetSha=process.argv[2]; console.log(JSON.stringify(r,null,2))' "$WORK/live-release.json" "$tsha" > "$BACKUP/release.json"
    if [ "$STABLE" = 1 ]; then
      gh release download "$REL_TAG" -R "$REPO_SLUG" -p latest.json -D "$BACKUP/assets"
    else
      gh release download "$REL_TAG" -R "$REPO_SLUG" -D "$BACKUP/assets"
    fi
    say "backup: $BACKUP ($(ls "$BACKUP/assets" | wc -l) assets)"
  fi
fi

if [ "$STABLE" = 1 ]; then
  files=("$BUILT/$WIN_NAME" "$BUILT/$WIN_NAME.sig")
  gh_write "$STABLE_TAG" release upload "$STABLE_TAG" -R "$REPO_SLUG" --clobber "${files[@]}"
  STATE="$STABLE_TAG: ARM64 installer + .sig uploaded, latest.json NOT yet changed (stable users unaffected)"
  gh_write "$STABLE_TAG" release upload "$STABLE_TAG" -R "$REPO_SLUG" --clobber "$BUILT/latest.json"
  STATE="$STABLE_TAG: latest.json now has windows-aarch64"
else
  if [ "$EXISTS" = 1 ]; then
    # Move the tag without deleting it (deleting a published release's tag makes it a draft).
    gh_write "$BETA_TAG" api -X PATCH "repos/$REPO_SLUG/git/refs/tags/$BETA_TAG" -f sha="$SHA" -F force=true >/dev/null
    STATE="tag '$BETA_TAG' moved to $S8; the release's title and notes are still the old ones, the feeds too (clients unaffected)"
    gh_write "$BETA_TAG" release edit "$BETA_TAG" -R "$REPO_SLUG" --prerelease --latest=false --draft=false \
      --title "Yames test build ${VERSION}" --notes-file "$WORK/body.md" >/dev/null
  else
    gh_write "$BETA_TAG" release create "$BETA_TAG" -R "$REPO_SLUG" --prerelease --latest=false --target "$SHA" \
      --title "Yames test build ${VERSION}" --notes-file "$WORK/body.md" >/dev/null
  fi
  STATE="release '$BETA_TAG' retitled $VERSION and its tag moved to $S8; feeds still the old ones (clients unaffected)"
  # Installers first, the feeds last: a feed never names an asset that is not there yet.
  # One already live with our bytes (a --republish) is left alone: --clobber deletes before it
  # uploads, so re-uploading it would take a file a live feed names away for the upload's length.
  files=(); for f in "$BUILT"/*; do
    n=$(basename "$f"); case "$n" in latest.json|android-beta.json) continue ;; esac
    live=$(node -e 'const a=require(process.argv[1]).assets; const x=Array.isArray(a)&&a.find(a=>a.name===process.argv[2]); console.log(x ? (x.digest||"") : "")' "$WORK/live-release-now.json" "$n" 2>/dev/null || true)
    if [ -n "$live" ] && [ "$live" = "sha256:$(sha256sum "$f" | cut -d' ' -f1)" ]; then say "  $n: already live with these bytes, not uploaded again"; else files+=("$f"); fi
  done
  [ ${#files[@]} -eq 0 ] || gh_write "$BETA_TAG" release upload "$BETA_TAG" -R "$REPO_SLUG" --clobber "${files[@]}"
  finish="the same command with$( [ "$DO_WIN" = 0 ] || echo " --windows-file $WIN_FILE")$( [ "$DO_ANDROID" = 0 ] || echo " --apk $STAGE/$APK_NAME") (the same bytes; add --republish once a feed is at $VERSION), or --rollback ${BACKUP:-<backup>}"
  STATE="new installers uploaded; feeds still the old ones (clients unaffected). To finish: $finish"
  for f in "$BUILT/latest.json" "$BUILT/android-beta.json"; do
    [ -f "$f" ] || continue
    # --clobber deletes the live feed BEFORE it uploads: if this upload fails, that feed is gone
    # (installed apps then fail their check quietly) until a re-run or a rollback puts one back.
    prev=$STATE
    STATE="$prev; uploading $(basename "$f"): if this failed, the old $(basename "$f") may be GONE from the release. To fix: $finish"
    gh_write "$BETA_TAG" release upload "$BETA_TAG" -R "$REPO_SLUG" --clobber "$f"
    STATE="$prev; $(basename "$f") now $VERSION"
  done
  STATE="feeds published at $VERSION; old assets may remain"
  while IFS= read -r n; do
    [ -n "$n" ] || continue
    say "removing stale $n"
    gh_write "$BETA_TAG" release delete-asset "$BETA_TAG" "$n" -R "$REPO_SLUG" -y
  done < "$WORK/stale.txt"
  STATE="published $VERSION"
fi

# ------------------------------------------------------------------ 6. verify
STEP="verify"
VER="$WORK/verify"; rm -rf "$VER"; mkdir -p "$VER"
if [ "$DRY" = 1 ]; then
  say "verify (dry run: the local files, as the apps would read them once published)"
  src_of() { cp "$BUILT/$1" "$VER/$1"; }
else
  say "verify: fresh downloads from the URLs the apps read"
  src_of() {
    if [ "$STABLE" = 1 ]; then curl -fsSL --retry 3 -o "$VER/$1" "https://github.com/$REPO_SLUG/releases/download/$STABLE_TAG/$1"
    else curl -fsSL --retry 3 -o "$VER/$1" "$BETA_BASE/$1"; fi
  }
fi
if [ "$DO_WIN" = 1 ]; then
  src_of latest.json
  if [ "$STABLE" = 0 ]; then node scripts/beta-feed.mjs check-feed "$VER/latest.json" "$VERSION" windows-arm64 | sed 's/^/    /'; fi
  url=$(node -p 'require(process.argv[1]).platforms["windows-aarch64-nsis"].url' "$VER/latest.json")
  node -p 'require(process.argv[1]).platforms["windows-aarch64-nsis"].signature' "$VER/latest.json" > "$VER/feed.sig"
  if [ "$DRY" = 1 ]; then
    [ "$url" = "$( [ "$STABLE" = 1 ] && echo "https://github.com/$REPO_SLUG/releases/download/$STABLE_TAG/$WIN_NAME" || echo "$BETA_BASE/$WIN_NAME")" ] || die "feed url $url"
    cp "$BUILT/$WIN_NAME" "$VER/$WIN_NAME"
  else
    curl -fsSL --retry 3 -o "$VER/$WIN_NAME" "$url"
  fi
  [ "$(sha256sum < "$VER/$WIN_NAME")" = "$(sha256sum < "$BUILT/$WIN_NAME")" ] || die "the installer the feed names is not the one signed"
  say "windows-aarch64: $url"
  node scripts/beta-feed.mjs verify "$VER/$WIN_NAME" "@$VER/feed.sig" "$PUBKEY" | sed 's/^/    /'
fi
if [ "$DO_ANDROID" = 1 ]; then
  src_of android-beta.json
  aurl=$(node -p 'require(process.argv[1]).url' "$VER/android-beta.json")
  asum=$(node -p 'require(process.argv[1]).sha256' "$VER/android-beta.json")
  [ "$(node -p 'require(process.argv[1]).version' "$VER/android-beta.json")" = "$VERSION" ] || die "android-beta.json is not $VERSION"
  [ "$aurl" = "$BETA_BASE/$APK_NAME" ] || die "android-beta.json url $aurl"
  if [ "$DRY" = 1 ]; then cp "$BUILT/$APK_NAME" "$VER/$APK_NAME"; else curl -fsSL --retry 3 -o "$VER/$APK_NAME" "$aurl"; fi
  [ "$(sha256sum "$VER/$APK_NAME" | cut -d' ' -f1)" = "$asum" ] || die "the APK's sha256 is not the feed's"
  say "android: $aurl sha256 matches the feed"
fi
if [ "$DRY" = 0 ] && [ "$STABLE" = 0 ]; then
  gh release view "$BETA_TAG" -R "$REPO_SLUG" --json isPrerelease,isDraft,tagName,assets --jq '{isPrerelease,isDraft,tagName,assets:[.assets[].name]}' | sed 's/^/    /'
  node -e 'const r=JSON.parse(process.argv[1]); if(!r.isPrerelease||r.isDraft) process.exit(1)' "$(gh release view "$BETA_TAG" -R "$REPO_SLUG" --json isPrerelease,isDraft)" \
    || { STATE="PUBLISHED BUT '$BETA_TAG' IS NOT A PRE-RELEASE: run gh release edit beta --prerelease --latest=false NOW"; false; }
fi
now_latest=$(latest_tag)
[ "$now_latest" = "$LATEST_BEFORE" ] || { STATE="releases/latest moved from $LATEST_BEFORE to $now_latest: STABLE USERS ARE AFFECTED, fix the release flags now"; false; }
say "releases/latest is still $now_latest (the stable feed is $( [ "$STABLE" = 1 ] && echo "now with windows-aarch64" || echo untouched))"
trap - ERR
if [ "$DRY" = 1 ]; then
  say "DRY RUN done: nothing was written to GitHub. Artifacts in $BUILT"
else
  say "done: $STATE. Backup of the previous release: ${BACKUP:-none} (--rollback ${BACKUP:-<dir>})"
fi
