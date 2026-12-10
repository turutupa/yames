/**
 * The zoom's Take guard (`settings/uiZoom.ts`, TAKE_RUNNING) reads the take
 * screen's DOM: `.session-run` on the Session's page and `data-phase` (and,
 * for a pause, `data-paused`) on `.session-body`. Those live in this file's
 * JSX, owned by the Session's legs. If this fails, you renamed one of them:
 * change TAKE_RUNNING in uiZoom.ts to match, or zoom keys will re-lay the
 * window out under the player's hands mid-Take. scale.spec.ts checks the same
 * against a real running Take in the browser.
 */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { TAKE_RUNNING } from "../../settings/uiZoom";

const src = fs.readFileSync("src/containers/session/SessionView.tsx", "utf8");

describe("the take screen's names the zoom's Take guard reads", () => {
  it("the Session's page is .session-run", () => {
    expect(src).toMatch(/className="session-page session-run"/);
    expect(TAKE_RUNNING).toContain(".session-run");
  });

  it("the take screen's body is .session-body with the run's phase on it", () => {
    expect(src).toMatch(/className="session-body" data-testid="session-take" data-phase=\{run\.phase\}/);
    expect(TAKE_RUNNING).toContain('.session-body[data-phase="playing"]');
  });
});
