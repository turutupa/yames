#!/usr/bin/env bash
# The arm64 beta APK for scripts/publish-beta-local.sh, built as $BUILD_USER (dgx-delgado) in a jobq job.
#
#   job submit ... --cwd <worktree> --setenv WT=<worktree> --setenv YAMES_BETA_VERSION=1.3.1-beta.24 \
#     -- bash <this checkout>/scripts/build-apk-publish.sh
#
# It runs the commit's own scripts/build-android-local.sh, as beta.yml would, with what that script
# cannot do itself (modelled on ~dgx-delgado/scratch/yames-android/build-apk.sh, which the relay
# lanes keep using unchanged):
#   * the version is YAMES_BETA_VERSION, given whole (X.Y.Z-beta.N), not the commit's
#     "minor after tauri.conf.json": a copy of the script, in the worktree's git-ignored build/,
#     has its VERSION= line replaced. The versionCode follows from it in build.gradle.kts
#     ((X*10000 + Y*100 + Z)*10000 + N), and publish-beta-local.sh checks the result.
#   * its own CARGO_TARGET_DIR, used by this worktree only. Tauri's build script writes
#     gen/android/app/src/main/java/.../generated/*.kt and app/proguard-tauri.pro into the worktree,
#     but it does not rerun when only the worktree path changes, so a target shared with another
#     worktree leaves a new one without TauriActivity.kt (MainActivity.kt then fails to compile).
#     If those files are missing anyway, its run fingerprint is removed so it runs again.
#   * the read-only SDK through a private view, every cache under $BASE, no scp (RTX_DEST empty).
# The TEST key only (build-android-local.sh refuses any other alias); its password is never printed.
set -euo pipefail

