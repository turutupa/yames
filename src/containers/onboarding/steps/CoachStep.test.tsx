/**
 * W4 — practice coach opt-in.
 *
 * Rendered inside the real wizard shell so the tests exercise the actual
 * contract: the commit the shell runs on Next, the Next gate, the footer, and
 * the "selection is never navigation" house rule. Capabilities come through
 * the real `ipc.ts` on the mocked Tauri transport; the coach hand-offs are
 * spies standing in for MainWindow's single `useCoachDownload`.
 */
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ModelStatus } from "../../../ipc.desktop";
import { setInvokeResponse } from "../../../test/mocks";
import { OnboardingWizard } from "../OnboardingWizard";
import type { OnboardingContext, OnboardingState } from "../onboardingMachine";
import type { WizardCoachEnv } from "../WizardContext";

const GB = 1024;

function stateAt(stepId: OnboardingState["stepId"], context: Partial<OnboardingContext> = {}): OnboardingState {
  return {
    status: "step",
    stepId,
    context: { skipped: [], visited: ["welcome", "instrument", "coach"], ...context },
  };
}

/**
 * The tier gates, as Rust computes them (`models::recommendations`). The
 * step no longer derives them from `systemMemoryMb` — that number is only
 * copy now — so a test that wants a small machine says so here.
 */
type Gates = Pick<
  ModelStatus,
  "studioRecommended" | "standardRecommended" | "brainUpdateRecommended"
>;
const ALL_TIERS: Gates = {
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
};
/** Big enough for Standard, not for Studio. */
const STANDARD_ONLY: Gates = { ...ALL_TIERS, studioRecommended: false };
/** Below the Standard floor — timing-only is the honest answer. */
const TOO_SMALL: Gates = {
  ...ALL_TIERS,
  studioRecommended: false,
  standardRecommended: false,
};

const noBrain = (gates: Gates = ALL_TIERS): ModelStatus => ({
  brainReady: false,
  brainTier: null,
  brainFamily: null,
  brainSizeBytes: 0,
  voiceReady: false,
  voiceSizeBytes: 0,
  ...gates,
});

const installed = (
  tier: "standard" | "full",
  voiceReady = true,
  over: Partial<ModelStatus> = {},
): ModelStatus => ({
  brainReady: true,
  brainTier: tier,
  brainFamily: "qwen3",
  brainSizeBytes: 2_497_280_256,
  voiceReady,
  voiceSizeBytes: 60_000_000,
  ...ALL_TIERS,
  ...over,
});

type HarnessOptions = {
  llmCompiled?: boolean;
  systemMemoryMb?: number | null;
  gates?: Gates;
  modelStatus?: ModelStatus | null;
  downloading?: boolean;
  routerDownloading?: boolean;
  downloadFraction?: number | null;
  state?: OnboardingState;
};

function harness(options: HarnessOptions = {}) {
  const {
    llmCompiled = true,
    systemMemoryMb = 32 * GB,
    gates = ALL_TIERS,
    modelStatus = noBrain(gates),
    downloading = false,
    routerDownloading,
    downloadFraction = null,
    state = stateAt("coach"),
  } = options;

  setInvokeResponse("get_coach_capabilities", {
    llmCompiled,
    modelResident: false,
    loading: false,
    backend: llmCompiled ? "vulkan" : "none",
    modelName: null,
    loadError: null,
    brainDownloaded: !!modelStatus?.brainReady,
    ...gates,
  });

  const dispatch = vi.fn();
  const coach: WizardCoachEnv = {
    systemMemoryMb,
    modelStatus,
    downloading,
    ...(routerDownloading === undefined ? {} : { routerDownloading }),
    downloadFraction,
    startDownload: vi.fn(),
    setBrainTier: vi.fn(),
  };

  const ui = (
    <OnboardingWizard
      state={state}
      dispatch={dispatch as never}
      appVersion="1.0.4"
      instrument="electric-guitar"
      instrumentChosen
      onInstrumentChange={vi.fn()}
      soundType="wood"
      themeId="obsidian"
      coachTier="off"
      alwaysOnTop
      onAlwaysOnTopChange={vi.fn()}
      startSoftClick={vi.fn()}
      stopSoftClick={vi.fn()}
      softClickPlaying={false}
      onFinish={vi.fn()}
      coach={coach}
    />
  );
  return { ui, dispatch, coach };
}

