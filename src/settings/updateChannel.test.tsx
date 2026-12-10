/**
 * "Get beta updates" on a STABLE desktop build (card #156): off by default,
 * the check and the install read the feed the switch names, and the Rust
 * commands behind them exist. `updateChannel.beta.test.tsx` is the test build.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { load } from "@tauri-apps/plugin-store";
import { IS_BETA, IS_MOBILE } from "../platform";
import { BETA_UPDATES_DEFAULT, BETA_UPDATES_KEY, betaUpdatesFrom } from "./updateChannel";
import { useAppUpdates } from "../containers/main-window/hooks/useAppUpdates";
import { AboutSection } from "../containers/settings/AboutSection";
import { checkForUpdate, downloadAndInstallUpdate } from "../ipc";
import { mockInvoke, setInvokeResponse } from "../test/mocks";

afterEach(cleanup);

const ROOT = resolve(__dirname, "../..");
const checks = () =>
  mockInvoke.mock.calls.filter(([c]) => c === "update_check").map(([, a]) => (a as { beta: boolean }).beta);

async function storeWith(values: Record<string, unknown>) {
  const store = (await (load as unknown as (n: string, o: unknown) => Promise<{
    get: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
  }>)("settings.json", {}));
  const map = new Map(Object.entries(values));
  store.get.mockImplementation(async (k: string) => map.get(k));
  store.set.mockImplementation(async (k: string, v: unknown) => void map.set(k, v));
  return map;
}

describe("the default", () => {
  it("is off on a stable desktop build", () => {
    expect(IS_BETA).toBe(false);
    expect(IS_MOBILE).toBe(false);
    expect(BETA_UPDATES_DEFAULT).toBe(false);
    expect(betaUpdatesFrom(undefined)).toBe(false);
    expect(betaUpdatesFrom("yes")).toBe(false);
    expect(betaUpdatesFrom(true)).toBe(true);
  });
});

describe("the check and the install name the feed", () => {
  it("asks Rust for the chosen channel", async () => {
    setInvokeResponse("update_check", () => ({ version: "1.3.1-beta.25", notes: "n", beta: true }));
    const r = await checkForUpdate("1.3.1-beta.24", true);
    expect(r).toMatchObject({ hasUpdate: true, latestVersion: "1.3.1-beta.25", notes: "n" });
    setInvokeResponse("update_check", () => null);
    expect((await checkForUpdate("1.3.1-beta.24", false)).hasUpdate).toBe(false);
    expect(checks()).toEqual([true, false]);
    await downloadAndInstallUpdate(false);
    expect(mockInvoke).toHaveBeenCalledWith("update_install", { beta: false });
  });

  it("useAppUpdates checks the stable feed by default, and the beta feed once turned on", async () => {
    const saved = await storeWith({});
    const { result } = renderHook(() => useAppUpdates());
    await waitFor(() => expect(result.current.betaUpdatesKnown).toBe(true));
    await waitFor(() => expect(checks()).toEqual([false]));
    expect(result.current.betaUpdates).toBe(false);

    setInvokeResponse("update_check", () => ({ version: "1.3.1-beta.25", notes: null, beta: true }));
    act(() => result.current.setBetaUpdates(true));
    await waitFor(() => expect(result.current.updateStatus).toBe("available"));
    expect(checks()).toEqual([false, true]);
    expect(saved.get(BETA_UPDATES_KEY)).toBe(true);
    expect(result.current.latestVersion).toBe("1.3.1-beta.25");

    // Off again: the beta on offer is not any more.
    setInvokeResponse("update_check", () => null);
    act(() => result.current.setBetaUpdates(false));
    await waitFor(() => expect(result.current.updateStatus).toBe("up-to-date"));
    expect(result.current.latestVersion).toBe("");
    expect(checks()).toEqual([false, true, false]);
  });

  it("a choice made while the store is being read wins over what it held", async () => {
    const saved = await storeWith({ [BETA_UPDATES_KEY]: false });
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const store = (await (load as unknown as (n: string, o: unknown) => Promise<{ get: ReturnType<typeof vi.fn> }>)(
      "settings.json",
      {},
    ));
    const plain = store.get.getMockImplementation()!;
    store.get.mockImplementation(async (k: string) => {
      if (k === BETA_UPDATES_KEY) await gate;
      return plain(k);
    });
    const { result } = renderHook(() => useAppUpdates());
    act(() => result.current.setBetaUpdates(true));
    release();
    await waitFor(() => expect(checks().length).toBeGreaterThanOrEqual(2));
    expect(result.current.betaUpdates).toBe(true);
    expect(checks().every((b) => b === true)).toBe(true);
    expect(saved.get(BETA_UPDATES_KEY)).toBe(true);
  });

  it("a manual check waits for the stored channel", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    await storeWith({ [BETA_UPDATES_KEY]: true });
    const store = (await (load as unknown as (n: string, o: unknown) => Promise<{ get: ReturnType<typeof vi.fn> }>)(
      "settings.json",
      {},
    ));
    const plain = store.get.getMockImplementation()!;
    store.get.mockImplementation(async (k: string) => {
      if (k === BETA_UPDATES_KEY) await gate;
      return plain(k);
    });
    const { result } = renderHook(() => useAppUpdates());
    act(() => void result.current.doUpdateCheck());
    await new Promise((r) => setTimeout(r, 20));
    expect(checks()).toEqual([]); // not the build's default (stable) feed
    release();
    await waitFor(() => expect(checks().length).toBeGreaterThanOrEqual(2));
    expect(checks().every((b) => b === true)).toBe(true);
  });

  it("the phone bundle gate forbids the desktop updater's commands", () => {
    const gate = readFileSync(resolve(ROOT, "scripts/check-mobile-bundle.mjs"), "utf8");
    for (const s of ["update_check", "update_install"]) expect(gate).toContain(`['"${s}"'`);
  });

  it("is locked while an update downloads", () => {
    const flip = vi.fn();
    render(
      <AboutSection
        appVersion="1.3.0"
        updateStatus="downloading"
        latestVersion="1.3.1"
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        onBetaUpdates={flip}
      />,
    );
    fireEvent.click(screen.getByTestId("beta-updates-switch"));
    expect(flip).not.toHaveBeenCalled();
  });

  it("a stored choice wins over the build's default", async () => {
    await storeWith({ [BETA_UPDATES_KEY]: true });
    const { result } = renderHook(() => useAppUpdates());
    await waitFor(() => expect(checks()).toEqual([true]));
    expect(result.current.betaUpdates).toBe(true);
  });

  it("Rust registers the two commands (refusing on a phone) and keeps the found update", () => {
    const lib = readFileSync(resolve(ROOT, "src-tauri/src/lib.rs"), "utf8");
    const handler = lib.slice(lib.indexOf("generate_handler!["));
    expect(handler).toMatch(/\n\s*update_check,\n\s*update_install,/);
    expect(lib).toMatch(/\.manage\(update_channel::PendingUpdate::default\(\)\)/);
    const rs = readFileSync(resolve(ROOT, "src-tauri/src/update_channel.rs"), "utf8");
    expect(rs).toMatch(/#\[cfg\(mobile\)\]\s*#\[tauri::command\]\s*pub async fn update_check/);
  });
});

describe("About → Updates on a stable desktop build", () => {
  it("shows the switch, off, with the plain line, and flips it", () => {
    const flip = vi.fn();
    render(
      <AboutSection
        appVersion="1.3.0"
        updateStatus="idle"
        latestVersion=""
        onInstallUpdate={vi.fn()}
        onCheckUpdate={vi.fn()}
        onBetaUpdates={flip}
      />,
    );
    const sw = screen.getByTestId("beta-updates-switch");
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("Get beta updates")).toBeInTheDocument();
    expect(screen.getByTestId("about-beta-updates-note").textContent).toBe(
      "Beta builds are tested less. Turning this off keeps your current version until a newer stable release.",
    );
    fireEvent.click(sw);
    expect(flip).toHaveBeenCalledWith(true);
  });
});

/**
 * A check that gets no answer (offline, the feed down) says so when it was
 * asked for, and only then. It used to be swallowed into "nothing newer", so
 * an offline manual check read "Up to date" (owner, 2026-12-10).
 */
