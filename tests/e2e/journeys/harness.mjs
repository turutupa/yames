// The journeys' harness: the real app on its own display, sound card and
// profile (lib/env.mjs), driven like a player (lib/webdriver.mjs), with a
// report folder per journey: a numbered screenshot of every step, the
// visible text and buttons beside it, the store rows the step looked at, and
// `report.md` (what was pressed, what was expected, what was seen, the
// checks). See tests/e2e/README.md, "Journeys".
//
// Waits are on state (text on the page, a row in the store, a stable page),
// never on a fixed time, so a loaded machine slows a journey down rather than
// failing it.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Env, appDataDir, seedSettings } from "../lib/env.mjs";
import { Driver } from "../lib/webdriver.mjs";
import { Player, renderTake } from "../lib/player.mjs";
import { FIRST_PATH, SECOND_PATH, barTicks, exerciseOnScreen, loadPath, takeBars, withVariant } from "../lib/exercises.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The tempo the tempo stepper shows (the next Take's BPM on a ready screen or a result). */
export async function readyBpm(d, timeoutMs = 20000) {
  const read = `const b = document.querySelector('[data-testid="session-tempo-stepper"] b'); const n = b ? b.textContent.trim() : ''; return /^\\d+$/.test(n) ? Number(n) : null;`;
  if (!(await d.waitFor(read, timeoutMs))) throw new Error("the tempo stepper shows no BPM");
  return Number(await d.exec(read));
}
export const PASSED = /PASS MARK MET|PASSED · /i;
const ON_SCREEN_PATHS = [loadPath(FIRST_PATH), loadPath(SECOND_PATH), loadPath("blues-pentatonics")];

/** A failed `step` body: the journey cannot go on from here. */
export class StepError extends Error {}

/** One app world: display, audio, profile, driver. Shared by the steps of one journey. */
export class AppWorld {
  constructor({ app, tauriDriver, appEnv = {} }) {
    this.app = app;
    this.tauriDriver = tauriDriver;
    this.appEnv = appEnv;
    this.env = new Env({});
    this.player = new Player(this.env);
    this.driverProc = null;
    this.d = null;
    this.launches = 0;
  }

  get dataDir() {
    return appDataDir(this.env.dirs);
  }

  async up() {
    await this.env.up();
    this.calibration = await this.player.calibrate();
  }

  /** A returning player who finished setup (what the older scenarios seed), with `extra` settings. */
  seedReturning(extra = {}) {
    seedSettings(this.env.dirs, extra);
  }

