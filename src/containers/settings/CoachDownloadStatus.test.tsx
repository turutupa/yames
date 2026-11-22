/**
 * CoachDownloadConfirmDialog feature preservation tests.
 *
 * Locks in the two bugs fixed in this file:
 *
 * 1. Exactly one card is ever highlighted, and only while the pointer is on
 *    it. The dialog used to paint an accent border on whichever tier button
 *    opened it (`download-confirm-model-selected`), which looked like a
 *    selection the user never made; adding a hover rule on top of that lit
 *    both cards at once. The DOM half of that guarantee is asserted here
 *    (no card carries a persistent accent class); the CSS half — hover is
 *    the only accent rule left — is asserted by reading the stylesheet,
 *    since vitest runs with `css: false` and happy-dom cannot match
 *    `:hover`.
 *
 * 2. Escape closes the dialog and does NOT reach MainWindow's document-level
 *    hotkey dispatcher, which maps Escape in the settings view to "leave
 *    settings". Before the fix the settings page navigated away while the
 *    dialog stayed up.
 *
 * Also locks in the surviving per-card state (the "Installed" badge and its
 * dimming class) and the existing cancel affordances.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { readStylesheet } from "../../test/readStyles";
import { CoachDownloadConfirmDialog, DownloadErrorBar, DownloadHairline, DownloadProgressBar } from "./CoachDownloadStatus";
import { __resetCoachLoaderForTests, setCoachModelDisk, setCoachRouterDownload } from "../../hooks/coachLoader";
import type { ModelStatus } from "../../ipc.desktop";

const NOTHING_INSTALLED: ModelStatus = {
  brainReady: false,
  brainTier: null,
  brainFamily: null,
  brainSizeBytes: 0,
  voiceReady: false,
  voiceSizeBytes: 0,
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
};

const STANDARD_INSTALLED: ModelStatus = {
  ...NOTHING_INSTALLED,
  brainReady: true,
  brainTier: "standard",
};

const baseProps = {
  modelStatus: NOTHING_INSTALLED,
  studioAvailable: true,
  onCancel: vi.fn(),
  onUseInstalled: vi.fn(),
  onStartDownload: vi.fn(),
};

const cards = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".download-confirm-model"));

describe("CoachDownloadConfirmDialog — card highlighting", () => {
  it("renders both tiers", () => {
    const { container } = render(<CoachDownloadConfirmDialog {...baseProps} />);
    expect(cards(container)).toHaveLength(2);
  });

  it("gives no card a persistent accent class, so only :hover can highlight one", () => {
    const { container } = render(<CoachDownloadConfirmDialog {...baseProps} />);
    for (const card of cards(container)) {
      expect(card.className).not.toMatch(/selected/);
    }
  });

  it("still gives no card an accent class when a tier is already installed", () => {
    // `brainTier` used to double as "the tier you clicked", which is how the
    // permanent highlight got in. Installation must not resurrect it.
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} modelStatus={STANDARD_INSTALLED} />,
    );
    for (const card of cards(container)) {
      expect(card.className).not.toMatch(/selected/);
    }
  });

  it("marks only the installed tier with the badge and the dimming class", () => {
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} modelStatus={STANDARD_INSTALLED} />,
    );
    const [standard, studio] = cards(container);
    expect(standard.className).toContain("download-confirm-model-installed");
    expect(studio.className).not.toContain("download-confirm-model-installed");
    expect(container.querySelectorAll(".download-confirm-installed-badge")).toHaveLength(1);
    expect(standard.querySelector(".download-confirm-installed-badge")).not.toBeNull();
  });

  it("shows no installed badge when nothing is downloaded", () => {
    const { container } = render(<CoachDownloadConfirmDialog {...baseProps} />);
    expect(container.querySelector(".download-confirm-installed-badge")).toBeNull();
  });
});

describe("download-confirm card styling", () => {
  // Comments are stripped so these assertions are about rules, not about the
  // prose explaining them (the fix's comment names the class it removed).
  const css = readStylesheet();

  it("has no persistent -selected accent rule left", () => {
    expect(css).not.toContain("download-confirm-model-selected");
  });

  it("accents the card on hover", () => {
    expect(css).toMatch(/\.download-confirm-model:hover\s*\{/);
  });

  it("lifts the dimmed installed card on hover, after the rule that dims it", () => {
    const dim = css.indexOf(".download-confirm-model-installed {");
    const lift = css.indexOf(".download-confirm-model-installed:hover {");
    expect(dim).toBeGreaterThan(-1);
    expect(lift).toBeGreaterThan(dim);
  });
});

describe("CoachDownloadConfirmDialog — Escape handling", () => {
  // Stands in for MainWindow's unified hotkey dispatcher: a bubble-phase
  // listener on `document` that, in the settings view, leaves settings on
  // Escape. If the dialog lets Escape through, this fires — which is exactly
  // the bug ("escape exits the settings page without closing the modal").
  let ancestorEscape: ReturnType<typeof vi.fn>;
  let ancestor: (e: KeyboardEvent) => void;

  beforeEach(() => {
    ancestorEscape = vi.fn();
    ancestor = (e: KeyboardEvent) => {
      if (e.key === "Escape") ancestorEscape();
    };
    document.addEventListener("keydown", ancestor);
  });

  afterEach(() => {
    document.removeEventListener("keydown", ancestor);
  });

  it("closes the dialog and stops Escape from reaching the settings page", () => {
    const onCancel = vi.fn();
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} onCancel={onCancel} />,
    );
    // Fire on a real element inside the dialog, the way a focused button
    // does: the dialog's capture listener on `document` must run before the
    // ancestor's bubble listener on `document`.
    const cancelBtn = container.querySelector(".download-confirm-cancel") as HTMLElement;
    fireEvent.keyDown(cancelBtn, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(ancestorEscape).not.toHaveBeenCalled();
  });

  it("stops Escape pressed anywhere in the app while the dialog is open", () => {
    const onCancel = vi.fn();
    render(<CoachDownloadConfirmDialog {...baseProps} onCancel={onCancel} />);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(ancestorEscape).not.toHaveBeenCalled();
  });

  it("lets every other key through, so app hotkeys still work behind it", () => {
    const other = vi.fn();
    const otherHandler = () => other();
    document.addEventListener("keydown", otherHandler);
    render(<CoachDownloadConfirmDialog {...baseProps} />);
    fireEvent.keyDown(document.body, { key: " " });
    document.removeEventListener("keydown", otherHandler);
    expect(other).toHaveBeenCalled();
  });

  it("releases Escape once the dialog unmounts", () => {
    const onCancel = vi.fn();
    const { unmount } = render(
      <CoachDownloadConfirmDialog {...baseProps} onCancel={onCancel} />,
    );
    unmount();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
    // With the dialog gone, Escape belongs to the settings page again.
    expect(ancestorEscape).toHaveBeenCalledTimes(1);
  });
});

describe("CoachDownloadConfirmDialog — actions", () => {
  it("cancel button and overlay click both dismiss", () => {
    const onCancel = vi.fn();
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} onCancel={onCancel} />,
    );
    fireEvent.click(container.querySelector(".download-confirm-cancel") as HTMLElement);
    fireEvent.click(container.querySelector(".download-confirm-overlay") as HTMLElement);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("each card starts a download for its own tier", () => {
    const onStartDownload = vi.fn();
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} onStartDownload={onStartDownload} />,
    );
    const [standard, studio] = cards(container);
    fireEvent.click(standard.querySelector(".download-confirm-go") as HTMLElement);
    fireEvent.click(studio.querySelector(".download-confirm-go") as HTMLElement);
    expect(onStartDownload).toHaveBeenNthCalledWith(1, "standard");
    expect(onStartDownload).toHaveBeenNthCalledWith(2, "full");
  });

  it("the installed tier offers 'use' instead of a download", () => {
    const onUseInstalled = vi.fn();
    const { container } = render(
      <CoachDownloadConfirmDialog
        {...baseProps}
        modelStatus={STANDARD_INSTALLED}
        onUseInstalled={onUseInstalled}
      />,
    );
    const [standard] = cards(container);
    const btn = standard.querySelector(".download-confirm-go") as HTMLElement;
    expect(btn.className).toContain("download-confirm-go-installed");
    fireEvent.click(btn);
    expect(onUseInstalled).toHaveBeenCalledWith("standard");
  });

  it("disables the Studio button on a machine below the RAM gate", () => {
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} studioAvailable={false} />,
    );
    const [, studio] = cards(container);
    const btn = studio.querySelector(".download-confirm-go") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});

// Review c3d3g M1: the dialog stayed open on a dead Download while the Ask
// helper's download ran (the hook refuses a second one).
describe("CoachDownloadConfirmDialog — while the Ask helper downloads", () => {
  const BUSY = "The Ask helper is downloading. One download at a time: this one can start when it finishes.";
  const ROUTER = {
    onDisk: false,
    sizeBytes: 0,
    partialBytes: 0,
    downloadBytes: 1_834_426_208,
    checksumPinned: true,
    url: "https://example.invalid/yames-router-1.7b-q8_0.gguf",
    catalogueVersion: "cv1-f62e7d931c557043",
  };
  afterEach(() => __resetCoachLoaderForTests());

  it("Download is not offered, and the dialog says why; Use stays", () => {
    setCoachModelDisk({ ...STANDARD_INSTALLED, router: ROUTER }, 32_000);
    setCoachRouterDownload({ phase: "running", stage: "transfer", fraction: 0.3, downloadedBytes: 550_000_000, totalBytes: ROUTER.downloadBytes, error: null, code: null });
    const onStartDownload = vi.fn();
    const onUseInstalled = vi.fn();
    const { container } = render(
      <CoachDownloadConfirmDialog
        {...baseProps}
        modelStatus={STANDARD_INSTALLED}
        onStartDownload={onStartDownload}
        onUseInstalled={onUseInstalled}
      />,
    );
    const [standard, studio] = cards(container);
    const go = studio.querySelector(".download-confirm-go") as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.click(go);
    expect(onStartDownload).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="download-confirm-router-busy"]')?.textContent).toBe(BUSY);
    fireEvent.click(standard.querySelector(".download-confirm-go") as HTMLElement);
    expect(onUseInstalled).toHaveBeenCalledWith("standard");
  });

  it("no note when nothing is held back for it (Standard on disk, Studio greyed for RAM)", () => {
    setCoachModelDisk({ ...STANDARD_INSTALLED, router: ROUTER }, 32_000);
    setCoachRouterDownload({ phase: "running", stage: "transfer", fraction: 0.3, downloadedBytes: 550_000_000, totalBytes: ROUTER.downloadBytes, error: null, code: null });
    const { container } = render(
      <CoachDownloadConfirmDialog {...baseProps} modelStatus={STANDARD_INSTALLED} studioAvailable={false} />,
    );
    expect(container.querySelector('[data-testid="download-confirm-router-busy"]')).toBeNull();
  });

  it("with no Ask helper download (and while it is not offered) the dialog is today's", () => {
    setCoachModelDisk({ ...NOTHING_INSTALLED, router: ROUTER }, 32_000);
    const { container } = render(<CoachDownloadConfirmDialog {...baseProps} />);
    expect(container.querySelector('[data-testid="download-confirm-router-busy"]')).toBeNull();
    expect(container.textContent).not.toContain(BUSY);
    for (const c of cards(container)) expect((c.querySelector(".download-confirm-go") as HTMLButtonElement).disabled).toBe(false);
  });

  it("the bottom bar says a refused press as it is, not as 'Download failed'", () => {
    const { container } = render(<DownloadErrorBar error="" message={BUSY} onDismiss={vi.fn()} />);
    expect(container.textContent).toBe(BUSY);
    expect(container.textContent).not.toMatch(/failed/i);
  });
});

/**
 * In a Session the download is a hairline (owner, 2026-11-17): no Cancel, no
 * label strip over the big button, and nothing that takes a click.
 */
