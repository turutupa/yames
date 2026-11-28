#!/usr/bin/env node
/**
 * The beta (test-build) feed: the pieces `.github/workflows/beta.yml` needs,
 * in one place so they can be unit-tested (`src/beta/betaFeed.test.ts`).
 *
 * The feed is ONE rolling GitHub pre-release, tagged `beta`. Its assets are
 * replaced on every run, and two of them are read by the apps:
 *
 *   latest.json        tauri-plugin-updater's manifest, for the desktop betas
 *   android-beta.json  { version, versionCode, url, sha256, size, notes }
 *
 * Both are served from `releases/download/beta/<name>`, which GitHub resolves
 * to the release whose tag is `beta` whether or not it is a pre-release (it
 * is how neovim's rolling `nightly` is downloaded). A pre-release is never
 * `releases/latest`, so the stable feed (`releases/latest/download/
 * latest.json`), winget and Homebrew never see any of it.
 *
 *   node scripts/beta-feed.mjs version <stableVersion> <runNumber>
 *   node scripts/beta-feed.mjs overlay <betaVersion> <outFile> [--unsigned]
 *   node scripts/beta-feed.mjs collect <label> <betaVersion> <bundleDir> <outDir> [--stable]
 *   node scripts/beta-feed.mjs latest <betaVersion> <notesFile> <fragmentsDir> <existingLatest|-> <outFile>
 *   node scripts/beta-feed.mjs android <betaVersion> <versionCode> <apk> <notesFile> <outFile>
 *   node scripts/beta-feed.mjs stale <latest.json|-> <android-beta.json|-> <assetNamesFile>
 *   node scripts/beta-feed.mjs verify <file> <signature (base64 .sig content) | @sigFile> <pubkey|@tauri.conf.json>
 *   node scripts/beta-feed.mjs stable-latest <version> <fragmentsDir> <existingLatest> <outFile>
 *   node scripts/beta-feed.mjs check-feed <latest.json> <betaVersion> [label...]
 *   node scripts/beta-feed.mjs compare <a> <b>     prints -1, 0 or 1 (semver precedence)
 *
 * `windows-arm64`, `verify`, `stable-latest` and `check-feed` are for
 * scripts/publish-beta-local.sh (an ARM64 installer built on a PC, signed on
 * the DGX); beta.yml does not use them.
 */
import { createHash, createPublicKey, verify as cryptoVerify } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = "turutupa/yames";
export const BETA_TAG = "beta";
export const BETA_DOWNLOAD_BASE = `https://github.com/${REPO}/releases/download/${BETA_TAG}/`;
export const BETA_LATEST_JSON_URL = `${BETA_DOWNLOAD_BASE}latest.json`;
export const ANDROID_FEED_NAME = "android-beta.json";

/** "1.2.2" -> [1, 2, 2]; anything that is not three numbers throws. */
function parseCore(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-.*)?$/.exec(String(version).trim());
  if (!m) throw new Error(`not a version: ${version}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * The beta version: the minor after the current stable, `-beta.N`.
 * 1.2.2 + run 57 -> 1.3.0-beta.57. N must be a positive integer.
 */
export function betaVersion(stableVersion, runNumber) {
  const [major, minor] = parseCore(stableVersion);
  const n = Number(runNumber);
  if (!Number.isInteger(n) || n < 1 || n > 9999) {
    throw new Error(`beta build number must be 1..9999, got ${runNumber}`);
  }
  return `${major}.${minor + 1}.0-beta.${n}`;
}

/**
 * The Android versionCode a beta carries — the same formula as
 * `gen/android/app/build.gradle.kts` (the workflow checks the built APK
 * against this): stable code of X.Y.Z, times 10000, plus N.
 */
export function betaVersionCode(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)-beta\.(\d+)$/.exec(String(version).trim());
  if (!m) throw new Error(`not a beta version: ${version}`);
  const [major, minor, patch, n] = m.slice(1).map(Number);
  if (minor >= 100 || patch >= 100 || n < 1 || n > 9999) {
    throw new Error(`beta version out of range: ${version}`);
  }
  const code = (major * 10000 + minor * 100 + patch) * 10000 + n;
  if (code > 2_100_000_000) throw new Error(`versionCode ${code} is over Play's ceiling`);
  return code;
}

