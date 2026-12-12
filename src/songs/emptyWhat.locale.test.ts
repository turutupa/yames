/**
 * w3-setup F2: Songs' empty screen says what Guitar Pro and MusicXML files
 * are and where players get them, in one line, and that line names no tab
 * site in any language: "Find a tab for it" right under it names none, and a
 * line that did would recommend exactly what that link was built to avoid.
 */
import { describe, expect, it } from "vitest";
import { TAB_SITES } from "./tabSites";

const songs = import.meta.glob<{ songs: { empty: Record<string, string> } }>("../locales/*/songs.json", {
  eager: true,
  import: "default",
});
const LINES = Object.entries(songs).map(([path, file]) => [path.match(/locales\/([^/]+)\//)![1], file.songs.empty.what] as const);

/** Letters and digits only, lower case: "Ultimate Guitar", "ultimate-guitar" and "UltimateGuitar.com" all meet. */
const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The name of any tab site in this text, or null. */
function namesASite(text: string): string | null {
  const flat = squash(text);
  return TAB_SITES.find((site) => flat.includes(squash(site))) ?? null;
}

describe("the line on what the files are", () => {
  it("is in all fifteen languages", () => {
    expect(LINES).toHaveLength(15);
    const en = LINES.find(([l]) => l === "en")![1];
    expect(en).toBe("Both are tab files. Most tab sites and many lesson books offer them as a download.");
    for (const [lang, line] of LINES) {
      expect(line, lang).toBeTruthy();
      if (lang !== "en") expect(line, `${lang} is still English`).not.toBe(en);
    }
  });

  it.each(LINES)("names no tab site in %s", (_lang, line) => {
    expect(namesASite(line)).toBeNull();
  });

  it("would catch one, however it is written", () => {
    expect(namesASite("Ultimate Guitar, Songsterr and MuseScore offer them as a download.")).toBe("ultimate-guitar");
    expect(namesASite("Auf Songsterr gibt es sie.")).toBe("songsterr");
    expect(namesASite("MuseScore で")).toBe("musescore");
  });
});
