/**
 * Quality tiers and the adaptive step-down. No three.js here: the engine
 * hands in what it learned from the GPU, and the logic stays testable.
 *
 * Tier 2 (desktop GPU): shadow map, full textures, DPR cap 2.
 * Tier 1 (integrated GPU, most phones): painted string shadows, 3/4 textures.
 * Tier 0 (software rendering, old GPUs): DPR cap 1.6, half textures.
 */
export type Tier = 0 | 1 | 2;

export function pickTier(o: { forced?: number | null; userAgent: string; gpu: string; touchPoints?: number; screenMin?: number }): Tier {
  if (o.forced === 0 || o.forced === 1 || o.forced === 2) return o.forced;
  const phone = /Mobi|Android|iPhone|iPod/.test(o.userAgent) || ((o.touchPoints ?? 0) > 1 && (o.screenMin ?? 9999) < 900);
  if (/SwiftShader|llvmpipe|Software/i.test(o.gpu)) return 0;
  if (phone) return /Adreno \(TM\) [3-5]\d\d|Mali-[GT][0-6]\d(?!\d)|PowerVR/i.test(o.gpu) ? 0 : 1;
  return /Intel.*(HD|UHD)/i.test(o.gpu) ? 1 : 2;
}

export function tierSettings(tier: Tier) {
  return {
    maxDpr: tier >= 1 ? 2 : 1.6,
    textureScale: tier >= 2 ? 1 : tier === 1 ? 0.75 : 0.5,
    shadows: tier >= 2,
  };
}

/** What the adaptive step-down asks the engine to give up, in order. */
export type QualityStep = "resolution" | "shadows";

/** The average gap between consecutive frames that `Adaptive` lets pass, ms (about 38 fps). */
export const ADAPTIVE_BUDGET_MS = 26;
/**
 * At the lowest quality, a window whose MEDIAN gap is over this counts towards
 * the flat neck (under 25 fps). A median, so one hitch (a screen mounting, a
 * GC pause) cannot decide it; and over 33.3 ms, so a webview or display that
 * caps frames at 30 (macOS Low Power Mode, a 30 Hz screen, remote desktop),
 * which draws a steady 30 on a GPU that is fine, never does.
 */
export const SPENT_MEDIAN_MS = 40;
/** Windows in a row over `SPENT_MEDIAN_MS`, at the lowest quality, before `onSpent`. */
export const SPENT_WINDOWS = 3;
/** Windows on budget at full quality before `onCalm`. */
export const CALM_WINDOWS = 3;

/**
 * Watches the gaps between frames that were meant to be back to back (a camera
 * flight, a vibrating string) and steps quality down when they average over
 * `budgetMs`. Gaps from frames that were not consecutive (idle, a 30 fps cap)
 * are not fed in. `lower` returns false when it had nothing left to give.
 *
 * Once nothing is left, it keeps watching (review fw-neckperf F2):
 * `SPENT_WINDOWS` windows in a row whose median gap is over `SPENT_MEDIAN_MS`
 * call `onSpent` with the last median, once; a window under it starts the
 * count again. The stage counts that as a slow-probe strike, so a GPU that
 * cannot draw even the lowest step gets the flat neck, with no read-back.
 * `onCalm` is the other way: `CALM_WINDOWS` windows in a row on budget at full
 * quality, once, the fast verdict where no probe ran. `restart` is for a new
 * engine, which starts at full quality.
 */
export class Adaptive {
  private gaps: number[] = [];
  private exhausted = false;
  private spent = false;
  private slowInRow = 0;
  private calmInRow = 0;
  private calmed = false;
  dprScale = 1;

  constructor(
    private readonly lower: (step: QualityStep, dprScale: number) => boolean,
    private readonly window = 45,
    private readonly budgetMs = ADAPTIVE_BUDGET_MS,
    private readonly onSpent?: (medianMs: number) => void,
    private readonly onCalm?: () => void,
  ) {}

  /** One gap between two consecutive frames, in ms. */
  sample(gapMs: number): void {
    if (this.spent) return;
    this.gaps.push(gapMs);
    if (this.gaps.length < this.window) return;
    const gaps = this.gaps;
    this.gaps = [];
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (this.exhausted) {
      const sorted = gaps.slice().sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      this.slowInRow = median > SPENT_MEDIAN_MS ? this.slowInRow + 1 : 0;
      if (this.slowInRow >= SPENT_WINDOWS) {
        this.spent = true;
        this.onSpent?.(median);
      }
      return;
    }
    if (avg <= this.budgetMs) {
      if (this.dprScale === 1 && !this.calmed && ++this.calmInRow >= CALM_WINDOWS) {
        this.calmed = true;
        this.onCalm?.();
      }
      return;
    }
    this.calmInRow = 0;
    if (this.dprScale > 0.68) {
      this.dprScale = Math.max(0.62, this.dprScale - 0.14);
      this.lower("resolution", this.dprScale);
      return;
    }
    if (!this.lower("shadows", this.dprScale)) this.exhausted = true;
  }

  /** A run of frames ended: drop the partial window. */
  reset(): void {
    this.gaps = [];
  }

  /** A new engine, at full quality: start over. */
  restart(): void {
    this.reset();
    this.exhausted = false;
    this.spent = false;
    this.slowInRow = 0;
    this.calmInRow = 0;
    this.calmed = false;
    this.dprScale = 1;
  }
}