/**
 * The `--config` overlay a beta build is made with. Stable's file is never edited.
 * `unsigned`: no updater signature at build time (a local build on a PC
 * without the key; scripts/publish-beta-local.sh signs the installer after).
 */
export function betaOverlay(version, { unsigned = false } = {}) {
  const overlay = {
    version,
    plugins: { updater: { endpoints: [BETA_LATEST_JSON_URL] } },
  };
  if (unsigned) overlay.bundle = { createUpdaterArtifacts: false };
  return overlay;
}

export function assetUrl(name) {
  return BETA_DOWNLOAD_BASE + encodeURIComponent(name);
}

/**
 * What each desktop build label contributes: which bundle file is the
 * updater artifact, what it is uploaded as, and which latest.json keys point
 * at it (`{os}-{arch}-{installer}` first, then `{os}-{arch}`, which is the
 * order tauri-plugin-updater looks them up in). `extra` are installers a
 * tester downloads by hand that the updater does not use.
 */
const LABELS = {
  windows: {
    dir: "nsis",
    match: (f) => f.endsWith("-setup.exe"),
    keys: ["windows-x86_64-nsis", "windows-x86_64"],
  },
  // Built locally (scripts/build-windows-arm64.ps1), not by beta.yml.
  "windows-arm64": {
    dir: "nsis",
    match: (f) => f.endsWith("-setup.exe"),
    keys: ["windows-aarch64-nsis", "windows-aarch64"],
  },
  linux: {
    dir: "appimage",
    match: (f) => f.endsWith(".AppImage"),
    keys: ["linux-x86_64-appimage", "linux-x86_64"],
  },
  "macos-aarch64": {
    dir: "macos",
    match: (f) => f.endsWith(".app.tar.gz"),
    // Both macOS builds produce `Yames.app.tar.gz`; one release cannot hold
    // two assets of one name.
    rename: (v) => `Yames_${v}_aarch64.app.tar.gz`,
    keys: ["darwin-aarch64-app", "darwin-aarch64"],
    extra: { dir: "dmg", match: (f) => f.endsWith(".dmg") },
  },
  "macos-x86_64": {
    dir: "macos",
    match: (f) => f.endsWith(".app.tar.gz"),
    rename: (v) => `Yames_${v}_x64.app.tar.gz`,
    keys: ["darwin-x86_64-app", "darwin-x86_64"],
    extra: { dir: "dmg", match: (f) => f.endsWith(".dmg") },
  },
};

export const DESKTOP_LABELS = Object.keys(LABELS);

function only(dir, match, what) {
  const found = existsSync(dir) ? readdirSync(dir).filter(match) : [];
  if (found.length !== 1) {
    throw new Error(`expected exactly one ${what} in ${dir}, found ${found.length}: ${found.join(", ")}`);
  }
  return join(dir, found[0]);
}

/**
 * Copy one build's updater artifact (+ any hand-installable extra) into
 * `outDir` under its release name, and write `fragment-<label>.json` with the
 * latest.json entries for it. The signature is the `.sig` tauri wrote next to
 * the artifact, signed with TAURI_SIGNING_PRIVATE_KEY.
 */
export function stableAssetUrl(version, name) {
  return `https://github.com/${REPO}/releases/download/v${version}/${encodeURIComponent(name)}`;
}

export function collect(label, version, bundleDir, outDir, { stable = false } = {}) {
  const spec = LABELS[label];
  if (!spec) throw new Error(`unknown desktop label: ${label}`);
  mkdirSync(outDir, { recursive: true });
  const artifact = only(join(bundleDir, spec.dir), spec.match, `${label} updater artifact`);
  const sigPath = `${artifact}.sig`;
  if (!existsSync(sigPath)) {
    throw new Error(`${artifact} has no .sig: was TAURI_SIGNING_PRIVATE_KEY set?`);
  }
  const name = spec.rename ? spec.rename(version) : basename(artifact);
  if (!name.includes(version)) {
    throw new Error(`${name} does not carry the version ${version}; the --config overlay did not apply`);
  }
  copyFileSync(artifact, join(outDir, name));
  const signature = readFileSync(sigPath, "utf8").trim();
  const platforms = {};
  const url = stable ? stableAssetUrl(version, name) : assetUrl(name);
  for (const key of spec.keys) platforms[key] = { signature, url };
  const files = [name];
  if (spec.extra) {
    const extra = only(join(bundleDir, spec.extra.dir), spec.extra.match, `${label} installer`);
    copyFileSync(extra, join(outDir, basename(extra)));
    files.push(basename(extra));
  }
  const fragment = { label, version, platforms, files };
  writeFileSync(join(outDir, `fragment-${label}.json`), JSON.stringify(fragment, null, 2) + "\n");
  return fragment;
}

