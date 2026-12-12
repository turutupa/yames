/**
 * w3-setup F2: Songs' empty screen asked for "Guitar Pro or MusicXML" and
 * said nothing about what those are. One quieter line under it now does,
 * above the button, and nothing else on the screen changes.
 */
import { describe, expect, it } from "vitest";
import { waitFor } from "@testing-library/react";
import i18n from "../../i18n";
import { openShell, settle } from "../../test/parity/shell";
import { TOOLS, openTool, expectOnTool } from "../../test/parity/tools";

const SONGS = TOOLS.find((tool) => tool.mode === "songs")!;

describe("Songs' empty screen", () => {
  it("says what the two files are, between what it takes and the button", async () => {
    await openShell();
    await openTool(SONGS);
    await expectOnTool(SONGS);
    // The first launch puts the starter shelf in the library a moment later;
    // the title then asks for a pick (the mock's desktop state). Waited for,
    // so the seeding does not outlive the test.
    await waitFor(() =>
      expect(document.querySelector(".songs-empty-title")?.textContent).toBe(i18n.t("songs.empty.titlePick")),
    );
    await settle();
    const empty = document.querySelector<HTMLElement>(".songs-empty")!;
    expect(empty).toBeTruthy();
    const what = empty.querySelector<HTMLElement>(".songs-empty-what")!;
    expect(what.textContent).toBe(i18n.t("songs.empty.what"));
    expect(what.textContent).toBe(
      "Both are tab files. Most tab sites and many lesson books offer them as a download.",
    );
    // Order: the body, this line, then Import.
    expect(what.previousElementSibling?.className).toBe("songs-empty-body");
    expect(what.nextElementSibling?.tagName).toBe("BUTTON");
  });
});