async function mount(options: HarnessOptions = {}) {
  const h = harness(options);
  await act(async () => {
    render(h.ui);
  });
  // The cards only appear once `get_coach_capabilities` has answered — the
  // step refuses to guess at the machine.
  if ((options.state ?? stateAt("coach")).stepId === "coach") {
    // A build with no model shows its one line instead (w3-setup D).
    await waitFor(() =>
      expect(screen.queryByTestId("coach-tier-off") ?? screen.queryByTestId("coach-nomodel")).toBeInTheDocument(),
    );
  }
  return h;
}

const card = (tier: "off" | "standard" | "full") => screen.getByTestId(`coach-tier-${tier}`);
const click = async (el: HTMLElement) => {
  await act(async () => {
    el.click();
  });
};
const next = () => screen.getByRole("button", { name: "Next" });
const skip = () => screen.getByRole("button", { name: "Skip" });

/** W4's folded explanation, opened as a player opens it: a press on its summary. */
const openMore = () => {
  const more = screen.getByTestId("coach-more");
  fireEvent.click(within(more).getByText("What changes with a model?"));
  if (!more.hasAttribute("open")) more.setAttribute("open", "");
  return more;
};

describe("W4 — what the screen says", () => {
  it("states what the coach does and one true privacy line", async () => {
    await mount();
    // Leg c6a: what the coach does now (it reads Takes and Paths; it no longer
    // "listens through your audio input"), the one question, and what Off keeps.
    expect(screen.getByTestId("coach-lead")).toHaveTextContent(
      "The coach reads your Takes and your Paths, and answers when you ask.",
    );
    expect(screen.getByTestId("coach-lead")).toBeVisible();
    expect(screen.queryByText(/listens through your audio input/i)).toBeNull();
    expect(screen.getByTestId("coach-question")).toHaveTextContent(
      "Should a model also put some of the coach's notes in its own words?",
    );
    // Both halves of the privacy promise: nothing leaves, nothing is recorded,
    // and it is on screen without opening anything.
    expect(
      screen.getByText(
        "Everything runs on this machine. Your audio never leaves it, and release builds never record it.",
      ),
    ).toBeVisible();
    // What Off keeps and the coach's full job are one press away.
    const off = screen.getByText(
      "Off still gives you the line, the note, the tools and answers from your Takes and Paths.",
    );
    const full = screen.getByText(/gives you Today's line, a note after a Take/);
    expect(off).not.toBeVisible();
    expect(full).not.toBeVisible();
    openMore();
    expect(off).toBeVisible();
    expect(full).toBeVisible();
  });

  // w3-polish (2026-12-09, "a wall of text"): by default the step is the
  // title, one line, the question, the privacy line and three one-line
  // choices; the long explanation waits behind one closed disclosure.
  it("shows the choice at a glance and folds the explanation, closed by default", async () => {
    await mount();
    const more = screen.getByTestId("coach-more");
    expect(more.tagName).toBe("DETAILS");
    expect(more).not.toHaveAttribute("open");
    expect(within(more).getByText("What changes with a model?")).toBeVisible();
    expect(screen.getByTestId("coach-model-buys")).not.toBeVisible();
    // Each choice is one line: the specs, not the sentence after them.
    expect(within(card("standard")).getByText("~2.5 GB download · ~4 GB RAM while running")).toBeVisible();
    expect(within(card("full")).getByText("~5 GB download · ~8 GB RAM")).toBeVisible();
    expect(card("standard")).not.toHaveTextContent(/Runs on the CPU/);
    expect(card("full")).not.toHaveTextContent(/Larger and slower/);
    // Nothing lost: those sentences are in the disclosure.
    openMore();
    expect(more).toHaveTextContent("Standard model: Qwen3 4B. Runs on the CPU if you have no GPU.");
    expect(more).toHaveTextContent("Studio model: Qwen3 8B. Larger and slower than Standard, for the same notes.");
  });

  // Review c6a M1, then c3cc: Ask's prose ships off (`PROSE_ENABLED`), so the
  // question and the line under the tiers say what a model does today: it may
  // reword the tools' note when a Listen run stops, the Listen summary and
  // (English) the tips; a Path Session's notes are rule-made (takeNote.ts)
  // and Ask answers by rule. Nothing promises advice.
  it("says under the tiers what a model buys today, and promises no advice", async () => {
    await mount();
    const buys = screen.getByTestId("coach-model-buys");
    expect(buys).not.toBeVisible();
    openMore();
    expect(buys).toBeVisible();
    expect(buys).toHaveTextContent(
      "With a model, the tools' note when a Listen run stops and the summary when Listen goes off may be in the model's own words, and in English so may the tips while you play. A Session's notes and Ask's answers stay the app's own, and everything measured comes from the app either way.",
    );
    expect(buys.textContent).not.toMatch(/general advice|gets a reply/i);
    expect(screen.getByTestId("coach-question").textContent).not.toMatch(/answer/i);
    // After the tier cards, not above them.
    const tiers = screen.getByTestId("coach-tiers");
    expect(tiers.compareDocumentPosition(buys) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("offers exactly three choices", async () => {
    await mount();
    expect(within(screen.getByTestId("coach-tiers")).getAllByRole("button")).toHaveLength(3);
  });
});

// The approved mocks (fw-shots/w3-polish/mocks wiz-coach-*, panel decisions
// 2026-12-10): the privacy promise under the choices, behind a lock; what
// Next does said inside the chosen card; the model names in the disclosure's
// lines, not on the cards; the disclosure's body behind its own rule.
describe("W4 — laid out as the mocks", () => {
  const follows = (a: Node, b: Node) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it("puts the privacy line after the choices and before the disclosure, behind a lock", async () => {
    await mount();
    const privacy = screen.getByTestId("coach-privacy");
    expect(follows(screen.getByTestId("coach-tiers"), privacy)).toBe(true);
    expect(follows(privacy, screen.getByTestId("coach-more"))).toBe(true);
    expect(follows(privacy, screen.getByTestId("coach-question"))).toBe(false);
    expect(screen.getByTestId("coach-tiers").contains(privacy)).toBe(false);
    expect(privacy.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(privacy).toHaveTextContent(
      "Everything runs on this machine. Your audio never leaves it, and release builds never record it.",
    );
  });

  it("keeps the reason for the recommendation between the choices and the privacy line", async () => {
    // A Studio already on disk, on a machine that runs it: the reason (already
    // downloaded) is under the cards while Off is the card chosen.
    await mount({ modelStatus: installed("full") });
    await click(card("off"));
    const reason = screen.getByTestId("coach-recommendation-reason");
    expect(follows(screen.getByTestId("coach-tiers"), reason)).toBe(true);
    expect(follows(reason, screen.getByTestId("coach-privacy"))).toBe(true);
  });

  it("says inside the chosen card that the download starts on Next, and nowhere else", async () => {
    await mount();
    const note = "The download starts when you continue and keeps running in the background.";
    expect(within(card("standard")).getByText(note)).toBeVisible();
    expect(screen.getAllByText(note)).toHaveLength(1);
    // Choosing Off: no download, no note on any card.
    await click(card("off"));
    expect(screen.queryByText(note)).toBeNull();
    // Studio chosen: the note follows the choice.
    await click(card("full"));
    expect(within(card("full")).getByText(note)).toBeVisible();
    expect(within(card("standard")).queryByText(note)).toBeNull();
  });

  it("names no model on the cards; the disclosure's lines name them, led by a bold label", async () => {
    await mount();
    for (const tier of ["off", "standard", "full"] as const) expect(card(tier)).not.toHaveTextContent(/Qwen/);
    const more = openMore();
    const standard = within(more).getByTestId("coach-note-standard");
    const studio = within(more).getByTestId("coach-note-studio");
    expect(standard).toHaveTextContent("Qwen3 4B");
    expect(studio).toHaveTextContent("Qwen3 8B");
    expect(standard.querySelector("b")).toHaveTextContent("Standard model:");
    expect(studio.querySelector("b")).toHaveTextContent("Studio model:");
  });

  it("keeps what the coach does in the disclosure, indented in its own body", async () => {
    await mount();
    const more = openMore();
    const body = more.querySelector(".onboarding-more-body") as HTMLElement;
    expect(body).not.toBeNull();
    expect(body.firstElementChild).toHaveTextContent(/gives you Today's line, a note after a Take/);
    expect(body).toContainElement(screen.getByTestId("coach-model-buys"));
    expect(body).toContainElement(screen.getByTestId("coach-note-standard"));
  });
});

describe("W4 — recommendation is preselected", () => {
  it("preselects Standard on a capable machine", async () => {
    await mount();
    expect(card("standard")).toHaveAttribute("aria-pressed", "true");
    expect(within(card("standard")).getByText("Recommended")).toBeInTheDocument();
    expect(card("off")).toHaveAttribute("aria-pressed", "false");
  });

  // w3-polish: with every model greyed, each card already gives the reason on
  // its own line, so it is not said a third time under the cards.
  // w3-setup D (the panel, 2026-12-11): on a build with no model, the two
  // choices that can never be chosen are not shown greyed ("Not available in
  // this build" read as locked or broken), nor the question about them or
  // the fold that explains them. One line says what is true, the privacy
  // promise under it; Next keeps Off; there is nothing to skip.
  it("on a build with no LLM, says so in one line instead of greyed choices (coach-nomodel)", async () => {
    await mount({ llmCompiled: false });
    const block = screen.getByTestId("coach-nomodel");
    expect(block).toHaveTextContent("The coach works as it is in this build. Nothing to download.");
    expect(within(block).getByTestId("coach-privacy")).toBeInTheDocument();
    expect(screen.queryByTestId("coach-tiers")).toBeNull();
    expect(screen.queryByTestId("coach-question")).toBeNull();
    expect(screen.queryByTestId("coach-more")).toBeNull();
    expect(screen.queryByText("Not available in this build.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();
    expect(next()).toBeEnabled();
  });

  it("a low-RAM model build keeps its greyed cards with their reason", async () => {
    await mount({ systemMemoryMb: 4 * GB, gates: TOO_SMALL });
    expect(screen.queryByTestId("coach-nomodel")).toBeNull();
    expect(card("standard")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Skip" })).toBeInTheDocument();
  });

  it("preselects timing-only on a machine below the Standard floor", async () => {
    await mount({ systemMemoryMb: 4 * GB, gates: TOO_SMALL });
    expect(card("off")).toHaveAttribute("aria-pressed", "true");
    // Settings gained the same gate in T04c; the card says so here too.
    expect(card("standard")).toBeDisabled();
    expect(card("standard")).toHaveTextContent("The Standard model needs at least 8 GB of RAM — this machine has 4 GB.");
    expect(card("full")).toHaveTextContent("this machine has 4 GB");
    expect(screen.queryByTestId("coach-recommendation-reason")).toBeNull();
  });

  // The mocks (2026-12-10): "already downloaded" is said inside the chosen
  // card, and once: the reason line under the cards does not repeat it.
  it("preselects the brain that is already downloaded, and says so once, in its card", async () => {
    await mount({ modelStatus: installed("standard") });
    expect(card("standard")).toHaveAttribute("aria-pressed", "true");
    expect(within(card("standard")).getByTestId("coach-card-note")).toHaveTextContent("Already downloaded");
    expect(screen.getAllByText(/Already downloaded/)).toHaveLength(1);
    expect(screen.queryByTestId("coach-recommendation-reason")).toBeNull();
  });

  // w3-polish2 #23: the reason line is the RECOMMENDED tier's. It is left out
  // only when the chosen card is that tier (its card says it); with both on
  // disk and Studio chosen, Standard's reason stays.
  it("keeps the recommended tier's reason when another downloaded tier is chosen", async () => {
    const tier = (t: "standard" | "full") => ({
      tier: t,
      onDisk: true,
      sizeBytes: 2_497_280_256,
      family: "qwen3",
      updateRecommended: false,
      partialBytes: 0,
      downloadBytes: 2_497_280_256,
      checksumPinned: true,
      olderCopyBytes: 0,
    });
    await mount({ modelStatus: installed("standard", true, { tiers: [tier("standard"), tier("full")] } as Partial<ModelStatus>) });
    expect(card("standard")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("coach-recommendation-reason")).toBeNull();
    await click(card("full"));
    expect(card("full")).toHaveAttribute("aria-pressed", "true");
    expect(within(card("full")).getByTestId("coach-card-note")).toHaveTextContent("Already downloaded");
    expect(screen.getByTestId("coach-recommendation-reason")).toHaveTextContent("Already downloaded on this machine");
  });
});

describe("W4 — Studio is greyed with the reason when the machine is too small (decision 5)", () => {
  it("names the RAM this machine actually has", async () => {
    await mount({ systemMemoryMb: 8 * GB, gates: STANDARD_ONLY });
    expect(card("full")).toBeDisabled();
    expect(within(card("full")).getByText(/Studio needs at least 16 GB of RAM/)).toHaveTextContent(
      "this machine has 8 GB",
    );
  });

  // The gate is Rust's, and its floor has slack for the firmware and iGPU
  // reservations that keep a real 16 GB machine from ever reporting 16 GiB.
  it("is selectable on a real 16 GB machine", async () => {
    await mount({ systemMemoryMb: 15_872 });
    expect(card("full")).toBeEnabled();
    expect(within(card("full")).queryByText(/needs at least 16 GB/)).toBeNull();
  });

  it("is selectable when the RAM query failed rather than falsely locked", async () => {
    await mount({ systemMemoryMb: 0 });
    expect(card("full")).toBeEnabled();
  });
});

describe("W4 — selection never advances (house rule)", () => {
  it("clicking any card only selects it", async () => {
    const { dispatch } = await mount();
    for (const tier of ["off", "standard", "full"] as const) {
      await click(card(tier));
      expect(card(tier)).toHaveAttribute("aria-pressed", "true");
    }
    expect(dispatch).not.toHaveBeenCalled();
    expect(next()).toBeEnabled();
  });

  it("selecting a brain does not start a download", async () => {
    const { coach } = await mount();
    await click(card("full"));
    await click(card("standard"));
    expect(coach.startDownload).not.toHaveBeenCalled();
    expect(coach.setBrainTier).not.toHaveBeenCalled();
  });
});

describe("W4 — the commit on Next", () => {
  it("persists the tier, records the context and hands off the download once", async () => {
    const { dispatch, coach } = await mount();
    await click(card("standard"));
    await click(next());

    expect(coach.setBrainTier).toHaveBeenCalledTimes(1);
    expect(coach.setBrainTier).toHaveBeenCalledWith("standard");
    expect(coach.startDownload).toHaveBeenCalledTimes(1);
    expect(coach.startDownload).toHaveBeenCalledWith("standard");
    // Context first (so W5/W6 gate correctly), then the move.
    expect(dispatch).toHaveBeenNthCalledWith(1, {
      type: "SET_CONTEXT",
      patch: { coachTier: "standard", tryListening: false },
    });
    expect(dispatch).toHaveBeenNthCalledWith(2, { type: "NEXT" });
  });

  it("never downloads for a timing-only user", async () => {
    const { dispatch, coach } = await mount();
    await click(card("off"));
    await click(next());
    expect(coach.startDownload).not.toHaveBeenCalled();
    expect(coach.setBrainTier).toHaveBeenCalledWith("off");
    expect(dispatch).toHaveBeenNthCalledWith(1, {
      type: "SET_CONTEXT",
      patch: { coachTier: "off", tryListening: false },
    });
  });

  it("persists nothing and downloads nothing on Skip", async () => {
    const { dispatch, coach } = await mount();
    await click(card("standard"));
    await click(skip());
    expect(coach.startDownload).not.toHaveBeenCalled();
    expect(coach.setBrainTier).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: "SKIP_STEP" });
  });

  it("re-downloads nothing when the tier is already complete on disk", async () => {
    const { coach } = await mount({ modelStatus: installed("standard") });
    await click(next());
    expect(coach.setBrainTier).toHaveBeenCalledWith("standard");
    expect(coach.startDownload).not.toHaveBeenCalled();
  });

  // The short-circuit above matched only the tier, so a pre-Qwen3 install of
  // the same tier walked through onboarding untouched and then answered
  // every prompt with visible ChatML artifacts. Family is part of
  // "already here".
  it("re-downloads a brain of the right tier but a superseded family", async () => {
    const { coach } = await mount({
      modelStatus: installed("standard", true, {
        brainFamily: "legacy",
        brainUpdateRecommended: true,
      }),
    });
    await click(card("standard"));
    await click(next());
    expect(coach.startDownload).toHaveBeenCalledTimes(1);
    expect(coach.startDownload).toHaveBeenCalledWith("standard");
  });

  it("fetches the missing voices for a brain that is installed without them", async () => {
    const { coach } = await mount({ modelStatus: installed("standard", false) });
    await click(next());
    expect(coach.startDownload).toHaveBeenCalledTimes(1);
    expect(coach.startDownload).toHaveBeenCalledWith("standard");
  });

  it("does not start a second download while one is already running", async () => {
    const { coach } = await mount({ downloading: true, downloadFraction: 0.3 });
    await click(card("standard"));
    await click(next());
    expect(coach.setBrainTier).toHaveBeenCalledWith("standard");
    expect(coach.startDownload).not.toHaveBeenCalled();
  });
});

// Review c3d3g M1: Next used to set the tier and start nothing, without a
// word, while the Ask helper's download ran (the hook refuses a second one).
describe("W4 — while the Ask helper downloads (one download at a time)", () => {
  const BUSY = "The Ask helper is downloading. One download at a time: this one can start when it finishes.";

  it("a tier that needs a download is not offered, and its card says why", async () => {
    const { coach } = await mount({ routerDownloading: true });
    expect(card("standard")).toBeDisabled();
    expect(card("full")).toBeDisabled();
    expect(card("standard")).toHaveTextContent(BUSY);
    expect(card("full")).toHaveTextContent(BUSY);
    expect(card("off")).not.toBeDisabled();
    // Standard was recommended and staged: Next waits, nothing is set or started.
    expect(next()).toBeDisabled();
    await click(next());
    expect(coach.setBrainTier).not.toHaveBeenCalled();
    expect(coach.startDownload).not.toHaveBeenCalled();
    expect(screen.queryByText(/download begins|starts downloading/i)).toBeNull();
  });

  it("Off and Skip still go on", async () => {
    const { coach, dispatch } = await mount({ routerDownloading: true });
    await click(card("off"));
    expect(next()).not.toBeDisabled();
    await click(next());
    expect(coach.setBrainTier).toHaveBeenCalledWith("off");
    expect(coach.startDownload).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith({ type: "NEXT" });
  });

  it("a tier already complete on disk needs no download and stays offered", async () => {
    const { coach } = await mount({ routerDownloading: true, modelStatus: installed("standard") });
    expect(card("standard")).not.toBeDisabled();
    expect(card("standard")).not.toHaveTextContent(BUSY);
    await click(next());
    expect(coach.setBrainTier).toHaveBeenCalledWith("standard");
    expect(coach.startDownload).not.toHaveBeenCalled();
  });

  it("with no Ask helper download (and while it is not offered) the step is today's", async () => {
    const { coach } = await mount({ routerDownloading: false });
    expect(card("standard")).not.toBeDisabled();
    expect(screen.queryByText(BUSY)).toBeNull();
    await click(next());
    expect(coach.startDownload).toHaveBeenCalledWith("standard");
  });
});

// Leg c6a, judgement call 29: "Try the listening feature anyway" asked for an
// input and eight beats, a microphone push in the coach's step. It left, and
// nothing in the step asks for the microphone or for grading.
describe("W4 — no listening push", () => {
  it("offers no listening box, whatever is chosen and whether or not W5 ran", async () => {
    await mount({ state: stateAt("coach", { visited: ["welcome", "instrument", "coach"] }) });
    await click(card("off"));
    expect(screen.queryByTestId("coach-try-listening")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("records no listening intent for a player who chose Off", async () => {
    const { dispatch } = await mount({ llmCompiled: false });
    await click(next());
    expect(dispatch).toHaveBeenNthCalledWith(1, {
      type: "SET_CONTEXT",
      patch: { coachTier: "off", tryListening: false },
    });
  });
});

describe("W4 — the download bar in the footer", () => {
  it("shows the progress of the download the step handed off", async () => {
    await mount({ downloading: true, downloadFraction: 0.42 });
    const bar = screen.getByTestId("onboarding-download-bar");
    expect(bar).toHaveAttribute("aria-valuenow", "42");
  });

  it("survives the move to a later step", async () => {
    await mount({
      downloading: true,
      downloadFraction: 0.6,
      state: stateAt("ready", { coachTier: "standard" }),
    });
    expect(screen.getByTestId("onboarding-download-bar")).toHaveAttribute(
      "aria-valuenow",
      "60",
    );
  });

  it("is absent when nothing is downloading", async () => {
    await mount();
    expect(screen.queryByTestId("onboarding-download-bar")).toBeNull();
  });
});
