import { expect, it } from "vitest";
import { MARK_GLYPH, type TimingMark } from "./review/marks";
import { paintNoteLights } from "./tabNoteLights";

it("measures a restored passage in one batch and keeps one mark on each lower staff", () => {
  const host = document.createElement("div");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  host.append(svg);
  const wanted = new Map<string, TimingMark>();
  const writesAtMeasurement: number[] = [];
  for (let beat = 0; beat < 20; beat++) {
    const name = `b${beat}`;
    wanted.set(name, "onTime");
    for (const y of [10, 40]) {
      const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
      group.setAttribute("class", name);
      svg.append(group);
      Object.defineProperty(group, "getBBox", {
        value: () => {
          writesAtMeasurement.push(host.querySelectorAll("[data-song-light], text").length);
          return { x: beat * 10, y, width: 8, height: 6 };
        },
      });
    }
  }
  paintNoteLights(host, new Map(), wanted);
  expect(writesAtMeasurement).toEqual(Array(40).fill(0));
  expect(host.querySelectorAll("[data-song-light]")).toHaveLength(40);
  expect(host.querySelectorAll("text")).toHaveLength(20);
  const lower = host.querySelectorAll(".b15")[1];
  expect(lower.firstElementChild?.getAttribute("x")).toBe("154");
  expect(lower.firstElementChild?.getAttribute("y")).toBe("57");
  expect(lower.textContent).toBe(MARK_GLYPH.onTime);

  const changed = new Map(wanted);
  changed.set("b15", "late");
  changed.delete("b9");
  paintNoteLights(host, wanted, changed);
  expect(writesAtMeasurement).toHaveLength(42);
  expect(lower.children).toHaveLength(1);
  expect(lower.firstElementChild?.getAttribute("y")).toBe("57");
  expect(lower.textContent).toBe(MARK_GLYPH.late);
  expect(host.querySelector(".b9[data-song-light], .b9 text")).toBeNull();
  paintNoteLights(host, changed, new Map());
  expect(host.querySelector("[data-song-light], text")).toBeNull();
});
