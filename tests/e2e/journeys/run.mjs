#!/usr/bin/env node
// The journeys: the real app walked like a player, a screenshot at every step,
// a report folder per journey. Optional; not part of the default gates.
// See tests/e2e/README.md, "Journeys", and REVIEW.md beside this file.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AppWorld, Journey, loadJourneys } from "./harness.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..", "..");
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const journeys = await loadJourneys(here);
if (flag("--help") || flag("--list")) {
  console.log(`usage: npm run test:e2e:journeys -- [options]
  --only <a,b>     run only these journeys (names or their number, e.g. practice-day or 2)
  --no-build       use the binary already built (default: build it first, with the coach's
                   model compiled in: --features coach-llm,detect-tract, CPU llama.cpp)
  --software-gl    use Mesa llvmpipe for the app's OpenGL on Xvfb (requires eglinfo)
  --app <path>     the app binary (default: $CARGO_TARGET_DIR or src-tauri/target, release/yames)
  --out <dir>      where the report folders go, one per journey (default: a new temp dir)
  --models <dir>   where Qwen3-4B-Q4_K_M.gguf / Qwen3-8B-Q4_K_M.gguf are, for the model journey
                   (default: $YAMES_E2E_MODELS); without them that journey says so and stops
  --keep           leave each journey's profile and logs behind
  --sudo           allow sudo (real-time PipeWire threads), as the older scenarios may;
                   the journeys never ask by default

journeys:
${journeys.map((j) => `  ${String(j.num).padStart(2)}  ${j.name.padEnd(18)} ${j.title}  (about ${j.minutes} min)`).join("\n")}`);
  process.exit(0);
}
if (!flag("--sudo")) process.env.YAMES_E2E_NO_SUDO = "1";

const only = opt("--only", null)?.split(",").map((s) => s.trim());
const chosen = only
  ? journeys.filter((j) => only.includes(j.name) || only.includes(String(j.num)))
  : journeys;
if (!chosen.length) {
  console.error(`no journey matches ${only}; --list names them`);
  process.exit(2);
}

const TOOLS = ["Xvfb", "xdpyinfo", "dbus-daemon", "pipewire", "wireplumber", "pipewire-pulse", "pactl", "parec", "pacat", "WebKitWebDriver"];
const softwareGL = flag("--software-gl");
const appEnv = {};
if (softwareGL) {
  TOOLS.push("eglinfo");
  const dataDirs = (process.env.XDG_DATA_DIRS || "/usr/local/share:/usr/share").split(":").filter(Boolean);
  const mesa = ["/etc", ...dataDirs]
    .map((dir) => join(dir, "glvnd/egl_vendor.d/50_mesa.json")).find(existsSync);
  if (!mesa) {
    console.error("--software-gl requires the Mesa EGL vendor manifest (glvnd/egl_vendor.d/50_mesa.json)");
    process.exit(2);
  }
  // LIBGL_ALWAYS_SOFTWARE is a Mesa setting. GLVND can select a different
  // EGL vendor even under Xvfb, so name the vendor and its software driver.
  Object.assign(appEnv, {
    __EGL_VENDOR_LIBRARY_FILENAMES: mesa,
    __GLX_VENDOR_LIBRARY_NAME: "mesa",
    LIBGL_ALWAYS_SOFTWARE: "1",
    GALLIUM_DRIVER: "llvmpipe",
  });
}
const tauriDriver = process.env.TAURI_DRIVER || join(process.env.HOME, ".cargo", "bin", "tauri-driver");
const missing = TOOLS.filter((t) => spawnSync("sh", ["-c", `command -v ${t}`]).status !== 0);
if (!existsSync(tauriDriver)) missing.push("tauri-driver (cargo install tauri-driver --locked)");
if (missing.length) {
  console.error(`missing: ${missing.join(", ")}\nsee tests/e2e/README.md for the apt line`);
  process.exit(2);
}

