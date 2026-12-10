import { useEffect, useState, useCallback } from "react";
import type { AppState, BeatEvent } from "../types";
import { getState, onBeat, onStateChange } from "../ipc";
import { getThemeById, applyTheme } from "../themes";

const DEFAULT_STATE: AppState = {
  bpm: 120,
  isPlaying: false,
  subdivision: 1,
  mode: "comfortable",
  corner: "top-right",
  alwaysOnTop: true,
  widgetAlwaysOnTop: true,
  accentColor: "#e94560",
  theme: "mono",
  volume: 0.8,
  soundType: "click",
  timeSignature: 4,
  beatGroups: [4],
  freeMode: false,
  accentMode: "groups" as const,
  countIn: { beats: 0, done: 0 },
  speedRamp: {
    startBpm: 80,
    targetBpm: 140,
    increment: 5,
    decrement: 3,
    barsPerStep: 4,
    beatsPerBar: 4,
    subdivision: 1,
    mode: "linear",
    cyclic: false,
    aggressiveness: "moderate",
    active: false,
    currentStep: 0,
    currentBpm: 80,
    direction: "up",
    barsInStep: 0,
    completed: false,
    warmupBeats: 4,
    warmupCount: 0,
  },
  instrument: "other",
};

export function useMetronome() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  // DEFAULT_STATE's theme is a placeholder, not the player's: painting it before
  // the backend answers showed a fresh install Mono, then Ember (card #161).
  const [fromBackend, setFromBackend] = useState(false);
  const [currentBeat, setCurrentBeat] = useState<BeatEvent | null>(null);

  useEffect(() => {
    const take = (s: AppState) => {
      setState(s);
      setFromBackend(true);
    };
    getState()
      .then(take)
      .catch(() => setFromBackend(true));

    const unlistenState = onStateChange(take);
    const unlistenBeat = onBeat((b) => setCurrentBeat(b));

    return () => {
      unlistenState.then((fn) => fn());
      unlistenBeat.then((fn) => fn());
    };
  }, []);

  // Apply theme whenever it changes
  useEffect(() => {
    if (!fromBackend) return;
    applyTheme(getThemeById(state.theme));
  }, [state.theme, fromBackend]);

  const resetBeat = useCallback(() => {
    setCurrentBeat(null);
  }, []);

  return { state, currentBeat, resetBeat };
}