describe("DownloadHairline", () => {
  it("shows the progress with nothing to press", () => {
    const { getByTestId, container } = render(
      <DownloadHairline
        downloadProgress={{ component: "brain", fraction: 0.59, downloadedBytes: 1, totalBytes: 2, done: false }}
        downloadingTier="full"
      />,
    );
    const bar = getByTestId("download-hairline");
    expect(bar.getAttribute("aria-valuenow")).toBe("59");
    expect(container.querySelector("button")).toBeNull();
  });

  it("is a thin strip that pointer events pass through", () => {
    const css = readStylesheet("settings.css");
    const rule = css.slice(css.indexOf(".global-download-hairline {"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toMatch(/pointer-events:\s*none/);
    expect(body).toMatch(/height:\s*3px/);
  });
});

describe("DownloadProgressBar — the same words as the selector (ms2)", () => {
  const progress = {
    component: "brain",
    downloadedBytes: 1_200_000_000,
    totalBytes: 2_497_280_256,
    fraction: 0.48,
    done: false,
  };

  it("says Pause for the pause and Cancel for the cancel that removes the bytes", () => {
    const onPause = vi.fn();
    const onCancel = vi.fn();
    const { getByTestId } = render(
      <DownloadProgressBar downloadProgress={progress} downloadingTier="standard" onPause={onPause} onCancel={onCancel} />,
    );
    expect(getByTestId("download-bar-pause").textContent).toBe("Pause");
    expect(getByTestId("download-bar-cancel").textContent).toBe("Cancel");
    fireEvent.click(getByTestId("download-bar-pause"));
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(getByTestId("download-bar-cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("offers no Cancel when there is nothing of the model left to remove", () => {
    const { queryByTestId } = render(
      <DownloadProgressBar downloadProgress={{ ...progress, component: "Voice: amy" }} downloadingTier="standard" onPause={() => {}} />,
    );
    expect(queryByTestId("download-bar-cancel")).toBeNull();
  });

  it("says when it is checking the file", () => {
    const { container } = render(
      <DownloadProgressBar downloadProgress={{ ...progress, stage: "checking" }} downloadingTier="standard" onPause={() => {}} />,
    );
    expect(container.textContent).toContain("published checksum");
  });
});