if (!flag("--no-build")) {
  console.log("building the app (release, --features coach-llm,detect-tract)...");
  const r = spawnSync(process.execPath, [join(repo, "scripts", "tauri.mjs"), "build", "--no-bundle", "--features", "coach-llm,detect-tract"], {
    cwd: repo,
    stdio: "inherit",
    env: { CFLAGS: "-std=gnu11 -Wno-implicit-function-declaration", ...process.env },
  });
  if (r.status !== 0) {
    console.error("build failed");
    process.exit(2);
  }
}
const targetDir = process.env.CARGO_TARGET_DIR || join(repo, "src-tauri", "target");
const app = resolve(opt("--app", join(targetDir, "release", "yames")));
if (!existsSync(app)) {
  console.error(`no app at ${app} (build it, or pass --app)`);
  process.exit(2);
}
const out = resolve(opt("--out", mkdtempSync(join(tmpdir(), "yames-journeys-"))));
mkdirSync(out, { recursive: true });
const sha = spawnSync("git", ["-C", repo, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).stdout.trim();
const dirty = spawnSync("git", ["-C", repo, "status", "--porcelain", "--", "src", "src-tauri"], { encoding: "utf8" }).stdout.trim() ? "+changes" : "";

const summary = [];
let exitCode = 0;
for (const j of chosen) {
  const world = new AppWorld({ app, tauriDriver, appEnv });
  const journey = new Journey({
    name: j.name,
    title: j.title,
    covers: j.covers,
    out,
    world,
    meta: { sha: sha + dirty, app, started: new Date().toISOString(), loadStart: readFileSync("/proc/loadavg", "utf8").trim().split(" ").slice(0, 3).join(" ") },
  });
  console.log(`\n=== ${j.name}: ${j.title} (profile ${world.env.dirs.root})`);
  try {
    await world.up();
    if (softwareGL) {
      const probe = spawnSync("eglinfo", ["-B", "-p", "x11"], {
        env: world.env.env(appEnv), encoding: "utf8", timeout: 10000,
      });
      const renderer = probe.stdout?.split("\n").find((line) => /renderer:.*llvmpipe/i.test(line));
      if (probe.status !== 0 || !renderer) {
        const reason = probe.error?.message || probe.stderr?.trim() || "llvmpipe renderer missing from eglinfo";
        throw new Error(`--software-gl could not open a Mesa llvmpipe EGL context on ${world.env.vars.DISPLAY}: ${reason}`);
      }
      journey.note(`Xvfb EGL with --software-gl: ${renderer.trim()}`);
    }
    journey.meta.rtThreads = world.env.rtThreads;
    journey.meta.calibration = world.calibration?.offsetMs?.toFixed?.(1);
    await j.run(journey, world, { models: opt("--models", process.env.YAMES_E2E_MODELS ?? null), repo });
  } catch (e) {
    journey.aborted ??= "setup";
    journey.note(`The journey stopped outside a step: ${e.message.split("\n")[0]}`);
    console.error(e);
  } finally {
    await world.down();
    journey.write();
    if (!flag("--keep")) rmSync(world.env.dirs.root, { recursive: true, force: true });
  }
  const c = journey.counts();
  summary.push({ name: j.name, ...c, aborted: journey.aborted });
  if (c.failed || c.errors || journey.aborted) exitCode = 1;
}

const index = [
  `# Journeys, ${new Date().toISOString()}`,
  "",
  `Build ${sha}${dirty} (${app}).`,
  "",
  "| journey | steps | checks passed | failed | stopped at | report |",
  "|---|---|---|---|---|---|",
  ...summary.map((s) => `| ${s.name} | ${s.steps} | ${s.passed} | ${s.failed} | ${s.aborted ?? ""} | [${s.name}/report.md](${s.name}/report.md) |`),
  "",
  "To have an agent look at the whole experience: tests/e2e/journeys/REVIEW.md.",
  "",
];
writeFileSync(join(out, "index.md"), index.join("\n"));
console.log(`\n${summary.map((s) => `${s.name}: ${s.passed} passed, ${s.failed} failed${s.aborted ? `, stopped at ${s.aborted}` : ""}`).join("\n")}`);
console.log(`reports: ${out}/index.md`);
process.exit(exitCode);
