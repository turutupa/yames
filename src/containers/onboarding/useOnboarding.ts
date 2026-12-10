/**
 * Wizard lifecycle: first-run detection, persistence, and the "Finish setup"
 * chip. All state lives in the pure machine; this hook only decides when to
 * open it and what to write to the store.
 *
 * Store keys (onboarding README):
 *   onboarding.version      number   schema version completed or skipped
 *   onboarding.completedAt  ISO      when W7 was reached
 *   onboarding.skipped      string[] step ids skipped
 *   onboarding.chipDismissed number  times the chip was dismissed (hide at 2)
 *
 * First-run detection, the three cases:
 *   1. no version AND no prior-use signal → full wizard from W0
 *   2. no version BUT some prior-use signal → existing user: no wizard,
 *      version stamped (and completedAt, so the chip never appears for them);
 *      the tour offer is left to O6 via `migratedExistingUser`
 *   3. version set → normal launch
 *
 * "Prior-use signal" is deliberately wider than `instrument` alone (O1b). The
 * Rust side writes the whole `AppState` into `settings.json` on any settings
 * command, so `instrument` could be created behind the frontend's back holding
 * nothing but `Instrument::default()` — `"other"`, which means "no choice made"
 * (see `src-tauri/src/instrument.rs`). A store key that only says "the backend
 * booted once" must never read as "this user has been here before", so the
 * signals are: a *chosen* instrument (set and not `"other"`), any saved
 * session, or any saved preset. Rust also stops writing the default instrument
 * into a store that has no instrument yet (`commands.rs::persist_state` /
 * `should_persist_instrument`), but the detection here is correct on its own
 * even against an older store poisoned by the old behaviour.
 *
 * The first-load theme (fw-wizard, 2026-11-28): case 1, and only case 1, puts
 * a fresh install in `FIRST_RUN_THEME_ID` (Ember) instead of the backend's
 * Mono, before the wizard opens, so the first screen a player sees is in the
 * app's own colours. See `firstRunTheme` for exactly when.
 */
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { getState, listPresets, setTheme, storeLoad, storeSave } from "../../ipc";
import { FIRST_RUN_THEME_ID, applyTheme, getThemeById } from "../../themes";
import { getSessionHistory } from "../../ipc.desktop";
import { IS_MOBILE } from "../../platform";
import {
  INITIAL_ONBOARDING_STATE,
  isWizardOpen,
  onboardingReducer,
  type OnboardingEvent,
  type OnboardingState,
  type StepGate,
  type StepId,
} from "./onboardingMachine";
import { ONBOARDING_STEPS, stepGates } from "./steps";
import type { WizardStepDef } from "./steps/types";

/** Wizard schema version this build writes (ONBOARDING_PLAN: 1). */
export const ONBOARDING_VERSION = 1;
/** The chip stops offering itself after this many dismissals. */
export const CHIP_DISMISS_LIMIT = 2;

/**
 * Backend default for `instrument` — `Instrument::default()` in
 * `src-tauri/src/instrument.rs`. It is the explicit "no specific calibration"
 * value, never a user's choice, so it is not a prior-use signal.
 */
const UNCHOSEN_INSTRUMENT = "other";

/**
 * Has this user used Yames before? Pure so the rule is testable and so the
 * three cases above read as one expression.
 *
 * @param instrument  `instrument` from the store (`undefined` when absent)
 * @param sessionCount saved practice sessions
 * @param presetCount  saved presets
 */
export function hasPriorUse(
  instrument: string | undefined,
  sessionCount: number,
  presetCount: number,
): boolean {
  const chosenInstrument = !!instrument && instrument !== UNCHOSEN_INSTRUMENT;
  return chosenInstrument || sessionCount > 0 || presetCount > 0;
}

/**
 * Set by Rust when startup found `settings.json` empty and started it in
 * Ember (src-tauri/src/state.rs `FRESH_STORE_KEY`, card #161).
 */
