/** Neck · Runway · Tab, and a Take that has no Runway (a theory Path's; w3-neck). */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../../i18n";
import { PracticeViewSwitch } from "./PracticeViewSwitch";

afterEach(cleanup);

describe("the view switch", () => {
  it("lights the chosen view and switches on a press", () => {
    const onChange = vi.fn();
    render(<PracticeViewSwitch view="runway" onChange={onChange} locked={false} />);
    expect(screen.getByTestId("practice-view-runway").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByTestId("practice-view-neck"));
    expect(onChange).toHaveBeenCalledWith("neck");
  });

  it("with no Runway, shows the Neck lit for a stored Runway, and the Runway greyed out with a word of why", () => {
    const onChange = vi.fn();
    render(<PracticeViewSwitch view="runway" onChange={onChange} locked={false} noRunway />);
    const runway = screen.getByTestId("practice-view-runway");
    expect(screen.getByTestId("practice-view-neck").getAttribute("aria-checked")).toBe("true");
    expect(runway.getAttribute("aria-checked")).toBe("false");
    expect(runway.getAttribute("aria-disabled")).toBe("true");
    expect(runway.getAttribute("title")).toBe("This Exercise has no Runway");
    fireEvent.click(runway);
    expect(onChange).not.toHaveBeenCalled();
    // The Tab is still there to choose.
    fireEvent.click(screen.getByTestId("practice-view-tab"));
    expect(onChange).toHaveBeenCalledWith("tab");
    // Struck through, and the reason said in words under the switch while it is live (w3-neck mocks, item 24).
    expect(runway.querySelector(".session-viewswitch-strike")).not.toBeNull();
    expect(screen.getByTestId("practice-view-why").textContent).toBe("This Exercise has no Runway");
  });

  it("with no Runway, pressing the lit Neck keeps the player's stored Runway (no change is sent)", () => {
    const onChange = vi.fn();
    render(<PracticeViewSwitch view="runway" onChange={onChange} locked={false} noRunway />);
    fireEvent.click(screen.getByTestId("practice-view-neck"));
    expect(onChange).not.toHaveBeenCalled();
    cleanup();
    // SessionView passes the view it shows; the lit segment is a no-op there too.
    render(<PracticeViewSwitch view="neck" onChange={onChange} locked={false} noRunway />);
    fireEvent.click(screen.getByTestId("practice-view-neck"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("while a Take runs, the reason is a tooltip only: nothing is added under the switch", () => {
    render(<PracticeViewSwitch view="neck" onChange={vi.fn()} locked noRunway />);
    expect(screen.queryByTestId("practice-view-why")).toBeNull();
    expect(screen.getByTestId("practice-view-runway").querySelector(".session-viewswitch-strike")).not.toBeNull();
  });
});
