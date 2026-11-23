import { backendLabel } from "../../coach/brainTiers";
import type { CoachCapabilities } from "../../ipc.desktop";
import type { CoachModelState } from "../../hooks/coachLoader";

/**
 * Maps coach capabilities + on-disk model presence to the i18n key (and
 * interpolation params) for the Brain status line.
 *
 * Pulled out as a pure function so the mapping is unit-testable without
 * mounting the settings tree — this is the one place in the app that
 * decides whether we tell the user they have an AI brain, and it must
 * never say "active" for a build that cannot run one. Principle 4 of
 * the roadmap: "The UI never claims a capability the build does not
 * have."
 */

export type CoachStatusLabel = {
  key: string;
  params?: Record<string, string>;
  /**
   * `ok` — a real model is generating.
   * `warn` — weights are on disk but genuinely unusable (a legacy family
   *   the engine refuses; a wasted download).
   * `info` — expected, non-actionable states (template build, nothing
   *   downloaded yet, ready-but-not-loaded, warming up).
   */
  tone: "ok" | "warn" | "info";
};

/**
 * The name the running line gives the resident model (e2e finding 15: one
 * name for one model). `stock`: the tier the loader holds, named as the list
 * of models on disk names it ("Standard · Qwen3 4B"), or null when the loader
 * cannot say which tier's file is resident; `router`: the Ask helper's model.
 * Without one, the line falls back to the file's own GGUF name, which is then
 * not the name of any tier ("Qwen3 4B Instruct Awq" is the stock Standard
 * file's own metadata, so a tier's file is never left to it).
 */
export type ResidentNames = { stock?: string | null; router?: string | null };

/**
 * What the running line says the model runs on (leg cpuchk: one name for one
 * fact). `backend` is the compile-time backend, so a Vulkan build whose model
 * went to the CPU (no GPU found, or `YAMES_LLM_GPU_LAYERS=0`) said "on Vulkan";
 * the load's own answer (`modelDevice`) wins when Rust reports it.
 */
export function runsOnLabel(caps: Pick<CoachCapabilities, "backend" | "modelDevice">): string {
  if (caps.modelDevice === "cpu") return backendLabel("cpu");
  if (caps.modelDevice === "mixed") return `${backendLabel(caps.backend)} + ${backendLabel("cpu")}`;
  return backendLabel(caps.backend);
}

export function coachStatusLabel(
  caps: CoachCapabilities | null,
  brainDownloaded: boolean,
  names: ResidentNames = {},
): CoachStatusLabel | null {
  // Capabilities not fetched yet — render nothing rather than guessing.
  // A flash of "Template coach" on a machine that has a working brain
  // is exactly the kind of dishonest status this task removes.
  if (!caps) return null;

  // Checked first and independently of `brainDownloaded`: when the
  // build has no LLM at all, whether the user downloaded weights is
  // irrelevant to what they will get.
  if (!caps.llmCompiled) {
    return { key: "settings.coach.statusTemplateBuild", tone: "info" };
  }

  // A load is in flight. Neither "active" nor "not loaded" is true yet,
  // and the session that triggered it is already running on templates.
  if (caps.loading) {
    return { key: "settings.coach.statusWarmingUp", tone: "info" };
  }

  if (caps.modelResident) {
    // The router (Ask helper) resident: it writes nothing, so "Coach model
    // running" would claim a coach that is not there (review c3d3bu M3).
    if (caps.modelRole === "router") {
      return {
        key: "settings.coach.statusRouterActive",
        params: { model: names.router ?? caps.modelName ?? "model", backend: runsOnLabel(caps) },
        tone: "ok",
      };
    }
    return {
      key: "settings.coach.statusActive",
      params: {
        // The tier's name when the loader holds a tier's file; else the
        // GGUF metadata's own name, never the file name on disk.
        model: names.stock ?? caps.modelName ?? "model",
        backend: runsOnLabel(caps),
      },
      tone: "ok",
    };
  }

  if (brainDownloaded) {
    // Weights that this build refuses to load — a pre-Qwen3 family — is
    // the one genuinely actionable case, and "Update brain" sits right
    // below this line.
    if (caps.brainUpdateRecommended) {
      return { key: "settings.coach.statusLegacyWeights", tone: "warn" };
    }
    // Otherwise this is the normal resting state, not a fault: the model
    // is deliberately not resident until a session needs it, so the copy
    // says so and the tone is neutral.
    return { key: "settings.coach.statusReadyNotLoaded", tone: "info" };
  }

  return { key: "settings.coach.statusNoModel", tone: "info" };
}