export const FRESH_STORE_KEY = "onboarding.freshStore";

/** Set once the first-load theme has been applied, so it is applied once. */
export const FIRST_RUN_THEME_KEY = "onboarding.firstRunTheme";

/**
 * The theme to put a true first run (case 1) in, or null to leave it alone.
 *
 * - Only on case 1. A player who has run Yames before (case 2 or 3) keeps
 *   their theme, including Mono by default with no `theme` key at all: what
 *   an absent key means for them does not change.
 * - Only over the backend's default: no `theme` stored yet, or Mono (a
 *   settings command can write the whole state, Mono included, before the
 *   wizard opens). A first run already on another theme keeps it.
 * - Only once: a player who quits mid-wizard meets case 1 again on the next
 *   launch, and a Mono they picked on the first one stays Mono.
 *
 * Pure so the rule is testable as one expression.
 */
export function firstRunTheme(
  trueFirstRun: boolean,
  storedTheme: string | undefined,
  alreadyApplied: boolean,
): string | null {
  if (!trueFirstRun || alreadyApplied) return null;
  if (storedTheme !== undefined && storedTheme !== "mono") return null;
  return FIRST_RUN_THEME_ID;
}

export type UseOnboardingResult = {
  state: OnboardingState;
  dispatch: (event: OnboardingEvent) => void;
  /** Open at W0 (Settings → "Run setup again"). */
  open: () => void;
  /** Open directly at a step (the chip opens at W1). */
  openAt: (stepId: StepId) => void;
  /** Close without completing. */
  close: () => void;
  /** True while the overlay should be on screen. */
  isOpen: boolean;
  chipVisible: boolean;
  dismissChip: () => void;
  /** Case 2 above — O6 hangs the one-time tour offer off this. */
  migratedExistingUser: boolean;
  /**
   * Case 1 above — a genuine first launch. O8's what's-new modal reads it to
   * stay quiet for a user who has never run any version of Yames: a changelog
   * for a release they are meeting for the first time is noise.
   */
  firstRun: boolean;
  /** Store has been read; nothing should render wizard-dependent UI before. */
  hydrated: boolean;
};

