import { describe, expect, it } from "vitest";
import { inputChipName } from "./inputChipName";
import type { AudioInputDevice } from "../../types";

const dev = (name: string, isDefault = false): AudioInputDevice =>
  ({ name, isDefault, isInterface: false }) as AudioInputDevice;

// w3-polish2 item 2: outside a Session the chip names the input that will be heard.
describe("inputChipName", () => {
  it("names the saved device when it is plugged in", () => {
    expect(inputChipName([dev("Built-in", true), dev("Scarlett 2i2")], "Scarlett 2i2")).toBe("Scarlett 2i2");
  });

  it("falls back to the system default when the saved one is not listed, or none is saved", () => {
    expect(inputChipName([dev("Built-in", true)], "Scarlett 2i2")).toBe("Built-in");
    expect(inputChipName([dev("USB mic"), dev("Built-in", true)], undefined)).toBe("Built-in");
  });

  it("is null when nothing is listed, so the chip says Set up input", () => {
    expect(inputChipName([], "Scarlett 2i2")).toBeNull();
    expect(inputChipName([dev("USB mic")], null)).toBeNull();
  });
});
