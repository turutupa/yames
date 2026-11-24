import { MARK_GLYPH, type TimingMark } from "./review/marks";

const GLYPH_CLASS = "songs-note-light-glyph";
const SVG_NS = "http://www.w3.org/2000/svg";

/** Keep the fret number clear by placing our mark just beneath it, in SVG units. */
const GLYPH_DROP = 11;

/** Apply changed marks across the score, including both staves in score-and-tab view. */
export function paintNoteLights(
  host: HTMLElement,
  previous: ReadonlyMap<string, TimingMark>,
  wanted: ReadonlyMap<string, TimingMark>,
): void {
  const changes = new Map<string, TimingMark | null>();
  for (const [name, mark] of wanted) {
    if (previous.get(name) !== mark) changes.set(name, mark);
  }
  for (const name of previous.keys()) {
    if (!wanted.has(name)) changes.set(name, null);
  }

  const beats = Array.from(changes, ([name, mark]) => ({
    mark,
    groups: Array.from(host.getElementsByClassName(name)) as SVGGraphicsElement[],
  }));
  // Our glyph is inside the measured group. Remove any old one before measuring,
  // or changing a mark would move its replacement lower on every update.
  for (const { groups } of beats) {
    for (const group of groups) {
      for (const glyph of [...group.getElementsByClassName(GLYPH_CLASS)]) glyph.remove();
    }
  }

  // A zoom restores hundreds of marks at once. Read every box before changing
  // the live SVG again, so the browser can service the reads with one layout.
  const placements = [];
  for (const { groups, mark } of beats) {
    if (mark === null) continue;
    let lowest: { group: SVGGraphicsElement; box: DOMRect; mark: TimingMark } | undefined;
    for (const group of groups) {
      if (typeof group.getBBox !== "function") continue;
      try {
        const box = group.getBBox();
        if (!lowest || box.y > lowest.box.y) lowest = { group, box, mark };
      } catch {
        // A group detached during alphaTab's redraw may have no box.
      }
    }
    if (lowest) placements.push(lowest);
  }

  for (const { groups, mark } of beats) {
    for (const group of groups) {
      if (mark === null) group.removeAttribute("data-song-light");
      else group.setAttribute("data-song-light", mark);
    }
  }
  for (const { group, box, mark } of placements) {
    const glyph = document.createElementNS(SVG_NS, "text");
    glyph.setAttribute("class", GLYPH_CLASS);
    glyph.setAttribute("x", String(box.x + box.width / 2));
    glyph.setAttribute("y", String(box.y + box.height + GLYPH_DROP));
    glyph.setAttribute("text-anchor", "middle");
    glyph.textContent = MARK_GLYPH[mark];
    group.appendChild(glyph);
  }
}