  /** Change the stored settings while the app is closed. `undefined` deletes a key. */
  patchSettings(changes) {
    mkdirSync(this.dataDir, { recursive: true });
    const file = join(this.dataDir, "settings.json");
    const now = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined) delete now[k];
      else now[k] = v;
    }
    writeFileSync(file, JSON.stringify(now, null, 2));
  }

  /** Every file under the app's data dir at `rel`, with its size (a download leaves a `.part` there). */
  filesUnder(rel) {
    const root = join(this.dataDir, rel);
    if (!existsSync(root)) return [];
    return readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => {
        const p = join(e.parentPath ?? e.path, e.name);
        return { file: p.slice(root.length + 1), bytes: Number(spawnSync("stat", ["-c", "%s", p], { encoding: "utf8" }).stdout.trim()) };
      });
  }

  settings() {
    const file = join(this.dataDir, "settings.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }

  /**
   * Put a model file in the profile the way a finished download leaves it:
   * `models/brain/<tier>/model.bin` (a symlink to the file on disk, no copy)
   * and its marker `model.json` (family, tier, url, bytes, sha256), as
   * `brain_marker_json` in src-tauri/src/models.rs writes it.
   */
  placeModel(tier, file, { url, sha256 }) {
    const dir = join(this.dataDir, "models", "brain", tier);
    mkdirSync(dir, { recursive: true });
    const bin = join(dir, "model.bin");
    if (!existsSync(bin)) symlinkSync(file, bin);
    const bytes = Number(spawnSync("stat", ["-L", "-c", "%s", file], { encoding: "utf8" }).stdout.trim());
    writeFileSync(join(dir, "model.json"), JSON.stringify({ family: "qwen3", tier, url, bytes, sha256 }));
    return bytes;
  }

  async startDriver() {
    if (this.driverProc && this.driverProc.exitCode === null) return;
    this.driverProc = this.env.spawnLogged("tauri-driver", this.tauriDriver, ["--port", "4444"], { env: this.appEnv });
    await this.env.waitFor(async () => !!(await fetch("http://127.0.0.1:4444/status").catch(() => null)), "tauri-driver");
  }

  /**
   * Start the app and wait until it has painted something a player can act
   * on: Today, or the first-run wizard. Returns the driver. "What's new" is
   * left on screen: the journey decides what to do with it.
   */
  async launch({ ready = /Today|Set me up|Just the metronome/, size = this.size } = {}) {
    this.launches += 1;
    if (this.driverProc) {
      this.driverProc.kill("SIGTERM");
      await this.env.waitFor(() => this.driverProc.exitCode !== null, "tauri-driver to stop", 5000).catch(() => {});
    }
    this.driverProc = null;
    await this.startDriver();
    this.d = await new Driver().start(this.app);
    await this.d.waitText(ready, 90000);
    // The app opens at 800 x 900 (tauri.conf.json); a journey may ask for a
    // desktop-sized window, where Ask is a dock rather than a drawer.
    if (size) await this.resize(size);
    return this.d;
  }

  async resize([width, height]) {
    await this.d.call("POST", this.d.s("/window/rect"), { x: 0, y: 0, width, height }).catch((e) => {
      this.resizeError = e.message;
    });
    await this.d.waitFor(`return Math.abs(window.innerWidth - ${width}) < 40`, 5000);
  }

  /** Close as a player does (the window's Close), then end the driver session. */
  async quit() {
    if (!this.d) return;
    try {
      await this.d.clickText(/^Close$/, { timeoutMs: 5000 });
    } catch {
      /* no Close on screen: the session end closes it */
    }
    await this.d.quit();
    this.d = null;
  }

  async down() {
    if (this.d) await this.d.quit().catch(() => {});
    if (this.driverProc) this.driverProc.kill("SIGTERM");
    await this.env.down().catch(() => {});
  }

  // --- the store -----------------------------------------------------------

  db() {
    const file = join(this.dataDir, "practice.db");
    if (!existsSync(file)) return null;
    return new DatabaseSync(file, { readOnly: true });
  }

  /** Rows of a query, [] when the store or table is not there yet. */
  rows(sql, ...args) {
    const conn = this.db();
    if (!conn) return [];
    try {
      return conn.prepare(sql).all(...args);
    } catch {
      return [];
    } finally {
      conn.close();
    }
  }

  tables() {
    return this.rows("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map((r) => r.name);
  }

  takesSince(t0) {
    return this.rows("SELECT * FROM path_takes WHERE started_at >= ? ORDER BY started_at", t0).map((r) => ({
      ...r,
      facts: JSON.parse(r.facts_json),
    }));
  }

  /** A Take row, short enough for a report. */
  static takeSummary(r) {
    if (!r) return null;
    const m = r.facts?.measures ?? {};
    return {
      path: r.path_id,
      exercise: r.exercise_id,
      bpm: r.bpm,
      passed: r.passed,
      caught: r.caught,
      role: r.facts?.role,
      verdict: r.facts?.verdict,
      ungraded: r.facts?.ungraded,
      evenness: typeof m.evenness === "number" ? Math.round(m.evenness * 1000) / 1000 : m.evenness,
      heard: m.heard,
      expected: m.expected,
      barEvenness: m.barEvenness?.map((x) => Math.round(x * 100) / 100),
    };
  }

  cleanTempo(key) {
    return this.rows("SELECT comfortable_bpm FROM exercise_ceilings WHERE exercise_key = ?", key)[0]?.comfortable_bpm ?? null;
  }

  // --- playing -----------------------------------------------------------------

  /** Which Exercise the Session screen is on (as run.mjs reads it), with its variant applied. */
  async exerciseHere() {
    const d = this.d;
    const page = await d.text();
    const heading = await d
      .exec(`const h = document.querySelector('[data-testid="session-take"] h2');
        if (h) return h.textContent;
        const k = document.querySelector('[data-testid="session-result"] .session-kick');
        return k ? (k.textContent.replace(/\\u00a0/g, ' ').split(' · ')[1] ?? null) : null;`)
      .catch(() => null);
    const pathTitle = ON_SCREEN_PATHS.map((p) => p.title).find((t) => new RegExp(`${t}, step`, "i").test(page));
    const hit = exerciseOnScreen({ heading, page, pathTitle }, ON_SCREEN_PATHS);
    if (!hit) return null;
    // A varied Exercise plays the variant Today picked: render those notes.
    const seed = await d
      .exec(`const s = document.querySelector('[data-testid="session"]')?.dataset.variantSeed;
        return s === undefined ? null : Number(s);`)
      .catch(() => null);
    return { ...hit, exercise: await withVariant(hit.exercise, Number.isFinite(seed) ? seed : null) };
  }

  /**
   * Arm the guitarist, press the Take's start (`startRe`), play `style`, and
   * wait for the result screen. Returns { bpm, text, heard, endedItself }.
   */
  async playTake(exercise, style, { startRe = /^(Start take|Go again)/, bpmRe = /Start take|Go again/, seed, during, startTestId } = {}) {
    const d = this.d;
    await d.waitText(bpmRe, 30000);
    const bpm = await readyBpm(d);
    const take = renderTake({
      bpm,
      notes: exercise.notes,
      barTicks: barTicks(exercise),
      exerciseBars: exercise.bars,
      bars: takeBars(exercise),
      style,
      seed: seed ?? (style === "good" ? 7 : 11),
    });
    // Over a band the click stops after the count-in: keep time from the band.
    const playing = exercise.backing?.kind === "jam" ? this.player.playOverBand(take) : this.player.playOnCountIn(take);
    playing.catch(() => {});
    if (startTestId) await d.clickTestId(startTestId, 30000);
    else await d.clickText(startRe, { timeoutMs: 30000 });
    // Something the journey does while the Take runs (a press, a picture).
    if (during) await during().catch((e) => ({ error: e.message }));
    const heard = await playing.catch((e) => ({ error: e.message }));
    let endedItself = false;
    for (let i = 0; i < 24; i++) {
      const st = await d.invoke("get_state").catch(() => null);
      if (st && !st.isPlaying) {
        endedItself = true;
        break;
      }
      await sleep(250);
    }
    if (!endedItself) await d.clickText(/^Stop(\n|$)/).catch(() => {});
    // The result screen, in any language.
    await d.waitFor(`return !!document.querySelector('[data-testid="session-result"]') || /didn.t catch enough/i.test(document.body.innerText)`, 60000);
    const text = await this.settle();
    return { bpm, text, heard, endedItself };
  }

  /**
   * A good Take that must be heard. On a loaded machine without real-time
   * audio threads the capture can lose audio and the app rightly says "I
   * didn't catch enough"; that is the harness, not the app, so the guitarist
   * plays it again (Go again), up to `tries` times, and the journey keeps a
   * note of it. Returns the last result with `attempts`.
   */
  async playGood(exercise, { tries = 3, again = false, journey, during } = {}) {
    let r;
    for (let i = 0; i < tries; i++) {
      const useAgain = again || i > 0;
      r = await this.playTake(exercise, "good", { ...(useAgain ? { startRe: /^Go again/, bpmRe: /Go again/ } : {}), during });
      r.attempts = i + 1;
      if (!/didn.t catch enough/i.test(r.text)) return r;
      journey?.note(`A good Take on ${exercise.title} was not caught (attempt ${i + 1}; ${r.heard?.captureLostMs ?? "?"} ms of capture lost, load ${readFileSync("/proc/loadavg", "utf8").split(" ")[0]}); played again.`);
    }
    return r;
  }

  /**
   * Wait until the page's text has stopped changing (three reads 250 ms apart
   * the same), up to `timeoutMs`; returns the text. A state wait, used before
   * a screenshot so a picture is not taken mid-entrance.
   */
  async settle(timeoutMs = 6000) {
    const t0 = Date.now();
    let last = null;
    let same = 0;
    let text = "";
    while (Date.now() - t0 < timeoutMs) {
      text = await this.d.text().catch(() => "");
      same = text === last ? same + 1 : 0;
      last = text;
      if (same >= 2) break;
      await sleep(250);
    }
    // CSS entrances (the result's 140 ms, the drawer's slide) end on their own animation events.
    await this.d
      .execAsync(`const done = arguments[arguments.length - 1];
        const anims = document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running' && isFinite(a.effect?.getTiming?.().iterations ?? 1)) : [];
        Promise.race([Promise.all(anims.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]).then(() => done(anims.length));`)
      .catch(() => {});
    return this.d.text().catch(() => text);
  }
}

/**
 * One journey's report: steps with their screenshots and checks, written to
 * `<out>/<journey>/report.md` and `steps.json`.
 */
export class Journey {
  constructor({ name, title, covers, out, world, meta = {} }) {
    this.name = name;
    this.title = title;
    this.covers = covers;
    this.dir = join(out, name);
    // A fresh folder per run: a picture left from an earlier run would be read as this one's.
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
    this.world = world;
    this.steps = [];
    this.meta = meta;
    this.n = 0;
    this.aborted = null;
  }

  get d() {
    return this.world.d;
  }

  /**
   * One step: `body(s)` acts and checks; afterwards the step's picture, the
   * visible text and the buttons are kept. `press` and `expect` are the
   * report's words. A throw in `body` fails the step and ends the journey
   * (the steps after it depend on it); a failed `s.check` does not.
   */
  async step(slug, { press = "", expect = "" }, body = async () => {}) {
    if (this.aborted) return null;
    this.n += 1;
    const id = `${String(this.n).padStart(2, "0")}-${slug}`;
    const s = new StepRecord(this, id, press, expect);
    const t0 = Date.now();
    try {
      await body(s);
    } catch (e) {
      s.error = e.message.split("\n").slice(0, 12).join("\n");
      this.aborted = id;
    }
    s.ms = Date.now() - t0;
    if (this.d && !s.noShot) await s.capture();
    this.steps.push(s);
    const fails = s.checks.filter((c) => !c.ok).length;
    console.log(`${s.error ? "ERROR" : fails ? "FAIL " : "ok   "} ${this.name} ${id}${s.error ? `: ${s.error.split("\n")[0]}` : ""}`);
    for (const c of s.checks) console.log(`      ${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.detail ? `  (${String(c.detail).slice(0, 200)})` : ""}`);
    return s;
  }

  /** A note the journey makes for the reader (not a check). */
  note(text) {
    (this.notes ??= []).push(text);
  }

  counts() {
    const checks = this.steps.flatMap((s) => s.checks);
    return {
      steps: this.steps.length,
      passed: checks.filter((c) => c.ok).length,
      failed: checks.filter((c) => !c.ok).length,
      errors: this.steps.filter((s) => s.error).length,
    };
  }

  write() {
    const c = this.counts();
    const lines = [
      `# Journey: ${this.name}`,
      "",
      `${this.title}`,
      "",
      `Covers: ${this.covers}`,
      "",
      `- Build: ${this.meta.sha ?? "?"} (${this.meta.app ?? "?"})`,
      `- Run: ${this.meta.started ?? "?"} to ${new Date().toISOString()}`,
      `- Load average: at start ${this.meta.loadStart ?? "?"}, at end ${readFileSync("/proc/loadavg", "utf8").trim().split(" ").slice(0, 3).join(" ")}`,
      `- Real-time audio threads: ${this.meta.rtThreads ? "yes" : "no (--no-sudo)"}; player calibration ${this.meta.calibration ?? "?"} ms`,
      `- Result: ${c.steps} steps, ${c.passed} checks passed, ${c.failed} failed${c.errors ? `, ${c.errors} step(s) could not finish` : ""}${this.aborted ? ` (stopped at ${this.aborted})` : ""}`,
      "",
    ];
    if (this.notes?.length) lines.push("## Notes", "", ...this.notes.map((n) => `- ${n}`), "");
    for (const s of this.steps) lines.push(...s.markdown(), "");
    writeFileSync(join(this.dir, "report.md"), lines.join("\n"));
    writeFileSync(
      join(this.dir, "steps.json"),
      JSON.stringify({ name: this.name, title: this.title, meta: this.meta, counts: c, aborted: this.aborted, notes: this.notes ?? [], steps: this.steps.map((s) => s.json()) }, null, 2),
    );
  }
}

class StepRecord {
  constructor(journey, id, press, expect) {
    this.journey = journey;
    this.id = id;
    this.press = press;
    this.expect = expect;
    this.checks = [];
    this.data = {};
    this.error = null;
    this.extraShots = [];
    this.noShot = false;
  }

  get d() {
    return this.journey.d;
  }

  check(name, ok, detail = "") {
    this.checks.push({ name, ok: !!ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
    return !!ok;
  }

  /** Keep a value beside the step (store rows, a setting). */
  keep(key, value) {
    this.data[key] = value;
  }

  /** An extra picture inside the step (e.g. mid-Take). */
  async shot(suffix) {
    const file = `${this.id}-${suffix}.png`;
    try {
      writeFileSync(join(this.journey.dir, file), await this.d.screenshot());
      this.extraShots.push(file);
    } catch {
      /* a screenshot is a nicety */
    }
  }

  async capture() {
    try {
      this.text = (await this.d.text()) ?? "";
    } catch (e) {
      this.text = `(could not read the page: ${e.message.split("\n")[0]})`;
    }
    try {
      this.buttons = await this.d.buttons();
    } catch {
      this.buttons = [];
    }
    try {
      writeFileSync(join(this.journey.dir, `${this.id}.png`), await this.d.screenshot());
      this.png = `${this.id}.png`;
    } catch {
      this.png = null;
    }
    writeFileSync(
      join(this.journey.dir, `${this.id}.txt`),
      `${this.text}\n\n---- buttons (aria-label | text) ----\n${(this.buttons ?? []).join("\n")}\n`,
    );
  }

  markdown() {
    const seen = (this.text ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 40)
      .join("\n");
    const out = [`## ${this.id}`, ""];
    if (this.png) out.push(`![${this.id}](${this.png})`, "");
    for (const f of this.extraShots) out.push(`![${f}](${f})`, "");
    out.push(`- **Pressed / did:** ${this.press || "(nothing: a look)"}`);
    out.push(`- **Expected:** ${this.expect || "(a look)"}`);
    if (this.error) out.push(`- **Could not finish:** \`${this.error.split("\n")[0]}\``);
    for (const c of this.checks) out.push(`- ${c.ok ? "PASS" : "**FAIL**"} ${c.name}${c.detail ? `: ${c.detail.slice(0, 400)}` : ""}`);
    if (Object.keys(this.data).length) out.push("", "```json", JSON.stringify(this.data, null, 1).slice(0, 3000), "```");
    out.push("", `<details><summary>Seen (first lines of the visible text; all of it in ${this.id}.txt)</summary>`, "", "```", seen, "```", "</details>");
    return out;
  }

  json() {
    return {
      id: this.id,
      press: this.press,
      expect: this.expect,
      png: this.png,
      extraShots: this.extraShots,
      checks: this.checks,
      data: this.data,
      error: this.error,
      ms: this.ms,
    };
  }
}

/** The first `n` lines of `text` from the line matching `re`. */
export function linesFrom(text, re, n = 3) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const i = lines.findIndex((l) => re.test(l));
  return i < 0 ? "" : lines.slice(i, i + n).join(" / ");
}

/** Every journey module in this folder, in their run order. */
export async function loadJourneys(dir) {
  const files = readdirSync(dir).filter((f) => /^j\d+-.*\.mjs$/.test(f)).sort();
  const out = [];
  for (const f of files) out.push({ ...(await import(join(dir, f))).default, num: Number(f.match(/^j(\d+)/)[1]) });
  return out;
}