/**
 * The merged latest.json.
 *
 * Every platform built in this run, plus any entry already in the feed whose
 * version is THIS version (a re-run of a failed job keeps the run number, so
 * the platforms that did succeed the first time are kept). An entry from an
 * older version is dropped: the manifest has one `version`, and pointing it
 * at an older installer would have that platform reinstall the same build
 * on every check.
 */
export function mergeLatest({ version, notes, fragments, existing, now = new Date() }) {
  if (!fragments.length) throw new Error("no desktop platform was built");
  const platforms = {};
  if (existing && existing.version === version && existing.platforms) {
    Object.assign(platforms, existing.platforms);
  }
  for (const f of fragments) {
    if (f.version !== version) {
      throw new Error(`fragment ${f.label} is ${f.version}, this run is ${version}`);
    }
    Object.assign(platforms, f.platforms);
  }
  return {
    version,
    notes: notes || `Test build ${version}`,
    pub_date: now.toISOString(),
    platforms: Object.fromEntries(Object.entries(platforms).sort(([a], [b]) => a.localeCompare(b))),
  };
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/** android-beta.json for one APK. */
export function androidFeed({ version, versionCode, apkName, sha256, size, notes }) {
  const expected = betaVersionCode(version);
  if (Number(versionCode) !== expected) {
    throw new Error(`the APK's versionCode is ${versionCode}, ${version} should be ${expected}`);
  }
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error("bad sha256");
  return {
    version,
    versionCode: expected,
    url: assetUrl(apkName),
    sha256,
    size,
    notes: notes || `Test build ${version}`,
  };
}

/** Asset names a feed points at — everything else on the release is stale. */
export function referencedAssets(latest, android) {
  const names = new Set(["latest.json", ANDROID_FEED_NAME]);
  const nameOf = (url) => {
    if (typeof url !== "string" || !url.startsWith(BETA_DOWNLOAD_BASE)) return null;
    return decodeURIComponent(url.slice(BETA_DOWNLOAD_BASE.length));
  };
  for (const entry of Object.values(latest?.platforms ?? {})) {
    const n = nameOf(entry?.url);
    if (n) names.add(n);
  }
  const a = nameOf(android?.url);
  if (a) names.add(a);
  return names;
}

/**
 * Assets on the release that no feed needs any more. Kept: the two feeds,
 * every asset a feed names, and any asset carrying a version a feed is on
 * (the .dmg next to a macOS updater archive, say). Everything else is an
 * older build's and goes.
 */
export function staleAssets(assetNames, latest, android) {
  const keep = referencedAssets(latest, android);
  const live = [latest?.version, android?.version].filter((v) => typeof v === "string" && v);
  return assetNames.filter(
    (name) => !keep.has(name) && !live.some((v) => name.includes(`_${v}_`)),
  );
}

/**
 * Check a tauri updater signature the way tauri-plugin-updater does
 * (minisign-verify): `signatureB64` is the .sig file's content (base64 of a
 * minisign signature file), `pubkeyB64` is tauri.conf.json's
 * plugins.updater.pubkey (base64 of a minisign public key file). Checks the
 * key id, the signature over the file (BLAKE2b-512 prehashed for "ED") and
 * the global signature over the trusted comment. Returns { keyId, trusted };
 * throws on any mismatch.
 */
export function verifySignature(fileBytes, signatureB64, pubkeyB64) {
  const lines = (b64) => Buffer.from(String(b64).trim(), "base64").toString("utf8").split(/\r?\n/);
  const [, pkLine] = lines(pubkeyB64);
  const pk = Buffer.from(pkLine || "", "base64");
  if (pk.length !== 42 || pk.subarray(0, 2).toString() !== "Ed") throw new Error("not a minisign public key");
  const sl = lines(signatureB64);
  const sig = Buffer.from(sl[1] || "", "base64");
  if (sig.length !== 74) throw new Error("not a minisign signature");
  const alg = sig.subarray(0, 2).toString();
  if (alg !== "ED" && alg !== "Ed") throw new Error(`unknown signature algorithm ${alg}`);
  const keyId = (b) => Buffer.from(b).reverse().toString("hex").toUpperCase();
  if (!sig.subarray(2, 10).equals(pk.subarray(2, 10))) {
    throw new Error(`signed with key ${keyId(sig.subarray(2, 10))}, the app trusts ${keyId(pk.subarray(2, 10))}`);
  }
  const key = createPublicKey({
    key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), pk.subarray(10)]),
    format: "der",
    type: "spki",
  });
  const msg = alg === "ED" ? createHash("blake2b512").update(fileBytes).digest() : fileBytes;
  if (!cryptoVerify(null, msg, key, sig.subarray(10))) throw new Error("the signature does not match the file");
  const tc = /^trusted comment: (.*)$/.exec(sl[2] || "");
  if (!tc) throw new Error("no trusted comment");
  const global = Buffer.from(sl[3] || "", "base64");
  if (!cryptoVerify(null, Buffer.concat([sig.subarray(10), Buffer.from(tc[1])]), key, global)) {
    throw new Error("the trusted comment's signature does not match");
  }
  return { keyId: keyId(pk.subarray(2, 10)), trusted: tc[1] };
}

