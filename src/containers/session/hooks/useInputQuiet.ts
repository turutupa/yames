/**
 * Whether the Session bar's input chip says "No signal" (finding 18, the
 * end-to-end runs of 2026-11-22).
 *
 * The first fix (leg edges) waited 10 s of silence after the input last heard
 * anything. The run of 22:23 still showed "No signal" on the result of a Take
 * that heard 36 of 36 notes, and on the ready screen after Move on: the result
 * came about a minute after the Take's last note on a loaded machine, and a
 * player reading a result, or the next Exercise, is silent for longer than any
 * window. The owner's rule: the chip must not say there is no signal right
 * after a heard Take; an input that is open, healthy and simply quiet between
 * Takes is not "No signal".
 *
 * So the rule is no longer a window. "No signal" is for an input that has
 * heard nothing since it was turned on (or moved to another device) in this
 * Session; once it has heard the player (a level over the line, or a graded
 * Take that heard notes), it stays at the chip's neutral "Listening" until the
 * input is turned off or reopened. The front end has no "device gone" signal:
 * a device that disappears either stops the input (the chip then says the
 * input is off) or is reopened on another one, which starts over here.
 *
 * Display only: what counts as heard, the grading and the detection are not
 * touched. No timer and no state: the hook never renders by itself, so it
 * costs nothing during a Take or per beat.
 */
import { useRef } from "react";

/** The rule, without React: is the input quiet, as the chip should say it? */
export function inputQuiet(hasSignal: boolean, heardSinceOpen: boolean): boolean {
  return !hasSignal && !heardSinceOpen;
}

/**
 * @param hasSignal the level is over the line right now
 * @param heardTakes how many graded Takes this Session heard notes in
 * @param openKey what the input is open on (on/off and the device): a change
 *   starts "heard" over, since a reopened input has heard nothing yet
 */
export function useInputQuiet(hasSignal: boolean, heardTakes: number, openKey: string): boolean {
  const heard = useRef(false);
  const key = useRef(openKey);
  // Takes heard before the input was last reopened do not count for the new
  // input. From 0 at mount: the chip mounts with the Session's bar, so a Take
  // already heard in this Session counts.
  const takesAtOpen = useRef(0);
  if (key.current !== openKey) {
    key.current = openKey;
    heard.current = false;
    takesAtOpen.current = heardTakes;
  }
  if (heardTakes < takesAtOpen.current) takesAtOpen.current = heardTakes;
  if (hasSignal || heardTakes > takesAtOpen.current) heard.current = true;
  return inputQuiet(hasSignal, heard.current);
}