describe("a check that fails", () => {
  const offline = () => {
    throw new Error("error sending request: dns error");
  };

  it("rejects instead of answering 'nothing newer'", async () => {
    setInvokeResponse("update_check", offline);
    await expect(checkForUpdate("1.3.0", false)).rejects.toThrow(/dns error/);
  });

  it("the launch check stays silent", async () => {
    await storeWith({});
    setInvokeResponse("update_check", offline);
    const { result } = renderHook(() => useAppUpdates());
    await waitFor(() => expect(checks()).toEqual([false]));
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.updateStatus).toBe("idle");
    expect(result.current.updateCheckError).toBeNull();
  });

  it("a manual check ends 'check-failed', with the reason kept", async () => {
    await storeWith({});
    const { result } = renderHook(() => useAppUpdates());
    await waitFor(() => expect(checks()).toEqual([false]));
    setInvokeResponse("update_check", offline);
    await act(() => result.current.doUpdateCheck());
    expect(result.current.updateStatus).toBe("check-failed");
    expect(result.current.updateCheckError).toMatch(/dns error/);

    // Online again: the next check answers and the reason is gone.
    setInvokeResponse("update_check", () => null);
    await act(() => result.current.doUpdateCheck());
    expect(result.current.updateStatus).toBe("up-to-date");
    expect(result.current.updateCheckError).toBeNull();
  });

  it("turning beta updates on while offline ends 'check-failed'", async () => {
    await storeWith({});
    const { result } = renderHook(() => useAppUpdates());
    await waitFor(() => expect(checks()).toEqual([false]));
    setInvokeResponse("update_check", offline);
    act(() => result.current.setBetaUpdates(true));
    await waitFor(() => expect(result.current.updateStatus).toBe("check-failed"));
    expect(checks()).toEqual([false, true]);
  });
});
