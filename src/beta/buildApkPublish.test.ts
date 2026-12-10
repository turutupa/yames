/**
 * scripts/build-apk-publish.sh with a stand-in for the commit's build-android-local.sh.
 *
 * Gradle leaves an up-to-date APK where it is, so when the same version was built before, the APK in
 * src-tauri/gen/android/app/build/outputs/apk is older than this run's overlay and the build script's
 * `find -newer "$overlay"` finds nothing ("no signed APK found"). build-apk-publish.sh must clear that
 * folder before it builds (card #165).
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = resolve(__dirname, "../../scripts/build-apk-publish.sh");
const VERSION = "1.3.1-beta.24";
const APK_DIR = "src-tauri/gen/android/app/build/outputs/apk/universal/release";

// The parts of build-android-local.sh that matter here, its VERSION= and RTX_DEST lines kept as
// build-apk-publish.sh rewrites them; "gradle" keeps an APK that is already there, as an
// up-to-date task does.
const FAKE_BUILD = `#!/usr/bin/env bash
set -euo pipefail
: "\${RTX_DEST:=host:/nowhere}"
VERSION=$(node -e "import('./scripts/beta-feed.mjs').then(m=>console.log(m.betaVersion('$stable',$BETA_N)))")
overlay="$CARGO_TARGET_DIR/local-beta.conf.json"
mkdir -p "$CARGO_TARGET_DIR" "$OUT_DIR"
echo '{}' > "$overlay"
sha=$(git rev-parse --short HEAD)
echo "building $VERSION from $sha"
out=${APK_DIR}
[ -f "$out/app-universal-release.apk" ] || { mkdir -p "$out"; echo "apk $VERSION" > "$out/app-universal-release.apk"; }
apk=$(find src-tauri/gen/android/app/build/outputs/apk -name '*.apk' ! -name '*unsigned*' -newer "$overlay" | sort | head -1)
[ -n "$apk" ] || { echo "no signed APK found" >&2; exit 1; }
cp "$apk" "$OUT_DIR/Yames_\${VERSION}_arm64_\${sha}.apk"
`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function exe(path: string, body: string) {
  writeFileSync(path, body);
  chmodSync(path, 0o755);
}

function setup() {
  const root = mkdtempSync(join(tmpdir(), "yames-apk-publish-"));
  dirs.push(root);
  const home = join(root, "home");
  const wt = join(root, "wt");
  const sdk = join(root, "sdk");
  const jdk = join(root, "jdk");
  mkdirSync(join(home, ".cargo/bin"), { recursive: true });
  exe(join(home, ".cargo/bin/cargo"), "#!/bin/sh\nexit 0\n");
  exe(join(home, ".cargo/bin/rustup"), "#!/bin/sh\necho aarch64-linux-android\n");
  mkdirSync(join(jdk, "bin"), { recursive: true });
  exe(join(jdk, "bin/javac"), "#!/bin/sh\nexit 0\n");
  for (const d of ["build-tools/35.0.0", "platforms/android-34", "cmdline-tools", "licenses", "platform-tools", "x86_64-root"])
    mkdirSync(join(sdk, d), { recursive: true });
  writeFileSync(join(root, "test.keystore"), "");
  writeFileSync(join(root, "key.txt"), `keystore=${join(root, "test.keystore")}\nalias=yames-test\n`);

  mkdirSync(join(wt, "scripts"), { recursive: true });
  mkdirSync(join(wt, "node_modules/@tauri-apps/cli"), { recursive: true });
  writeFileSync(join(wt, "node_modules/@tauri-apps/cli/tauri.js"), "");
  exe(join(wt, "scripts/build-android-local.sh"), FAKE_BUILD);
  // Tauri's generated files are there, so the fingerprint step is not exercised
  const gen = join(wt, "src-tauri/gen/android/app");
  mkdirSync(join(gen, "src/main/java/com/yames/generated"), { recursive: true });
  writeFileSync(join(gen, "proguard-tauri.pro"), "");
  writeFileSync(join(gen, "src/main/java/com/yames/generated/TauriActivity.kt"), "");
  writeFileSync(join(wt, ".gitignore"), "node_modules\nbuild\nsrc-tauri/gen/android/app/build\n");
  const git = (...a: string[]) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...a], { cwd: wt, encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-qm", "wt");

  const env = {
    PATH: "/usr/bin:/bin",
    HOME: home,
    WT: wt,
    YAMES_BETA_VERSION: VERSION,
    APK_BASE: join(root, "base"),
    REAL_SDK: sdk,
    KEY_INFO: join(root, "key.txt"),
    JAVA_HOME: jdk,
    APK_TARGET_DIR: join(root, "target"),
    APK_OUT: join(root, "out"),
    NICE: "0",
  };
  return { wt, env, out: join(root, "out") };
}

const run = (wt: string, env: Record<string, string>) =>
  spawnSync("bash", [SCRIPT], { cwd: wt, env, encoding: "utf8", timeout: 60_000 });

describe("build-apk-publish.sh", () => {
  it("builds", () => {
    const { wt, env, out } = setup();
    const r = run(wt, env);
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(readdirSync(out).some((f) => f.startsWith(`Yames_${VERSION}_arm64_`))).toBe(true);
  });

  it("builds again when an APK of the same version is already in gradle's outputs (#165)", () => {
    const { wt, env, out } = setup();
    // left by an earlier build of this version, so gradle would call it up to date
    const stale = join(wt, APK_DIR, "app-universal-release.apk");
    mkdirSync(join(wt, APK_DIR), { recursive: true });
    writeFileSync(stale, `apk ${VERSION}`);
    const old = new Date(Date.now() - 3600_000);
    utimesSync(stale, old, old);

    const r = run(wt, env);
    expect(r.stderr).not.toContain("no signed APK found");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(readdirSync(out).some((f) => f.startsWith(`Yames_${VERSION}_arm64_`))).toBe(true);
  });
});
