import { useCallback, useEffect, useRef, useState } from "react";
import { LISTEN_IDLE_MS } from "../main-window/hooks/useToolListen";

/**
 * Listen on Songs (finding 21): the tools' switch, on the Songs transport.
 *
 * A song pass is heard and judged by the Songs review itself
 * (`useSongAttempt`: "How that went"), which needs nothing but the input. So
 * on Songs the switch is the input and nothing else: no tools' coach session
 * is started, nothing speaks during a pass, and no Tool run is written for a
 * song (its passes are kept by the review, as before).
 *
 * | Event | What happens |
 * |---|---|
 * | Listen turned on (the player's press) | the input on |
 * | Play, Stop, Play… | the review judges each pass, as it always did |
 * | Listen off; leaving Songs (a Path Session too); ten idle minutes | the input off, if this switch turned it on |
 * | Settings over Songs | nothing ends |
 * | The input will not start | the switch stays on and says "Input off", as the tools' does |
 * | Play with Listen off | the song and nothing else |
 *
 * The coach never turns the input on by itself: the only call to turn it on
 * here is the player's press. The switch shows the input as it is: on while
 * the input listens for anyone, and a press on it then turns it off.
 */

/** The screens Songs' Listen survives: Settings opened over Songs. */
const STAYS: ReadonlySet<string> = new Set(["songs", "settings"]);

export type SongsListenInput = {
  view: string;
  isPlaying: boolean;
  /** The input is on (`useEvaluation`'s `enabled`). */
  listening: boolean;
  /** `useEvaluation.setListening`: serialised, the last call made wins. */
  setListening: (on: boolean) => Promise<unknown>;
};

export function useSongsListen({ view, isPlaying, listening, setListening }: SongsListenInput): {
  on: boolean;
  toggle: () => void;
} {
  /** This switch turned the input on, and has not turned it off since. */
  const [mine, setMine] = useState(false);
  const mineRef = useRef(false);
  const latest = useRef({ listening, setListening });
  latest.current = { listening, setListening };

  const claim = useCallback((on: boolean) => {
    mineRef.current = on;
    setMine(on);
  }, []);

  /** Off, and the input with it: only an input this switch turned on. */
  const end = useCallback(() => {
    if (!mineRef.current) return;
    claim(false);
    void latest.current.setListening(false).catch(() => {});
  }, [claim]);

  const toggle = useCallback(() => {
    if (mineRef.current) {
      end();
      return;
    }
    if (latest.current.listening) {
      // On, but not by this switch: the player's press on a switch that reads
      // on turns the input off.
      void latest.current.setListening(false).catch(() => {});
      return;
    }
    claim(true);
    void latest.current.setListening(true).catch(() => {});
  }, [claim, end]);

  // The input went off some other way (Settings, a device lost): the switch
  // follows it off. Only after it was seen on, so a start still opening the
  // device does not turn the switch back off.
  const wasListening = useRef(listening);
  useEffect(() => {
    if (wasListening.current && !listening && mineRef.current) claim(false);
    wasListening.current = listening;
  }, [listening, claim]);

  // Leaving Songs ends it, for a Path Session too: the Session asks for the
  // input under its own grading rule (graded: its coach session and its ready
  // screen turn it on, queued behind this stop in `useEvaluation`'s serial
  // turn; ungraded or not decided: it stays off), so a microphone this switch
  // opened is never carried into a Session that was not graded.
  useEffect(() => {
    if (STAYS.has(view)) return;
    end();
  }, [view, end]);

  // Ten idle minutes end it, as the tools' Listen.
  useEffect(() => {
    if (!mine || isPlaying || !STAYS.has(view)) return;
    const timer = window.setTimeout(end, LISTEN_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [mine, isPlaying, view, end]);

  return { on: mine || (STAYS.has(view) && listening), toggle };
}
