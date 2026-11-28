import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import oldSettings from "../test/parity/fixtures/settings.v1.2.2.json";

const file = vi.hoisted(() => ({
  disk: new Map<string, unknown>(),
  reads: 0,
  readsFail: false,
  flush: async () => {},
  sets: [] as unknown[],
  // The 1-based `set` call that rejects (0: none), as when the IPC goes away.
  failSetOn: 0,
}));
const KEY = "coach.warmupNoteNames";

// A new native store instance opens with just the bytes the last explicit save wrote.
vi.mock("@tauri-apps/plugin-store", () => ({
  load: async () => {
    const cache = new Map(file.disk);
    return {
      get: async (key: string) => {
        file.reads += 1;
        if (file.readsFail) throw new Error("read failed");
        return cache.get(key);
      },
      set: async (key: string, value: unknown) => {
        if (file.sets.length + 1 === file.failSetOn) {
          file.sets.push(value);
          throw new Error("ipc gone");
        }
        file.sets.push(value);
        cache.set(key, value);
      },
      save: async () => {
        await file.flush();
        file.disk = new Map(cache);
      },
    };
  },
}));

async function reopen() {
  vi.resetModules();
  const api = await import("./warmupNoteNames");
  const hook = renderHook(api.useWarmupNoteNames);
  await waitFor(() => expect(hook.result.current.status).not.toBe("loading"));
  return { ...hook, save: api.saveWarmupNoteNames };
}

beforeEach(() => {
  file.disk.clear();
  file.reads = 0;
  file.sets.length = 0;
  file.readsFail = false;
  file.failSetOn = 0;
  file.flush = async () => {};
});