/**
 * The resting "on disk, not loaded" line, told apart by the model selector's
 * state (ms1). It used to say the model "loads when you start practising";
 * since the selector a session loads nothing: a chosen model loads in the
 * background once the app is idle, Off keeps it on disk unloaded, and a
 * failed load says so. Every other line is left as `coachStatusLabel` made it.
 */
export function withLoaderState(
  label: CoachStatusLabel | null,
  state: CoachModelState,
): CoachStatusLabel | null {
  if (!label || label.key !== "settings.coach.statusReadyNotLoaded") return label;
  // Caps are refetched when the loader moves; until they land, its word wins.
  if (state === "loading") return { key: "settings.coach.statusWarmingUp", tone: "info" };
  if (state === "ready") return label;
  if (state === "failed") return { key: "settings.coach.statusLoadFailed", tone: "warn" };
  if (state === "waiting") return { key: "settings.coach.statusWaitingToLoad", tone: "info" };
  // Off, or a choice this machine cannot load: on disk, and not loaded.
  return { key: "settings.coach.statusOnDiskOff", tone: "info" };
}

/**
 * The router (Ask helper) chosen and loading (leg c3d3g-ui): "Loading the
 * coach model — written tips until it's ready" promises a model for tips that
 * the router never gives, so the line names the helper instead. Every other
 * line, and every line with the router not chosen, is left as it was.
 */
export function withRouterState(
  label: CoachStatusLabel | null,
  router: { chosen: boolean; state: string } | null | undefined,
): CoachStatusLabel | null {
  if (!label || !router) return label;
  // "No model downloaded" with the Ask helper's file whole on disk was untrue
  // (review c3d3g L3): no coach model is, and the helper is.
  const helperOnDisk = router.state !== "notDownloaded" && router.state !== "notOnThisDevice";
  if (!router.chosen) {
    if (label.key === "settings.coach.statusNoModel" && router.state === "onDisk") {
      return { key: "settings.coach.statusNoCoachModel", tone: "info" };
    }
    return label;
  }
  // Caps are refetched when the loader moves; until they land, its word wins.
  if (label.key === "settings.coach.statusWarmingUp" || router.state === "loading") return { key: "settings.coach.statusRouterLoading", tone: "info" };
  if (label.key === "settings.coach.statusNoModel" && helperOnDisk) {
    return { key: "settings.coach.statusRouterChosen", tone: "info" };
  }
  return label;
}

/**
 * The tiers line under a router status line (review c3d3g L3). While the Ask
 * helper loads, or is chosen and not loaded, "Tips and reports both use the
 * AI" (from a stock model still resident during the switch) contradicts the
 * line above it, which already says tips, notes and reports stay rule-made:
 * no second line then. A resident helper's own line (`tiersRouter`) and every
 * line with the router not chosen are left as they were.
 */
export function withRouterTiers(
  tiers: CoachStatusLabel | null,
  status: CoachStatusLabel | null,
): CoachStatusLabel | null {
  if (status?.key === "settings.coach.statusRouterLoading" || status?.key === "settings.coach.statusRouterChosen") return null;
  return tiers;
}

/**
 * Second line under the Brain status: which coach features this machine
 * actually gets the model for.
 *
 * T04b. A GPU-less machine running the shipped Vulkan build reports
 * `backend: "vulkan"` but takes ~3.8 s per rephrase against a 3 s tip
 * budget, so live tips there are templates while reports and chat — on
 * 8 s and 15 s budgets — really do use the model. Saying only "active on
 * vulkan" would be true and still mislead, which is the same dishonesty
 * `coachStatusLabel` exists to prevent.
 *
 * Returns null whenever there is nothing honest and useful to add: no
 * capabilities yet, a build with no LLM, or nothing resident to route to.
 */
export function coachTierLabel(
  caps: CoachCapabilities | null,
): CoachStatusLabel | null {
  if (!caps || !caps.llmCompiled || !caps.modelResident) return null;

  // The router resident: no tip, note or report reaches it (`modelMay`), so
  // "Reports: AI" would be untrue (review c3d3bu M3).
  if (caps.modelRole === "router") return { key: "settings.coach.tiersRouter", tone: "info" };

  // Measured, so it can be shown. Before the first rephrase we do not
  // know what this machine does and must not guess a number.
  const params =
    caps.rephraseP50Ms == null
      ? undefined
      : { seconds: (caps.rephraseP50Ms / 1000).toFixed(1) };

  return caps.tipsUseModel
    ? { key: "settings.coach.tiersAllModel", tone: "ok" }
    : {
        key: params
          ? "settings.coach.tiersTipsTemplateMeasured"
          : "settings.coach.tiersTipsTemplate",
        params,
        tone: "info",
      };
}