/**
 * Semver precedence (what tauri-plugin-updater's `semver` comparison does):
 * -1, 0 or 1. Pre-release identifiers: numbers numerically, below words;
 * words in ASCII order ("beta" < "local"); a release above its pre-releases.
 */
export function compareVersions(a, b) {
  const parse = (v) => {
    const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(String(v).trim());
    if (!m) throw new Error(`not a version: ${v}`);
    return { core: m.slice(1, 4).map(Number), pre: m[4] ? m[4].split(".") : [] };
  };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] < y.core[i] ? -1 : 1;
  if (!x.pre.length || !y.pre.length) return x.pre.length === y.pre.length ? 0 : x.pre.length ? -1 : 1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) { if (Number(p) !== Number(q)) return Number(p) < Number(q) ? -1 : 1; continue; }
    if (pn !== qn) return pn ? -1 : 1;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

/**
 * A stable release's latest.json with locally built platforms ADDED (the
 * ARM64 installer of a release release.yml already published). Never
 * replaces an entry release.yml wrote, never changes version/notes/pub_date.
 */
export function stableMerge({ version, fragments, existing }) {
  if (!existing || existing.version !== version) {
    throw new Error(`the release's latest.json is ${existing?.version ?? "missing"}, not ${version}`);
  }
  if (/-/.test(version)) throw new Error(`${version} is not a stable version`);
  const platforms = { ...existing.platforms };
  for (const f of fragments) {
    if (f.version !== version) throw new Error(`fragment ${f.label} is ${f.version}, not ${version}`);
    for (const [k, v] of Object.entries(f.platforms)) {
      if (platforms[k] && JSON.stringify(platforms[k]) !== JSON.stringify(v)) {
        throw new Error(`latest.json already has ${k}; refusing to replace what release.yml published`);
      }
      platforms[k] = v;
    }
  }
  return { ...existing, platforms };
}

/**
 * What a published beta latest.json must look like: the version asked for,
 * every URL on the rolling beta release, every label's keys present.
 */
