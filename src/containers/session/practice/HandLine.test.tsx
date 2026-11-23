import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import "../../../i18n";
import { HandLine, handOf } from "./HandLine";
import rhythm from "../../../paths/packs/rhythm-foundations.json";
import shred from "../../../paths/packs/shred.json";
import type { Exercise, PathDoc } from "../../../paths/format";

afterEach(cleanup);

function exercise(doc: unknown, id: string): Exercise {
  for (const step of (doc as PathDoc).steps) for (const e of step.exercises) if (e.id === id) return e;
  throw new Error(`no ${id}`);
}

describe("an Exercise on open strings only (finding 18)", () => {
  it("One note a click says nothing about the hand: it frets nothing", () => {
    const e = exercise(rhythm, "on-the-beat.open-quarters");
    expect(e.position?.fret).toBe(1);
    expect(handOf(e)).toBeUndefined();
    render(<HandLine position={handOf(e)} />);
    expect(screen.queryByTestId("practice-hand")).toBeNull();
  });

  it("nor does an open-string Exercise whose pack says fret 0", () => {
    expect(handOf(exercise(shred, "one-string.open-a"))).toBeUndefined();
  });

  it("an Exercise with one fretted note keeps its line", () => {
    const e = exercise(rhythm, "on-the-beat.open-quarters");
    const fretted = { ...e, notes: [...e.notes.slice(1), { ...e.notes[0], fret: 2 }] };
    expect(handOf(fretted)).toBe(e.position);
  });
});

describe("the Hand line", () => {
  it("names a chord shape instead of one finger per fret (fingering audit 2)", () => {
    render(<HandLine position={{ fret: 1, shifts: "none", chord: "E" }} />);
    expect(screen.getByTestId("practice-hand").textContent).toBe("Hand: open E chord shape.");
    cleanup();
    render(<HandLine position={{ fret: 1, shifts: "allowed", chord: "E" }} />);
    expect(screen.getByTestId("practice-hand").textContent).toMatch(/open E chord shape; it moves/);
  });

  it("is one finger per fret from the index otherwise", () => {
    render(<HandLine position={{ fret: 5, shifts: "none" }} />);
    expect(screen.getByTestId("practice-hand").textContent).toBe("Hand: index finger at fret 5, one finger per fret.");
  });
});
