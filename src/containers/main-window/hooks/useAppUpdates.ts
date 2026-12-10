import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { storeLoad, storeSave } from "../../../ipc";
import { checkForUpdate } from "../../../ipc.desktop";
import { IS_MOBILE } from "../../../platform";
import { BETA_UPDATES_KEY, BETA_UPDATES_DEFAULT, betaUpdatesFrom } from "../../../settings/updateChannel";
import {
  WHATS_NEW_NOTES_KEY,
  type PendingNotes,
} from "../../onboarding/whats-new/whatsNew";

/**
 * Stash the release body for the version we are about to install, so O8's
 * what's-new modal can show it after the relaunch. The updater endpoint only
 * ever describes a version *newer* than the running one, so this is the last
 * moment the notes are reachable. Failure is silent — a missing body only
 * costs the modal its bullet list, and never an update.
 */
function cacheReleaseNotes(version: string, notes: string | undefined) {
  if (!version || !notes?.trim()) return;
  const pending: PendingNotes = { version, notes };
  storeSave(WHATS_NEW_NOTES_KEY, pending).catch(() => {});
}

/**
 * Owns the auto-update lifecycle:
 *
 *   - `autoCheckUpdates`   — user preference, persisted under the same key
 *                            (the actual save happens inside Settings →
 *                            General; this hook only hydrates it on mount).
 *   - `appVersion`         — the live version pulled from Tauri at startup.
 *                            Stays "0.0.0" until the async call resolves.
 *   - `latestVersion`      — the remote-side version when an update is
 *                            available; empty string otherwise.
 *   - `updateStatus`       — the current banner state used by the
 *                            `UpdateBanner` component.
 *   - `doUpdateCheck()`    — manual "Check now" callback that the Settings
 *                            section binds to its button.
 *   - `betaUpdates`        — "Get beta updates" (card #156): which feed the
 *                            check and the install read. Absent from the
 *                            store, it follows the build (on for a test
 *                            build). `betaUpdatesKnown` is false until the
 *                            store has been read, so nothing checks a feed
 *                            the player turned off.
 *   - `setBetaUpdates(on)` — saves the choice and, on a desktop, checks the
 *                            chosen feed again at once.
 *
 * On mount: load the persisted `autoCheckUpdates` flag, fetch the app
 * version, and (if the flag is on, or unset → default true) hit the update
 * endpoint and flip `updateStatus` to "available" when there's something to
 * download.
 */

export type UpdateStatus =
  | "idle"
  | "checking"
  | "available"
  | "up-to-date"
  | "downloading"
  // An install that did not happen. Without this the banner went back to
  // "available" on any failure, which looks exactly like the click doing
  // nothing at all — and left the user guessing at the cause. (It was a VPN.)
  | "failed"
  // A manual check that did not get an answer (offline, the feed down). It
  // used to read "Up to date" (owner, 2026-12-10). Not "failed", which is the
  // install and drives the banner. The launch check never sets it.
  | "check-failed";

export interface AppUpdates {
  autoCheckUpdates: boolean;
  setAutoCheckUpdates: Dispatch<SetStateAction<boolean>>;
  appVersion: string;
  setAppVersion: Dispatch<SetStateAction<string>>;
  latestVersion: string;
  setLatestVersion: Dispatch<SetStateAction<string>>;
  updateStatus: UpdateStatus;
  setUpdateStatus: Dispatch<SetStateAction<UpdateStatus>>;
  /** Why the last manual check failed ("check-failed"); null otherwise. */
  updateCheckError: string | null;
  doUpdateCheck: () => Promise<void>;
  betaUpdates: boolean;
  betaUpdatesKnown: boolean;
  setBetaUpdates: (on: boolean) => void;
}

