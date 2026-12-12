/**
 * What the desktop's "Start my Session" request does when the window moves
 * (w3-setup D). It is answered on the first Today it reaches, whatever the run
 * is doing: a Session still running when setup was run again from Settings
 * must not keep the request waiting, to start a new Session on its own when
 * the player later exits onto Today (final panel, 2026-12-12). It starts the
 * Session only on an idle run with a plan; otherwise the player is on Today.
 */
export function startAfterWizard(
  pending: boolean,
  view: string,
  phase: string,
  planSteps: number,
): { clear: boolean; start: boolean } {
  if (!pending || view !== "today") return { clear: false, start: false };
  return { clear: true, start: phase === "idle" && planSteps > 0 };
}
