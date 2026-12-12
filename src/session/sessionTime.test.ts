/** The one hours rule of Progress (w3-sizes I.3 P2, tech round 2). */
import { describe, expect, it } from "vitest";
import i18n from "../i18n";
import { formatSessionTime, readsInHours, sessionTimeParts } from "./sessionTime";

const t = (lng: string) => i18n.getFixedT(lng);

describe("formatSessionTime", () => {
  it("reads minutes up to 119 and hours from 120", () => {
    expect(formatSessionTime(119 * 60, t("en"))).toBe("119 min");
    expect(formatSessionTime(120 * 60, t("en"))).toBe("2 h 0 min");
    expect(formatSessionTime(1240 * 60, t("en"))).toBe("20 h 40 min");
    expect(readsInHours(119 * 60)).toBe(false);
    expect(readsInHours(120 * 60)).toBe(true);
  });

  it("says <1 min for a few seconds and 0 min for none", () => {
    expect(formatSessionTime(20, t("en"))).toBe("<1 min");
    expect(formatSessionTime(0, t("en"))).toBe("0 min");
  });

  it("speaks the player's language", () => {
    expect(formatSessionTime(7 * 60, t("de"))).toBe("7 Min.");
    expect(formatSessionTime(150 * 60, t("de"))).toBe("2 Std. 30 Min.");
    expect(formatSessionTime(150 * 60, t("ja"))).toBe("2時間30分");
  });
});

describe("sessionTimeParts", () => {
  it("is the bare number under two hours", () => {
    expect(sessionTimeParts(86 * 60, t("en"))).toEqual([{ text: "86", unit: false }]);
    expect(sessionTimeParts(10, t("en"))).toEqual([{ text: "<1", unit: false }]);
  });

  it("splits hours into digits and smaller units, in any order the language uses", () => {
    expect(sessionTimeParts(1240 * 60, t("en"))).toEqual([
      { text: "20", unit: false },
      { text: "h", unit: true },
      { text: " ", unit: false },
      { text: "40", unit: false },
      { text: "min", unit: true },
    ]);
    expect(sessionTimeParts(1240 * 60, t("ja")).map((p) => p.text).join("")).toBe("20時間40分");
    expect(sessionTimeParts(1240 * 60, t("ja")).filter((p) => p.unit).map((p) => p.text)).toEqual(["時間", "分"]);
  });
});