BASE=${APK_BASE:-/home/dgx-delgado/scratch/yames-android}
REAL_SDK=${REAL_SDK:-/home/dgx-personal/android-sdk}   # publish-beta-local.sh passes REAL_SDK, APK_OUT, JAVA_HOME
WT=${WT:?WT=<worktree>}
: "${YAMES_BETA_VERSION:?YAMES_BETA_VERSION=X.Y.Z-beta.N}"
[[ "$YAMES_BETA_VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+-beta\.([1-9][0-9]{0,3})$ ]] || { echo "YAMES_BETA_VERSION '$YAMES_BETA_VERSION' is not X.Y.Z-beta.N" >&2; exit 2; }
export BETA_N=${BASH_REMATCH[1]}

export HOME=${HOME:-/home/dgx-delgado}
export PATH="$HOME/.cargo/bin:/usr/local/bin:/usr/bin:/bin"
export LANG=${LANG:-C.UTF-8}
export ANDROID_HOME="$BASE/sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export NDK_SRC=${NDK_SRC:-/home/dgx-personal/android-ndk-dl/android-ndk-r26b}
export NDK_SHIM="$BASE/ndk-shim"
export X86_ROOT="$REAL_SDK/x86_64-root"
export KEY_INFO=${KEY_INFO:-/home/dgx-personal/secrets/yames-android-test.txt}
export JAVA_HOME=${JAVA_HOME:-/home/dgx-personal/tools/jdk-17.0.21+9}
export CARGO_TARGET_DIR=${APK_TARGET_DIR:-/home/dgx-delgado/scratch/yames-target-publish-apk}
export OUT_DIR=${APK_OUT:-/home/dgx-delgado/scratch/yames-test-out}
export RTX_DEST=
export NICE=${NICE:-10}
export CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS:-8}
export ANDROID_USER_HOME="$BASE/android-user-home"
export NPM_CONFIG_CACHE="$BASE/npm-cache"
export NPM_CONFIG_UPDATE_NOTIFIER=false
export YAMES_VITE_CACHE_DIR="$BASE/vite-cache"
export TMPDIR="$BASE/tmp"   # the Tauri CLI's server-addr file; /tmp's belongs to the other account

say() { printf '[%(%H:%M:%S)T] apk: %s\n' -1 "$*"; }
fail() { printf '[%(%H:%M:%S)T] apk: FAILED: %s\n' -1 "$*" >&2; exit 2; }

# --- preflight ---------------------------------------------------------------
[ -f "$WT/scripts/build-android-local.sh" ] || fail "no scripts/build-android-local.sh in $WT"
[ -e "$WT/node_modules/@tauri-apps/cli/tauri.js" ] || fail "$WT/node_modules is missing"
[ -r "$KEY_INFO" ] || fail "cannot read $KEY_INFO"
keystore=$(sed -n 's/^keystore=//p' "$KEY_INFO" | head -1)
[ -r "$keystore" ] || fail "cannot read the keystore named in $KEY_INFO"
[ -x "$JAVA_HOME/bin/javac" ] || fail "no javac at $JAVA_HOME"
command -v cargo >/dev/null || fail "no cargo on PATH"
rustup target list --installed | grep -qx aarch64-linux-android || fail "rust target aarch64-linux-android is not installed"

# --- private SDK view --------------------------------------------------------
mkdir -p "$ANDROID_HOME/ndk" "$ANDROID_HOME/build-tools" "$ANDROID_HOME/platforms" \
  "$ANDROID_USER_HOME" "$NPM_CONFIG_CACHE" "$YAMES_VITE_CACHE_DIR" "$OUT_DIR" "$CARGO_TARGET_DIR" "$TMPDIR"
for name in cmdline-tools licenses platform-tools x86_64-root; do ln -sfn "$REAL_SDK/$name" "$ANDROID_HOME/$name"; done
for group in build-tools platforms; do
  for entry in "$REAL_SDK/$group"/*; do ln -sfn "$entry" "$ANDROID_HOME/$group/$(basename "$entry")"; done
done

# --- the commit's script, with an empty RTX_DEST and the version given -------
cd "$WT"
mkdir -p build
runner="$WT/build/build-android-publish.sh"
sed -e 's/^: "\${RTX_DEST:=/: "${RTX_DEST=/' \
    -e 's/^VERSION=\$(node -e .*betaVersion.*$/VERSION="$YAMES_BETA_VERSION"/' \
  scripts/build-android-local.sh > "$runner"
grep -q '^: "\${RTX_DEST=' "$runner" || fail "could not neutralise the RTX_DEST default in $runner"
[ "$(grep -c '^VERSION="\$YAMES_BETA_VERSION"$' "$runner")" = 1 ] && ! grep -q 'betaVersion' "$runner" \
  || fail "could not set the version in $runner (the commit's build-android-local.sh changed its VERSION= line)"

# --- Tauri's generated Android files -----------------------------------------
gen=src-tauri/gen/android/app
have_gen() { [ -f "$gen/proguard-tauri.pro" ] && [ -n "$(find "$gen/src/main/java" -path '*/generated/TauriActivity.kt' 2>/dev/null | head -1)" ]; }
if ! have_gen; then
  # Its build script last ran for another worktree (or never): make cargo run it again.
  n=$(find "$CARGO_TARGET_DIR" \( -path '*/build/tauri/*/fingerprint/run-build-script-build-script-build*' \
        -o -regextype posix-extended -regex '.*/\.fingerprint/tauri-[0-9a-f]{16}/run-build-script-build-script-build.*' \) \
        -print -delete | wc -l) || fail "could not remove tauri's build-script fingerprints in $CARGO_TARGET_DIR"
  say "the generated Tauri files are not in this worktree: $n run fingerprint(s) of tauri's build script removed"
fi

# --- gradle's old APKs ---------------------------------------------------------
# Gradle leaves an up-to-date APK as it is. When this version was built before, that APK is older
# than the run's overlay and build-android-local.sh's `find -newer "$overlay"` rejects it
# ("no signed APK found"). Start every build from an empty outputs folder.
rm -rf "$gen/build/outputs/apk"

say "worktree $WT at $(git rev-parse --short HEAD), version $YAMES_BETA_VERSION, target $CARGO_TARGET_DIR"
t0=$(date +%s)
bash "$runner"

have_gen || fail "the build did not write $gen/proguard-tauri.pro and generated/TauriActivity.kt"
apk=$(ls -t "$OUT_DIR"/Yames_"$YAMES_BETA_VERSION"_arm64_"$(git rev-parse --short HEAD)".apk | head -1) || fail "no APK for $YAMES_BETA_VERSION in $OUT_DIR"
[ -n "$apk" ] || fail "no APK for $YAMES_BETA_VERSION in $OUT_DIR"
export QEMU_LD_PREFIX="$X86_ROOT"
say "APK $apk"
say "size $(stat -c %s "$apk") bytes, sha256 $(sha256sum "$apk" | cut -d' ' -f1)"
"$ANDROID_HOME/build-tools/35.0.0/aapt2" dump badging "$apk" | grep -m1 '^package:' || true
PATH="$JAVA_HOME/bin:$PATH" "$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --print-certs "$apk" | grep -E 'certificate DN|SHA-256 digest' || true
say "done in $(( ($(date +%s) - t0) / 60 )) min"