export function useAppUpdates(): AppUpdates {
  const [autoCheckUpdates, setAutoCheckUpdates] = useState(true);
  const [appVersion, setAppVersion] = useState("0.0.0");
  const [latestVersion, setLatestVersion] = useState("");
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus>("idle");
  const [updateCheckError, setUpdateCheckError] = useState<string | null>(null);
  const [betaUpdates, setBetaUpdatesState] = useState<boolean>(BETA_UPDATES_DEFAULT);
  const [betaUpdatesKnown, setBetaUpdatesKnown] = useState(false);
  // The channel the newest check was asked of: an answer from the other one,
  // arriving after the switch moved, is dropped.
  const channelRef = useRef<boolean>(BETA_UPDATES_DEFAULT);
  // A choice made while the store was still being read wins over what it held.
  const userSetRef = useRef(false);

  const checkChannel = useCallback(
    async (beta: boolean, ver: string, manual: boolean) => {
      // Stores update apps. Nothing on a phone asks this, and the guard is
      // what keeps the desktop updater's commands out of the mobile bundle.
      if (IS_MOBILE) return;
      if (manual) {
        setUpdateCheckError(null);
        setUpdateStatus("checking");
      }
      try {
        const result = await checkForUpdate(ver, beta);
        if (channelRef.current !== beta) return;
        if (result.hasUpdate) {
          cacheReleaseNotes(result.latestVersion, result.notes);
          setLatestVersion(result.latestVersion);
          setUpdateStatus("available");
        } else if (manual) {
          setUpdateStatus("up-to-date");
        }
      } catch (e) {
        // Said only when asked: the launch check stays silent.
        if (manual && channelRef.current === beta) {
          setUpdateCheckError(e instanceof Error ? e.message : String(e));
          setUpdateStatus("check-failed");
        }
      }
    },
    [],
  );

  // Resolves once the stored channel is read: a manual check before that
  // would ask the build's default feed, which the player may have turned off.
  const readRef = useRef<{ done: Promise<void>; resolve: () => void } | null>(null);
  if (readRef.current === null) {
    let resolve: () => void = () => {};
    const done = new Promise<void>((r) => (resolve = r));
    readRef.current = { done, resolve };
  }

  const doUpdateCheck = useCallback(async () => {
    if (IS_MOBILE) return;
    setUpdateStatus("checking");
    await readRef.current!.done;
    const ver = appVersion === "0.0.0" ? await getVersion() : appVersion;
    await checkChannel(channelRef.current, ver, true);
  }, [appVersion, checkChannel]);

  const setBetaUpdates = useCallback(
    (on: boolean) => {
      userSetRef.current = true;
      channelRef.current = on;
      setBetaUpdatesState(on);
      setBetaUpdatesKnown(true);
      storeSave(BETA_UPDATES_KEY, on).catch(() => {});
      if (IS_MOBILE) return;
      // What the other feed offered is not on offer any more: ask this one.
      setLatestVersion("");
      setUpdateStatus("idle");
      void (async () => {
        const ver = appVersion === "0.0.0" ? await getVersion() : appVersion;
        await checkChannel(on, ver, true);
      })();
    },
    [appVersion, checkChannel],
  );

  // Mount: hydrate prefs, fetch version, optionally auto-check.
  useEffect(() => {
    (async () => {
      const [acu, beta] = await Promise.all([
        storeLoad<boolean>("autoCheckUpdates").catch(() => undefined),
        storeLoad<unknown>(BETA_UPDATES_KEY).catch(() => undefined),
      ]);
      if (acu !== undefined) setAutoCheckUpdates(acu);
      if (!userSetRef.current) {
        channelRef.current = betaUpdatesFrom(beta);
        setBetaUpdatesState(channelRef.current);
        setBetaUpdatesKnown(true);
      }
      const channel = channelRef.current;
      readRef.current!.resolve();

      const ver = await getVersion();
      setAppVersion(ver);

      // The version itself is still wanted on a phone — What's New and the
      // About section read it. Only the check is cut.
      const shouldAutoCheck = !IS_MOBILE && (acu !== undefined ? acu : true);
      if (shouldAutoCheck) await checkChannel(channel, ver, false);
    })();
  }, [checkChannel]);

  return {
    autoCheckUpdates,
    setAutoCheckUpdates,
    appVersion,
    setAppVersion,
    latestVersion,
    setLatestVersion,
    updateStatus,
    setUpdateStatus,
    updateCheckError,
    doUpdateCheck,
    betaUpdates,
    betaUpdatesKnown,
    setBetaUpdates,
  };
}
