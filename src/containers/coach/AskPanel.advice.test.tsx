/**
 * Ask's panel priming the authored advice's words (leg adv5, review adv2
 * finding 5): mounting the panel with the switch off loads nothing; with the
 * switch on it loads the words for the app's language, so the synchronous
 * answer chain finds them; a language not calibrated loads nothing. The app
 * primes the same way when it starts (`MainWindow`, finding 4); this is the
 * one effect both use.
 *
 * The loader's cache is per module, so the "off" case runs first in this file.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { AskPanel } from "./AskPanel";
import { __resetAskStoreForTests } from "./askStore";
import { __setAdviceOfferedForTests, adviceLoaded } from "../../coach/ask/advice/advice";
import i18n from "../../i18n";

const flush = async () => {
  for (let i = 0; i < 4; i++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  __resetAskStoreForTests();
});
afterEach(async () => {
  __setAdviceOfferedForTests(null);
  __resetAskStoreForTests();
  if (i18n.language !== "en") await i18n.changeLanguage("en");
});

describe("Ask's panel primes the advice's words", () => {
  it("off (the switch put back): mounting loads nothing", async () => {
    __setAdviceOfferedForTests(false);
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    await flush();
    expect(adviceLoaded("en")).toBeNull();
  });

  it("on, a language not calibrated: mounting loads nothing", async () => {
    __setAdviceOfferedForTests(true);
    await i18n.changeLanguage("de");
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    await flush();
    expect(adviceLoaded("de")).toBeNull();
    expect(adviceLoaded("en")).toBeNull();
  });

  it("on, as shipped: mounting loads the app language's words, ready before the first question", async () => {
    __setAdviceOfferedForTests(null);
    render(<AskPanel lookingAt={null} onClose={() => {}} />);
    await waitFor(() => expect(adviceLoaded("en")).not.toBeNull());
    expect(adviceLoaded("en")?.lng).toBe("en");
  });
});
