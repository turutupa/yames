/**
 * beta.yml must never publish a version at or below the live feed's, and must not drop the
 * Windows ARM64 entry it never builds (card #155: CI would publish 1.3.0-beta.N under the local
 * 1.3.1-beta.24, and lose windows-aarch64).
 */
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as script from "../../scripts/beta-feed.mjs";

const ROOT = resolve(__dirname, "../..");

describe("semver precedence", () => {
  it("orders betas, local builds and releases the way the updater does", () => {
    const c = script.compareVersions;
    expect(c("1.3.0-beta.25", "1.3.1-beta.24")).toBe(-1);
    expect(c("1.3.1-beta.25", "1.3.1-beta.24")).toBe(1);
    expect(c("1.3.1-beta.9", "1.3.1-beta.10")).toBe(-1);
    expect(c("1.3.1-beta.24", "1.3.1-beta.24")).toBe(0);
    expect(c("1.3.1", "1.3.1-beta.24")).toBe(1);
    expect(c("1.3.1-beta.2", "1.3.1-local.1")).toBe(-1);
    expect(() => c("x", "1.0.0")).toThrow();
  });
});

describe("only up", () => {
  const live = { version: "1.3.1-beta.24", platforms: {} };
  it("refuses a version at or below either live feed", () => {
    expect(() => script.assertNewer("1.3.0-beta.25", live, null)).toThrow(/1\.3\.1-beta\.24/);
    expect(() => script.assertNewer("1.3.1-beta.24", live, null)).toThrow();
    expect(() => script.assertNewer("1.3.1-beta.25", { version: "1.3.1-beta.20" }, { version: "1.3.1-beta.26" })).toThrow(
      /android-beta\.json/,
    );
  });
  it("lets a higher version through, and a first publish", () => {
    expect(() => script.assertNewer("1.3.1-beta.25", live, { version: "1.3.1-beta.24" })).not.toThrow();
    expect(() => script.assertNewer("1.3.0-beta.1", null, null)).not.toThrow();
  });
  it("the CLI exits non-zero when the feed would go down", () => {
    const dir = mkdtempSync(join(tmpdir(), "yames-newer-"));
    try {
      writeFileSync(join(dir, "latest.json"), JSON.stringify(live));
      const run = (v: string) =>
        spawnSync("node", ["scripts/beta-feed.mjs", "newer", v, join(dir, "latest.json"), join(dir, "none.json")], {
          cwd: ROOT,
          encoding: "utf8",
        });
      expect(run("1.3.0-beta.25").status).toBe(1);
      expect(run("1.3.1-beta.25").status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the Windows ARM64 entry", () => {
  const arm = {
    signature: "sig-arm",
    url: script.assetUrl("Yames_1.3.1-beta.24_arm64-setup.exe"),
  };
  const liveFeed = {
    version: "1.3.1-beta.24",
    platforms: {
      "windows-aarch64": arm,
      "windows-aarch64-nsis": arm,
      "windows-x86_64": { signature: "old", url: script.assetUrl("Yames_1.3.1-beta.24_x64-setup.exe") },
    },
  };
  const win = {
    label: "windows",
    version: "1.3.1-beta.25",
    files: ["Yames_1.3.1-beta.25_x64-setup.exe"],
    platforms: {
      "windows-x86_64": { signature: "new", url: script.assetUrl("Yames_1.3.1-beta.25_x64-setup.exe") },
      "windows-x86_64-nsis": { signature: "new", url: script.assetUrl("Yames_1.3.1-beta.25_x64-setup.exe") },
    },
  };

  it("is kept when the run does not build it; older entries of built platforms are not", () => {
    const merged = script.mergeLatest({ version: "1.3.1-beta.25", notes: "", fragments: [win], existing: liveFeed });
    expect(merged.platforms["windows-aarch64"]).toEqual(arm);
    expect(merged.platforms["windows-aarch64-nsis"]).toEqual(arm);
    expect(merged.platforms["windows-x86_64"].signature).toBe("new");
    // and the sweep keeps the installer it points at
    expect(script.staleAssets(["Yames_1.3.1-beta.24_arm64-setup.exe"], merged, null)).toEqual([]);
  });

  it("is replaced when a fragment carries it", () => {
    const armNew = { signature: "arm-new", url: script.assetUrl("Yames_1.3.1-beta.25_arm64-setup.exe") };
    const frag = {
      label: "windows-arm64",
      version: "1.3.1-beta.25",
      files: [],
      platforms: { "windows-aarch64": armNew, "windows-aarch64-nsis": armNew },
    };
    const merged = script.mergeLatest({ version: "1.3.1-beta.25", notes: "", fragments: [win, frag], existing: liveFeed });
    expect(merged.platforms["windows-aarch64"]).toEqual(armNew);
  });
});

describe("beta.yml", () => {
  const yml = readFileSync(join(ROOT, ".github/workflows/beta.yml"), "utf8");
  const job = (name: string) => {
    const start = yml.indexOf(`\n  ${name}:\n`);
    const next = yml.slice(start + 1).search(/\n  [a-z]+:\n/);
    return yml.slice(start, next < 0 ? undefined : start + 1 + next);
  };

  it("checks the live feed before building, and again before publishing", () => {
    expect(job("prepare")).toMatch(/beta-live-feed\.sh[\s\S]*beta-feed\.mjs newer "\$VERSION"/);
    const publish = job("publish");
    const check = publish.search(/beta-feed\.mjs newer "\$VERSION"/);
    expect(check).toBeGreaterThan(0);
    expect(check).toBeLessThan(publish.indexOf("beta-feed.mjs latest"));
    // never merge blind
    expect(publish).not.toMatch(/gh release download beta[^\n]*\|\| true/);
  });
});

// The script only ever runs on the Linux CI runners. On Windows, `bash` is usually WSL's
// launcher, which strips the backslashes from a Windows path and does not see the stub `gh`
// this test puts on PATH, so the cases cannot run there (RTX gate, wave3 34bc12ea: exit 127).
describe.skipIf(process.platform === "win32")("scripts/ci/beta-live-feed.sh", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  function run(ghBody: string) {
    const root = mkdtempSync(join(tmpdir(), "yames-live-feed-"));
    dirs.push(root);
    mkdirSync(join(root, "bin"));
    writeFileSync(join(root, "bin/gh"), `#!/usr/bin/env bash\n${ghBody}\n`);
    chmodSync(join(root, "bin/gh"), 0o755);
    const out = join(root, "live");
    const r = spawnSync("bash", [join(ROOT, "scripts/ci/beta-live-feed.sh"), out], {
      cwd: root,
      env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}` },
      encoding: "utf8",
    });
    return { r, out };
  }

  it("downloads the feeds the release has", () => {
    const { r, out } = run(`
if [ "$2" = view ]; then printf 'latest.json\\nYames_x.exe\\n'; exit 0; fi
if [ "$2" = download ]; then echo '{"version":"1.3.1-beta.24"}' > "$7/$5"; exit 0; fi
exit 9`);
    expect(r.status, r.stderr).toBe(0);
    expect(existsSync(join(out, "latest.json"))).toBe(true);
    expect(existsSync(join(out, "android-beta.json"))).toBe(false);
  });
  it("is fine without a release", () => {
    const { r } = run(`echo 'release not found' >&2; exit 1`);
    expect(r.status).toBe(0);
  });
  it("fails when the release cannot be read", () => {
    const { r } = run(`echo 'HTTP 502' >&2; exit 1`);
    expect(r.status).toBe(1);
  });
});
