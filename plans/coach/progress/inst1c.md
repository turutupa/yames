# Leg inst1c: the re-read of inst1b

Work list: `/tmp/coach-orch/inst1b-review.md` (MERGE AFTER FIXES). Branch `coach-inst1`, logs `/tmp/coach-inst1/`,
jobs `coach-inst1c-*`.

| Finding | Fix | Test (fails without the fix) |
|---|---|---|
| M-1 failed read + W1's Next | One guard in `applyInstrument` (MainWindow): an unpicked write (W1's untouched Next, the finish's fallback, "Just give me the click") is refused until the launch's read has finished; the finish's own `else if read` is folded into it. When the read failed, W1 stages no card and shows `instrumentPicker.unreadable` ("...could not be read this time, so setup leaves it as it is; pressing a guitar saves it."), which is what the reminder and suggestions rows do over an unreadable key: they say so, and a press saves a whole value. A press (W1's card, Settings → Devices, the question) is the player's choice and is saved; it clears the note. The question is not shown while the read failed (`instrumentRead` stays false). | `shell.parity` "a launch whose read failed: W1's Next and the finish leave a chosen bass as stored" (W1 → untouched Next → every step → Start: no `instrument` / `instrumentPicked` write, no `set_instrument`); "... a press on a card saves it" |
| M-2 wiring | none needed in the code | `instrumentWiring.test.tsx` (MainWindow → `useSession` on a fallback store: `instrumentChosen` false, label ""; a chosen bass: "bass guitar"); `HearItWorkStep.test` "names the instrument in the report's prompt only when it was chosen"; `instrumentChoice.test` "the rephrase prompt names the instrument only when there is one" (`buildRephrasePrompt` exported for it) |
| Bass receipt | "Saved: bass. The tools listen for a bass; the coach, your reminder, the jam's strings and band, and Session demos follow it. Paths stay written for guitar, and Today and Paths say so." The input delay's fresh measurement is the tools' own business (the review's L-1 suggested dropping the clause). Guitar receipt unchanged. | `InstrumentAsk.test` (each effect named; two sentences after "Saved: bass.") |
| L-1 | the receipt above | - |
| L-6 | The finish's comment no longer says "written down first" (the wizard has already written `onboarding.skipped`). The window itself is left: tiny. | - |

## Left, with the reason

- L-2 W5 says "your guitar" to a fallback player who may play bass: the orchestrator's M5c decision, listed for the
  owner; the cheap form is `!(instrumentChosen && isGuitar(instrument))` in `AudioInputStep.tsx` (~175).
- L-3 W1 and the bass player: the line under the cards already says "Bass, drums or piano? Choose it in Settings",
  and the question asks the fallback player later. No new line.
- L-4 "guitar" in W1's title, W0's tagline and the Ask system prompt (`coach.rs` ~715, Rust, predates the leg).
- L-5 `useSegmentCoach` passes the label as the template vocab ("bass guitar" is not the vocab id "bass"): predates
  inst1b; worth a card.
- L-7 the ref written during render in `InstrumentAsk`: harmless (a discarded render only retires the Undo early).
- inst1b's L2 (the question never ends), L4 (Rust rewrites), L5 ("Guitar" stores electric): unchanged, owner's calls.

## Gates

(filled in below as they run)
