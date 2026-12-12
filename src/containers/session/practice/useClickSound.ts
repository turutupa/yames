/**
 * The click's sound, for the Session's Sound menu (w3-setup E2): the engine's
 * own `soundType`, read once and followed through `state-changed`, and set
 * through `set_sound_type` (the engine saves it). The same value Settings ›
 * Devices and the Metronome's chip show, so the three always agree, without
 * threading it through the Session's views.
 */
import { useCallback, useEffect, useState } from "react";
import { getState, onStateChange, setSoundType } from "../../../ipc";

export function useClickSound(active = true): [string | null, (id: string) => void] {
  const [sound, setSound] = useState<string | null>(null);
  // Only while `active` (the menu is open): nothing to keep current otherwise.
  useEffect(() => {
    if (!active) return;
    let live = true;
    let unlisten: (() => void) | undefined;
    getState()
      .then((s) => {
        if (live && s?.soundType) setSound(s.soundType);
      })
      .catch(() => {});
    onStateChange((s) => {
      if (live && s?.soundType) setSound(s.soundType);
    })
      .then((off) => {
        if (live) unlisten = off;
        else off();
      })
      .catch(() => {});
    return () => {
      live = false;
      unlisten?.();
    };
  }, [active]);
  const choose = useCallback((id: string) => {
    // Shown at once; the engine's `state-changed` confirms it.
    setSound(id);
    setSoundType(id).catch(() => {});
  }, []);
  return [sound, choose];
}
