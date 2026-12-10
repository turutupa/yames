/**
 * Card #161: a fresh install showed Mono for a moment, then Ember.
 *
 * Three pieces keep the first frame right:
 *   - Rust starts an empty settings store in Ember (`state.rs::restored_theme`), so the
 *     backend's own state is Ember before the page asks;
 *   - `useMetronome` paints no theme until the backend has answered (its placeholder
 *     state is Mono);
 *   - `App` waits for that paint (at most a second) before `app_ready` shows the window
 *     (`App.firstFrame.test.tsx`, `App.firstFrameLate.test.tsx`: own files, as the first
 *     paint is once per window).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { FIRST_RUN_THEME_ID, getThemeById } from "./themes";
import { useMetronome } from "./hooks/useMetronome";
import { DEFAULT_TEST_STATE, setInvokeResponse } from "./test/mocks";

const ROOT = resolve(__dirname, "..");
const bg = () => document.documentElement.style.getPropertyValue("--bg-primary");
const MONO_BG = getThemeById("mono").vars["--bg-primary"];
const EMBER_BG = getThemeById("ember").vars["--bg-primary"];

describe("the backend starts a fresh install in the first-run theme", () => {
  const state = readFileSync(resolve(ROOT, "src-tauri/src/state.rs"), "utf8");
  const lib = readFileSync(resolve(ROOT, "src-tauri/src/lib.rs"), "utf8");

  it("with the same id as the frontend", () => {
    expect(state).toContain(`pub const FIRST_RUN_THEME: &str = "${FIRST_RUN_THEME_ID}";`);
  });

  it("restores the theme through restored_theme, with emptiness read before any write", () => {
    const restore = lib.indexOf("let fresh_store = store.is_empty();");
    expect(restore).toBeGreaterThan(-1);
    const use = lib.indexOf("crate::state::restored_theme(fresh_store, stored_theme.as_deref())");
    expect(use).toBeGreaterThan(restore);
    const firstSet = lib.indexOf("store.set(", restore);
    expect(firstSet).toBeGreaterThan(use);
  });
});

describe("useMetronome", () => {
  it("paints no theme before the backend answers, then the backend's", async () => {
    document.documentElement.style.removeProperty("--bg-primary");
    let answer: (v: unknown) => void = () => {};
    setInvokeResponse("get_state", () => new Promise((r) => (answer = r)));
    renderHook(() => useMetronome());
    // The placeholder state is Mono: it must not reach the screen.
    await new Promise((r) => setTimeout(r, 20));
    expect(bg()).not.toBe(MONO_BG);
    answer({ ...DEFAULT_TEST_STATE, theme: "ember" });
    await waitFor(() => expect(bg()).toBe(EMBER_BG));
  });
});