describe("remembered warm-up note names", () => {
  it("reads an old profile without writing and can forget a confirmed choice across app restarts", async () => {
    let screen = await reopen();
    expect(screen.result.current).toEqual({ preference: null, status: "ready", saving: false });
    expect(file.sets).toEqual([]);
    await act(async () => { await screen.save("fixed-do"); });
    expect([...file.disk]).toEqual([[KEY, "fixed-do"]]);
    screen.unmount();

    screen = await reopen();
    expect(screen.result.current.preference).toBe("fixed-do");
    await act(async () => { await screen.save(null); });
    screen.unmount();

    screen = await reopen();
    expect(screen.result.current.preference).toBeNull();
    expect(file.sets).toEqual(["fixed-do", null]);
  });

  it("a settings file from before the preference (v1.2.2) reads as letter names, and save and Forget touch only this key", async () => {
    const before = Object.entries(oldSettings as Record<string, unknown>);
    expect(before.length).toBeGreaterThan(5);
    expect(before.some(([key]) => key === KEY)).toBe(false);
    for (const [key, value] of before) file.disk.set(key, value);
    let screen = await reopen();
    expect(screen.result.current).toEqual({ preference: null, status: "ready", saving: false });
    expect(file.sets).toEqual([]);
    await act(async () => { await screen.save("fixed-do"); });
    screen.unmount();

    screen = await reopen();
    expect(screen.result.current.preference).toBe("fixed-do");
    await act(async () => { await screen.save(null); });
    screen.unmount();

    screen = await reopen();
    expect(screen.result.current.preference).toBeNull();
    // Everything the old file held is still there, untouched; Forget leaves the key empty.
    expect([...file.disk].filter(([key]) => key !== KEY)).toEqual(before);
    expect(file.disk.get(KEY)).toBeNull();
  });

  it("publishes confirmed values only after the flush and applies concurrent presses in order", async () => {
    let release!: () => void;
    const waiting = new Promise<void>((done) => { release = done; });
    file.flush = vi.fn().mockReturnValueOnce(waiting).mockResolvedValue(undefined);
    const screen = await reopen();
    let writing!: Promise<void>;
    let forgetting!: Promise<void>;
    act(() => {
      writing = screen.save("fixed-do");
      forgetting = screen.save(null);
    });
    await waitFor(() => expect(file.flush).toHaveBeenCalledTimes(1));
    expect(file.sets).toEqual(["fixed-do"]);
    expect(screen.result.current).toEqual({ preference: null, status: "ready", saving: true });
    await act(async () => {
      release();
      await Promise.all([writing, forgetting]);
    });
    expect(file.sets).toEqual(["fixed-do", null]);
    expect(file.disk.get(KEY)).toBeNull();
    expect(screen.result.current.saving).toBe(false);
  });

  it("keeps the last confirmed style after a failed flush and allows a fresh save", async () => {
    file.disk.set(KEY, "fixed-do");
    file.flush = vi.fn().mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined);
    const screen = await reopen();
    await act(async () => { await expect(screen.save(null)).rejects.toThrow("disk full"); });
    expect(screen.result.current).toEqual({ preference: "fixed-do", status: "ready", saving: false });
    expect(file.sets).toEqual([null, "fixed-do"]);
    await act(async () => { await screen.save(null); });
    expect(file.disk.get(KEY)).toBeNull();
  });

  it("marks the style unavailable when the rollback after a failed flush also fails, and refuses later edits", async () => {
    file.disk.set(KEY, "fixed-do");
    file.flush = vi.fn().mockRejectedValueOnce(new Error("disk full")).mockResolvedValue(undefined);
    file.failSetOn = 2; // the rollback write
    const screen = await reopen();
    await act(async () => { await expect(screen.save(null)).rejects.toThrow("disk full"); });
    expect(file.sets).toEqual([null, "fixed-do"]);
    expect(screen.result.current).toEqual({ preference: "fixed-do", status: "unavailable", saving: false });
    // The in-memory value is unconfirmed now, so nothing more is written until a restart.
    await act(async () => { await expect(screen.save(null)).rejects.toThrow(); });
    expect(file.sets).toEqual([null, "fixed-do"]);
    expect(file.disk.get(KEY)).toBe("fixed-do");
  });

  it.each(["read", "mount"])("recovers from a failed first read on a later %s in the same process", async (retry) => {
    file.disk.set(KEY, "fixed-do");
    file.readsFail = true;
    const screen = await reopen();
    expect(screen.result.current.status).toBe("unavailable");
    expect(file.reads).toBe(1);

    file.readsFail = false;
    const api = await import("./warmupNoteNames");
    if (retry === "read") {
      await act(async () => { await expect(api.readWarmupNoteNames()).resolves.toBe("fixed-do"); });
    } else {
      const other = renderHook(api.useWarmupNoteNames);
      await waitFor(() => expect(other.result.current.status).toBe("ready"));
      other.unmount();
    }
    expect(screen.result.current).toEqual({ preference: "fixed-do", status: "ready", saving: false });
    expect(file.reads).toBe(2);
    expect(file.sets).toEqual([]);
  });

  it("protects an unknown stored value across later reads, mounts, and edits", async () => {
    file.disk.set(KEY, "future-style");
    const screen = await reopen();
    expect(screen.result.current.status).toBe("unavailable");
    const api = await import("./warmupNoteNames");
    await expect(api.readWarmupNoteNames()).rejects.toThrow();
    const other = renderHook(api.useWarmupNoteNames);
    expect(other.result.current.status).toBe("unavailable");
    await act(async () => { await expect(screen.save("fixed-do")).rejects.toThrow(); });
    expect(file.reads).toBe(1);
    expect(file.sets).toEqual([]);
    expect(file.disk.get(KEY)).toBe("future-style");
  });

  it("refuses an edit when storage still cannot be read", async () => {
    file.disk.set(KEY, "fixed-do");
    file.readsFail = true;
    const screen = await reopen();
    await act(async () => { await expect(screen.save(null)).rejects.toThrow(); });
    expect(screen.result.current.status).toBe("unavailable");
    expect(file.sets).toEqual([]);
    expect(file.disk.get(KEY)).toBe("fixed-do");
  });
});