export function checkBetaFeed(feed, version, labels = []) {
  const problems = [];
  if (feed?.version !== version) problems.push(`version is ${feed?.version}, expected ${version}`);
  if (!/^\d+\.\d+\.\d+-beta\.\d+$/.test(String(feed?.version))) problems.push("not a beta version");
  if (typeof feed?.pub_date !== "string" || Number.isNaN(Date.parse(feed.pub_date))) problems.push("bad pub_date");
  for (const [k, v] of Object.entries(feed?.platforms ?? {})) {
    if (typeof v?.url !== "string" || !v.url.startsWith(BETA_DOWNLOAD_BASE)) problems.push(`${k} url is not on the beta release`);
    if (typeof v?.signature !== "string" || !v.signature) problems.push(`${k} has no signature`);
  }
  for (const label of labels) {
    for (const key of LABELS[label]?.keys ?? [`<unknown label ${label}>`]) {
      if (!feed?.platforms?.[key]) problems.push(`no ${key}`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------

function readJsonOrNull(path) {
  if (!path || path === "-" || !existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function readText(path) {
  return path && path !== "-" && existsSync(path) ? readFileSync(path, "utf8").trim() : "";
}

/**
 * Notes for testers. A push to `beta-build` uses the commit message, whose
 * trailers (Co-Authored-By, Signed-off-by) mean nothing to a tester.
 */
export function cleanNotes(text) {
  return text
    .split("\n")
    .filter((line) => !/^[A-Za-z-]+-by:\s/i.test(line.trim()))
    .join("\n")
    .trim();
}

function main(argv) {
  const [cmd, ...a] = argv;
  switch (cmd) {
    case "version":
      console.log(betaVersion(a[0], a[1]));
      return;
    case "overlay":
      writeFileSync(a[1], JSON.stringify(betaOverlay(a[0], { unsigned: a[2] === "--unsigned" }), null, 2) + "\n");
      console.log(readFileSync(a[1], "utf8"));
      return;
    case "collect":
      console.log(JSON.stringify(collect(a[0], a[1], a[2], a[3], { stable: a[4] === "--stable" }), null, 2));
      return;
    case "verify": {
      const at = (v) => (v.startsWith("@") ? readFileSync(v.slice(1), "utf8") : v);
      let pub = a[2];
      if (pub.startsWith("@")) {
        const raw = readFileSync(pub.slice(1), "utf8");
        pub = pub.endsWith(".json") ? JSON.parse(raw).plugins.updater.pubkey : raw;
      }
      const r = verifySignature(readFileSync(a[0]), at(a[1]), pub);
      console.log(`signature OK: key ${r.keyId}, ${r.trusted.replace(/\t/g, " ")}`);
      return;
    }
    case "stable-latest": {
      const [version, fragmentsDir, existingPath, out] = a;
      const fragments = readdirSync(fragmentsDir)
        .filter((f) => /^fragment-.*\.json$/.test(f))
        .map((f) => JSON.parse(readFileSync(join(fragmentsDir, f), "utf8")));
      const merged = stableMerge({ version, fragments, existing: readJsonOrNull(existingPath) });
      writeFileSync(out, JSON.stringify(merged, null, 2) + "\n");
      console.log(JSON.stringify({ ...merged, platforms: Object.keys(merged.platforms) }, null, 2));
      return;
    }
    case "compare":
      console.log(compareVersions(a[0], a[1]));
      return;
    case "check-feed": {
      const [path, version, ...labels] = a;
      const problems = checkBetaFeed(readJsonOrNull(path), version, labels);
      if (problems.length) throw new Error(`feed ${path}: ${problems.join("; ")}`);
      console.log(`feed OK: ${version}, ${labels.join(", ") || "no label asked"}`);
      return;
    }
    case "latest": {
      const [version, notesFile, fragmentsDir, existingPath, out] = a;
      const fragments = readdirSync(fragmentsDir)
        .filter((f) => /^fragment-.*\.json$/.test(f))
        .map((f) => JSON.parse(readFileSync(join(fragmentsDir, f), "utf8")));
      const merged = mergeLatest({
        version,
        notes: cleanNotes(readText(notesFile)),
        fragments,
        existing: readJsonOrNull(existingPath),
      });
      writeFileSync(out, JSON.stringify(merged, null, 2) + "\n");
      console.log(JSON.stringify({ ...merged, platforms: Object.keys(merged.platforms) }, null, 2));
      return;
    }
    case "android": {
      const [version, versionCode, apk, notesFile, out] = a;
      const feed = androidFeed({
        version,
        versionCode,
        apkName: basename(apk),
        sha256: sha256File(apk),
        size: statSync(apk).size,
        notes: cleanNotes(readText(notesFile)),
      });
      writeFileSync(out, JSON.stringify(feed, null, 2) + "\n");
      console.log(JSON.stringify(feed, null, 2));
      return;
    }
    case "stale": {
      const names = readFileSync(a[2], "utf8").split(/\r?\n/).map((n) => n.trim()).filter(Boolean);
      for (const n of staleAssets(names, readJsonOrNull(a[0]), readJsonOrNull(a[1]))) console.log(n);
      return;
    }
    default:
      console.error("usage: see the header of scripts/beta-feed.mjs");
      process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`::error::${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}