export function useOnboarding(
  steps: WizardStepDef[] = ONBOARDING_STEPS,
): UseOnboardingResult {
  // The gate list changes only if the registry does; keep it stable so the
  // reducer identity stays stable across renders.
  const gatesRef = useRef<StepGate[]>(stepGates(steps));
  const [state, rawDispatch] = useReducer(
    (s: OnboardingState, e: OnboardingEvent) =>
      onboardingReducer(s, e, gatesRef.current),
    INITIAL_ONBOARDING_STATE,
  );
  const [hydrated, setHydrated] = useState(false);
  const [chipVisible, setChipVisible] = useState(false);
  const [migratedExistingUser, setMigratedExistingUser] = useState(false);
  const [firstRun, setFirstRun] = useState(false);
  const dismissCountRef = useRef(0);
  const persistedRef = useRef(false);

  const dispatch = useCallback((event: OnboardingEvent) => rawDispatch(event), []);

  // --- First-run detection -------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [version, instrument, completedAt, dismissed, sessions, presets, storedTheme, themeApplied, freshStore] =
        await Promise.all([
          storeLoad<number>("onboarding.version"),
          storeLoad<string>("instrument"),
          storeLoad<string>("onboarding.completedAt"),
          storeLoad<number>("onboarding.chipDismissed"),
          // A backend that can't answer is not evidence of prior use: fall
          // back to "no signal" so a broken probe can't silently retire the
          // wizard for a genuinely new user.
          // Saved sessions are the coach’s, and a phone has no coach — so
          // there a chosen instrument or a saved preset is the whole signal.
          IS_MOBILE ? [] : getSessionHistory().catch(() => []),
          listPresets().catch(() => []),
          storeLoad<string>("theme").catch(() => undefined),
          storeLoad<boolean>(FIRST_RUN_THEME_KEY).catch(() => undefined),
          storeLoad<boolean>(FRESH_STORE_KEY).catch(() => undefined),
        ]);
      if (cancelled) return;
      dismissCountRef.current = dismissed ?? 0;
      const priorUse = hasPriorUse(instrument, sessions.length, presets.length);

      if (version == null && !priorUse) {
        // Case 1 — true first run, in the app's own colours.
        const theme = firstRunTheme(true, storedTheme, !!themeApplied);
        if (theme) {
          // Paint it now: the backend's answer comes back as a state event a
          // round trip later, and the wizard opens on this tick.
          applyTheme(getThemeById(theme));
          const saved = await setTheme(theme).then(
            () => true,
            () => false,
          );
          if (saved) {
            await storeSave(FIRST_RUN_THEME_KEY, true).catch(() => {});
          } else {
            // The backend kept its theme: show that one again (it is Ember
            // already when Rust started an empty store), and try again next launch.
            const kept = await getState().then(
              (s) => s.theme,
              () => storedTheme ?? "mono",
            );
            applyTheme(getThemeById(kept));
          }
          if (cancelled) return;
        }
        setFirstRun(true);
        rawDispatch({ type: "START_SETUP" });
      } else if (version == null) {
        // Case 2 — existing user. Stamp the schema so they never see the
        // wizard, and stamp completedAt so the chip never offers itself.
        await storeSave("onboarding.version", ONBOARDING_VERSION);
        await storeSave("onboarding.completedAt", new Date().toISOString());
        // Rust starts an empty settings store in Ember and says so
        // (`FRESH_STORE_KEY`, state.rs `restored_theme`). An existing player
        // with an empty store (saved sessions live in SQLite) was on Mono:
        // put them back, whether or not a setting has been saved since.
        if (freshStore === true && !themeApplied) {
          await setTheme("mono").catch(() => {});
        }
        if (cancelled) return;
        setMigratedExistingUser(true);
      } else if (!completedAt && dismissCountRef.current < CHIP_DISMISS_LIMIT) {
        // Case 3 — normal launch, but setup was skipped at some point.
        setChipVisible(true);
      }
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // --- Persistence ---------------------------------------------------------
  useEffect(() => {
    if (state.status !== "done") {
      persistedRef.current = false;
      return;
    }
    if (persistedRef.current) return;
    persistedRef.current = true;
    const completed = state.context.visited.includes("ready");
    (async () => {
      await storeSave("onboarding.version", ONBOARDING_VERSION);
      await storeSave("onboarding.skipped", state.context.skipped);
      if (completed) {
        await storeSave("onboarding.completedAt", new Date().toISOString());
      }
    })();
    // The chip exists for exactly this case: setup was offered and skipped.
    setChipVisible(!completed && dismissCountRef.current < CHIP_DISMISS_LIMIT);
  }, [state.status, state.context]);

  const open = useCallback(() => {
    setChipVisible(false);
    rawDispatch({ type: "START_SETUP" });
    // A fresh run's context, marked as asked for: Esc can close it again.
    rawDispatch({ type: "SET_CONTEXT", patch: { rerun: true } });
  }, []);

  const openAt = useCallback((stepId: StepId) => {
    setChipVisible(false);
    rawDispatch({ type: "JUMP", stepId });
  }, []);

  const close = useCallback(() => rawDispatch({ type: "CLOSE" }), []);

  const dismissChip = useCallback(() => {
    dismissCountRef.current += 1;
    setChipVisible(false);
    storeSave("onboarding.chipDismissed", dismissCountRef.current).catch(() => {});
  }, []);

  const isOpen = isWizardOpen(state);

  return {
    state,
    dispatch,
    open,
    openAt,
    close,
    isOpen,
    chipVisible: chipVisible && !isOpen,
    dismissChip,
    migratedExistingUser,
    firstRun,
    hydrated,
  };
}
