/**
 * The router's row in the model selector (leg c3d3bu): every state, the
 * presses, the languages. Driven through the row's feed with fakes: the
 * loader's wiring is leg c3d3b's; whether Rust offers it does not matter here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../i18n";
import { CoachModelSelector, routerStateText } from "./CoachModelSelector";
import {
  routerLangNames,
  routerRow,
  routerRowShown,
  setRouterRowFeed,
  type RouterActions,
  type RouterRowInput,
} from "./CoachModelSelectorRouter";
import {
  __resetCoachLoaderForTests,
  getCoachModelSnapshot,
  openCoachStartupGate,
  setCoachModelChoice,
  setCoachModelDisk,
  setCoachModelDownload,
} from "../../hooks/coachLoader";
import type { ModelStatus, RouterStatus } from "../../ipc";
import { __setRouterLangsForTests } from "../../coach/ask/routerModel";
import { mockInvoke, setInvokeResponse } from "../../test/mocks";

const BYTES = 1_834_426_208;

function status(over: Partial<RouterStatus> = {}): RouterStatus {
  return {
    onDisk: false,
    sizeBytes: 0,
    partialBytes: 0,
    downloadBytes: BYTES,
    checksumPinned: true,
    url: "https://example.invalid/router.gguf",
    catalogueVersion: "cv1-f62e7d931c557043",
    ...over,
  };
}

const RESIDENT = { modelResident: true, loading: false, modelRole: "router" as const, routerCold: false };

function input(over: Partial<RouterRowInput> = {}): RouterRowInput {
  return { status: status(), freeBytes: 100e9, chosen: false, caps: { modelResident: false }, ...over };
}

let actions: { [K in keyof RouterActions]: ReturnType<typeof vi.fn> };

function feed(over: Partial<RouterRowInput> = {}) {
  act(() => setRouterRowFeed({ input: input(over), actions }));
}

const NOTHING = {
  brainReady: false,
  brainTier: null,
  brainFamily: null,
  brainSizeBytes: 0,
  voiceReady: false,
  voiceSizeBytes: 0,
  studioRecommended: true,
  standardRecommended: true,
  brainUpdateRecommended: false,
} as ModelStatus;

async function mount() {
  setInvokeResponse("get_coach_capabilities", () => ({ llmCompiled: true, modelResident: false, modelName: null, loadError: null }));
  setCoachModelDisk(NOTHING, 32_768);
  setCoachModelChoice("off");
  await act(async () => {
    await openCoachStartupGate();
  });
  const { container } = render(<CoachModelSelector />);
  // By its class, not its English name: some tests run in other languages.
  return container.querySelector<HTMLElement>(".coach-model-button")!;
}

const routerEl = () => document.querySelector<HTMLElement>('.coach-model-row[data-router]');

beforeEach(() => {
  // The shipped English-only switch, pinned here so these hold whatever
  // `ROUTER_LANGS` says (`routerSwitch.test.ts` pins the switch itself).
  __setRouterLangsForTests(["en"]);
  __resetCoachLoaderForTests();
  actions = { choose: vi.fn(), download: vi.fn(), pause: vi.fn(), discard: vi.fn() };
});
afterEach(async () => {
  __setRouterLangsForTests(null);
  cleanup();
  setRouterRowFeed(null);
  __resetCoachLoaderForTests();
  delete (navigator as unknown as { connection?: unknown }).connection;
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("routerRow: the row's state, from Rust's words and the loader's", () => {
  it("no row when the router is not offered (null or absent)", () => {
    expect(routerRow(input({ status: null }), "en")).toBeNull();
    expect(routerRow(input({ status: undefined }), "en")).toBeNull();
  });

  it("each state", () => {
    const s = (over: Partial<RouterRowInput>, lang = "en") => routerRow(input(over), lang)!.state;
    expect(s({})).toBe("notDownloaded");
    expect(s({ status: status({ onDisk: true, sizeBytes: BYTES }) })).toBe("onDisk");
    expect(s({ status: status({ onDisk: true }), chosen: true })).toBe("waiting");
    expect(s({ status: status({ onDisk: true }), chosen: true, loading: true })).toBe("loading");
    expect(s({ status: status({ onDisk: true }), chosen: true, caps: { ...RESIDENT, routerCold: true } })).toBe("warming");
    expect(s({ status: status({ onDisk: true }), chosen: true, caps: { ...RESIDENT, loading: true } })).toBe("warming");
    expect(s({ status: status({ onDisk: true }), chosen: true, caps: RESIDENT })).toBe("ready");
    // A stock model resident is not the router being ready.
    expect(s({ status: status({ onDisk: true }), chosen: true, caps: { ...RESIDENT, modelRole: "stock" } })).toBe("waiting");
    expect(s({ status: status({ onDisk: true }), chosen: false, caps: RESIDENT, unloading: true })).toBe("unloading");
    expect(s({ status: status({ onDisk: true }), chosen: true, failed: true })).toBe("failed");
    expect(s({ noModelHere: "noLlm" })).toBe("notOnThisDevice");
  });

  it("a part kept from before is a paused download; the size is the pinned file's", () => {
    const row = routerRow(input({ status: status({ partialBytes: 900_000_000 }) }), "en")!;
    expect(row.download).toMatchObject({ phase: "paused", downloadedBytes: 900_000_000, totalBytes: BYTES });
    expect(row.sizeBytes).toBe(BYTES);
    expect(row.canDownload).toBe(true);
  });

  it("Download only when it fits, nothing else runs, and the app's language is one it understands", () => {
    expect(routerRow(input({}), "en")!.canDownload).toBe(true);
    expect(routerRow(input({ freeBytes: 1e9 }), "en")!.canDownload).toBe(false);
    expect(routerRow(input({ otherDownloadRunning: true }), "en")!.canDownload).toBe(false);
    expect(routerRow(input({}), "en-GB")!.canDownload).toBe(true);
    // English only: de, fr and zh-CN were in the list until 2026-11-22 23:35.
    for (const lang of ["de", "fr", "zh-CN", "zh-TW", "es", "ja", "ru"]) expect(routerRow(input({}), lang)!.canDownload, lang).toBe(false);
  });

  it("outside its languages it cannot be chosen, unless it is already the choice", () => {
    const onDisk = { status: status({ onDisk: true }) };
    expect(routerRow(input(onDisk), "es")!.selectable).toBe(false);
    expect(routerRow(input({ ...onDisk, chosen: true }), "es")!.selectable).toBe(true);
    expect(routerRow(input(onDisk), "zh-TW")!.langsHere).toBe(false);
    expect(routerRow(input(onDisk), "zh-CN")!.langsHere).toBe(false);
    expect(routerRow(input(onDisk), "de")!.langsHere).toBe(false);
    expect(routerRow(input(onDisk), "en")!.langsHere).toBe(true);
    // Unloading is never a press.
    expect(routerRow(input({ ...onDisk, unloading: true }), "en")!.selectable).toBe(false);
  });

  it("drawn in English always; elsewhere only when something of it is here", () => {
    const shown = (over: Partial<RouterRowInput>, lang: string) => routerRowShown(routerRow(input(over), lang)!);
    expect(shown({}, "en")).toBe(true);
    expect(shown({ noModelHere: "phone" }, "en")).toBe(true);
    for (const lang of ["de", "fr", "zh-CN", "es"]) {
      expect(shown({}, lang), lang).toBe(false);
      expect(shown({ noModelHere: "phone" }, lang), lang).toBe(false);
      expect(shown({ status: status({ partialBytes: 1 }) }, lang), lang).toBe(true);
      expect(shown({ status: status({ onDisk: true }) }, lang), lang).toBe(true);
      expect(shown({ status: status({ onDisk: true }), chosen: true }, lang), lang).toBe(true);
      // A failed or cancelled download left nothing: no row.
      expect(shown({ download: { phase: "cancelled", stage: "brain", fraction: null, downloadedBytes: null, totalBytes: null, error: null, code: null } }, lang), lang).toBe(false);
    }
  });

  it("names its languages in the reader's own, Simplified Chinese by name", () => {
    expect(routerLangNames("en", ["en"])).toBe("English");
    expect(routerLangNames("en", ["en", "de", "fr", "zh-CN"])).toBe("English, German, French, and Simplified Chinese");
  });
});

describe("the selector with the router's row", () => {
  it("no feed: no row (today's selector)", async () => {
    const button = await mount();
    fireEvent.click(button);
    expect(routerEl()).toBeNull();
    expect(screen.getByRole("menu").textContent).not.toContain("Ask helper");
  });

  it("offered, not downloaded: its name, size, what it does, its languages, and Download is the only start", async () => {
    const button = await mount();
    feed();
    fireEvent.click(button);
    const row = routerEl()!;
    expect(row.textContent).toContain("Ask helper · Qwen3 1.7B · 1.8 GB");
    expect(row.textContent).toContain("Not downloaded");
    // Review c3d3bu L9: it picks an answer; it claims no understanding.
    // Review c3d3g L4: "an answer", not "the right answer" (no promise it is right).
    expect(row.textContent).toContain("Only helps Ask pick an answer for what you type. It writes nothing: tips and notes stay rule-made.");
    expect(row.textContent).not.toContain("the right answer");
    expect(row.textContent).toContain("Works with requests in English.");
    expect(row.textContent).not.toMatch(/German|French|Chinese/);
    expect(row.textContent).not.toMatch(/[Uu]nderstand/);
    expect(actions.download).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Download: Ask helper/ }));
    expect(actions.download).toHaveBeenCalledTimes(1);
    expect(actions.choose).not.toHaveBeenCalled();
  });

  it("asks first on a metered connection", async () => {
    (navigator as unknown as { connection?: unknown }).connection = { type: "cellular" };
    const button = await mount();
    feed();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Download: Ask helper/ }));
    expect(actions.download).not.toHaveBeenCalled();
    expect(routerEl()!.textContent).toContain("mobile data");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Download anyway: Ask helper/ }));
    expect(actions.download).toHaveBeenCalledTimes(1);
  });

  it("downloading: progress in bytes, Pause and Cancel; then the check", async () => {
    const button = await mount();
    feed({ download: { phase: "running", stage: "brain", fraction: 0.5, downloadedBytes: 917_213_104, totalBytes: BYTES, error: null } });
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("0.9 of 1.8 GB");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Pause: Ask helper/ }));
    expect(actions.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("menuitem", { name: /^Cancel: Ask helper/ }));
    expect(actions.discard).toHaveBeenCalledTimes(1);
    feed({ download: { phase: "running", stage: "checking", fraction: 0.3, error: null } });
    expect(routerEl()!.textContent).toContain("published checksum");
  });

  it("paused: Resume and Cancel; failed: Try again; a checksum mismatch says the file was removed", async () => {
    const button = await mount();
    feed({ status: status({ partialBytes: 900_000_000 }) });
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Paused at 0.9 of 1.8 GB");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Resume: Ask helper/ }));
    expect(actions.download).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("menuitem", { name: /^Cancel: Ask helper/ })).toBeTruthy();
    feed({ download: { phase: "failed", stage: "brain", fraction: null, error: "x", code: "checksum" } });
    expect(routerEl()!.textContent).toContain("didn't match its published checksum");
    expect(screen.getByRole("menuitem", { name: /^Try again: Ask helper/ })).toBeTruthy();
  });

  it("downloaded: choosing it is the press; the loader does the rest", async () => {
    const button = await mount();
    feed({ status: status({ onDisk: true, sizeBytes: BYTES }) });
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Downloaded, not loaded");
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Ask helper/ }));
    expect(actions.choose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("chosen: waiting, loading, warming up, ready, each named on the button; Off is not ticked", async () => {
    const button = await mount();
    const onDisk = { status: status({ onDisk: true, sizeBytes: BYTES }), chosen: true };
    feed(onDisk);
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, waiting to load");
    feed({ ...onDisk, loading: true });
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, loading");
    feed({ ...onDisk, caps: { ...RESIDENT, routerCold: true } });
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, warming up");
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Warming up. Ask uses it once this is done, never during a Take");
    expect(screen.getByRole("menuitemradio", { name: /Ask helper/ }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("menuitemradio", { name: /^Off/ }).getAttribute("aria-checked")).toBe("false");
    // Pressing the chosen row again asks nothing of the loader.
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Ask helper/ }));
    expect(actions.choose).not.toHaveBeenCalled();
    feed({ ...onDisk, caps: RESIDENT });
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, ready");
  });

  it("unloading: said, and not a press", async () => {
    const button = await mount();
    feed({ status: status({ onDisk: true }), caps: RESIDENT, unloading: true });
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Unloading…");
    const option = screen.getByRole("menuitemradio", { name: /Ask helper/ });
    expect(option.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(option);
    expect(actions.choose).not.toHaveBeenCalled();
  });

  it("failed: the reason, and choosing it again is Retry", async () => {
    const button = await mount();
    feed({ status: status({ onDisk: true }), chosen: true, failed: true, failure: "no usable file" });
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, couldn't load");
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Couldn't load (no usable file). Choose it to try again");
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Ask helper/ }));
    expect(actions.choose).toHaveBeenCalledTimes(1);
  });

  it("never a row that silently does nothing: in a language it is not offered in, nothing of it here, no row; on disk, it says so and offers no press", async () => {
    await i18n.changeLanguage("es");
    const button = await mount();
    feed();
    fireEvent.click(button);
    // As before the router was offered: Off and the two stock rows only.
    expect(routerEl()).toBeNull();
    expect(screen.getByRole("menu").textContent).not.toContain("Qwen3 1.7B");
    feed({ status: status({ partialBytes: 400_000_000 }) });
    const kept = routerEl()!;
    expect(kept.querySelector('[data-router-langs="not-here"]')).not.toBeNull();
    // A kept download can be cancelled, never resumed here.
    expect([...kept.querySelectorAll('[role="menuitem"]:not([aria-disabled])')].map((el) => el.textContent)).toEqual(["Cancelar"]);
    feed({ status: status({ onDisk: true }) });
    const option = routerEl()!.querySelector('[role="menuitemradio"]')!;
    expect(option.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(option);
    expect(actions.choose).not.toHaveBeenCalled();
  });

  it("German (in the list until 2026-11-22 23:35): offered, not downloaded, the selector is exactly as before: no row", async () => {
    await i18n.changeLanguage("de");
    const button = await mount();
    fireEvent.click(button);
    const before = screen.getByRole("menu").textContent;
    // Offered by Rust, not downloaded: the menu, open, does not change.
    feed();
    expect(routerEl()).toBeNull();
    expect(screen.getByRole("menu").textContent).toBe(before);
    expect(screen.getByRole("menu").textContent).not.toContain("Qwen3 1.7B");
  });

  it("English only: zh-TW and zh-CN are not its languages; en is", async () => {
    await i18n.changeLanguage("zh-TW");
    const button = await mount();
    feed({ status: status({ onDisk: true }) });
    fireEvent.click(button);
    expect(routerEl()!.querySelector('[data-router-langs="not-here"]')).not.toBeNull();
    cleanup();
    await i18n.changeLanguage("zh-CN");
    render(<CoachModelSelector />);
    fireEvent.click(screen.getByRole("button", { name: /./ }));
    expect(routerEl()!.querySelector('[data-router-langs="not-here"]')).not.toBeNull();
    cleanup();
    await i18n.changeLanguage("en");
    render(<CoachModelSelector />);
    fireEvent.click(screen.getByRole("button", { name: /./ }));
    expect(routerEl()!.querySelector('[data-router-langs="here"]')).not.toBeNull();
  });

  it("wired to the loader: Rust's `router` makes the row; Download goes through the router's own download; Off unchooses it", async () => {
    setInvokeResponse("get_coach_capabilities", () => ({ llmCompiled: true, modelResident: false, modelName: null, loadError: null }));
    setInvokeResponse("start_model_download", () => 1);
    setCoachModelDisk({ ...NOTHING, freeBytes: 100e9, router: status() } as ModelStatus, 32_768);
    setCoachModelChoice("off");
    await act(async () => {
      await openCoachStartupGate();
    });
    const { container } = render(<CoachModelSelector />);
    const button = container.querySelector<HTMLElement>(".coach-model-button")!;
    fireEvent.click(button);
    expect(routerEl()!.textContent).toContain("Ask helper · Qwen3 1.7B · 1.8 GB");
    fireEvent.click(screen.getByRole("menuitem", { name: /^Download: Ask helper/ }));
    expect(mockInvoke).toHaveBeenCalledWith("start_model_download", expect.objectContaining({ component: "router", tier: "router" }));
    // Downloaded: chosen through the loader, saved like a stock tier.
    act(() => setCoachModelDisk({ ...NOTHING, freeBytes: 100e9, router: status({ onDisk: true, sizeBytes: BYTES }) } as ModelStatus, 32_768));
    if (!screen.queryByRole("menu")) fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Ask helper/ }));
    expect(getCoachModelSnapshot().router?.chosen).toBe(true);
    expect(button.getAttribute("aria-label")).toMatch(/^Coach model: Ask helper, /);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitemradio", { name: /^Off/ }));
    expect(button.getAttribute("aria-label")).toMatch(/^Coach model: Off/);
  });

  it("the stored choice in a language it does not understand: still chosen, and says Ask works from its own rules", async () => {
    await i18n.changeLanguage("es");
    const button = await mount();
    feed({ status: status({ onDisk: true }), chosen: true, caps: RESIDENT });
    fireEvent.click(button);
    expect(routerEl()!.querySelector('[data-router-langs="not-here"]')!.textContent).toBe(
      i18n.t("coachModel.router.langsNotHereChosen", { langs: routerLangNames("es") }),
    );
    expect(screen.getByRole("menuitemradio", { name: new RegExp(i18n.t("coachModel.router.name")) }).getAttribute("aria-checked")).toBe("true");
  });
});

describe("the button and the menu with the router chosen (leg c3d3g-ui)", () => {
  const mark = (button: HTMLElement) => button.querySelector(".coach-model-mark")!.getAttribute("data-state");

  it("chosen in a language it does not work in: the button says it is not used here, and its mark reads as Off (review L4)", async () => {
    await i18n.changeLanguage("es");
    const button = await mount();
    feed({ status: status({ onDisk: true }), chosen: true, caps: RESIDENT });
    expect(button.getAttribute("aria-label")).toBe(
      i18n.t("coachModel.button", { choice: i18n.t("coachModel.router.name"), state: i18n.t("coachModel.short.notUsedHere") }),
    );
    expect(button.getAttribute("aria-label")).not.toContain(i18n.t("coachModel.short.ready"));
    expect(mark(button)).toBe("off");
    // In one of its languages: ready, as before.
    await act(async () => {
      await i18n.changeLanguage("en");
    });
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, ready");
    expect(mark(button)).toBe("ready");
  });

  it("keyboard focus lands on the router's item, past a stock row with two presses (review L5)", async () => {
    const button = await mount();
    act(() => setCoachModelDownload({ tier: "standard", phase: "paused", stage: "brain", fraction: 0.4, error: null }));
    feed({ status: status({ onDisk: true }), chosen: true, caps: RESIDENT });
    fireEvent.keyDown(button, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitemradio", { name: /Ask helper/ }));
  });

  it("a stock download running while the router is chosen: the mark is the router's state, as the text is (review L6)", async () => {
    const button = await mount();
    feed({ status: status({ onDisk: true }), chosen: true, caps: RESIDENT });
    act(() => setCoachModelDownload({ tier: "standard", phase: "running", stage: "brain", fraction: 0.4, error: null }));
    expect(button.getAttribute("aria-label")).toBe("Coach model: Ask helper, ready");
    expect(mark(button)).toBe("ready");
    // Its own download running: the mark spins, as the text says.
    feed({ status: status(), chosen: true, download: { phase: "running", stage: "brain", fraction: 0.5, downloadedBytes: 1, totalBytes: 2, error: null, code: null } });
    expect(mark(button)).toBe("downloading");
  });
});

// Review c3d3j finding 3: outside its languages the loader never loads a
// chosen router, so its row must not promise "Loads when the app is idle".
describe("the router row's state line outside its languages", () => {
  const t = i18n.getFixedT("en");
  const row = (langsHere: boolean) =>
    ({ state: "waiting", langsHere, chosen: true, download: null, space: null }) as unknown as Parameters<typeof routerStateText>[0];
  it("chosen and waiting in one of its languages: loads when the app is idle", () => {
    expect(routerStateText(row(true), t, null)).toBe("Loads when the app is idle, never during a Take");
  });
  it("chosen and waiting in another language: downloaded, not loaded, not used here", () => {
    expect(routerStateText(row(false), t, null)).toBe("Downloaded, not loaded: not used in this language");
  });
});
