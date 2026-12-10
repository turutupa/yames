/** On a phone there is no zoom, so no zoom toast either. */
import "../test/mobileFlag";
import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import "../i18n";
import { setUiZoom } from "./uiZoom";
import { ZoomToast } from "./ZoomToast";

describe("the zoom toast on a phone", () => {
  it("never shows", () => {
    const { container } = render(<ZoomToast />);
    act(() => setUiZoom(0.8, "keys"));
    expect(container.innerHTML).toBe("");
  });
});
