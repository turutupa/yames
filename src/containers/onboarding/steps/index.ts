/**
 * Step registry — the single source of flow order.
 *
 * Adding a step (O2–O5) = one file + one entry here, inserted at its place in
 * the flow. The shell reads this array for rendering and the machine reads
 * `{ id, isEnabled }` from it for navigation; neither needs editing.
 *
 * Flow (ONBOARDING_PLAN §3, reordered for the MVP on 2026-11-16; "Where do
 * you start?" added on 2026-11-18; cut on 2026-11-28, below):
 *   computer: W0 welcome → W1 instrument → start → start-level → W5 audio-input →
 *             W6 hear-it-work → W4 coach → W3 hands-free → W7 ready
 *   phone:    W0 welcome → W1 instrument → start → start-level → W7 ready
 *
 * "Where do you start?" is two questions on two screens since the owner's
 * second pass (2026-11-28: "The wizard should not be something a user has to
 * scroll"): what you want most (start), then your Level in that Path
 * (start-level). "Choose a Path yourself" is a third screen (start-path),
 * entered only from the first.
 *
 * The rework of 2026-11-28 (the owner, on a phone: "All screens are too busy,
 * wizard needs entire rework at least on phone"): one idea per screen, and
 * only what the first Session needs.
 *   - W2 "Sound & look" is gone. The theme is on W0, the first screen, so a
 *     new player sees the theme in use and can change it before anything
 *     else; the click sound is a default (Click) that the header and Settings
 *     change.
 *   - A phone does not ask about grading and the input here. Grading stays
 *     "ask" (`session.grading` unset), so the first Session asks whether to
 *     grade, and the microphone is asked for at that moment, where the
 *     question means something. A computer keeps W5/W6: an interface has to
 *     be picked and heard, and that is a setup task, not a question.
 *
 * "Where do you start?" comes straight after the guitar: the Path and the
 * Level are what Today plans from, so they are the first thing the app needs
 * to know about the player, and W7 can then show the first Session they built.
 *
 * The learning side grades from the guitar (revamp BRIEF: "First Mechanics
 * grading needs a mic or direct input"), so hearing the guitar comes right
 * after the instrument and is on every run, whatever the coach tier. The
 * steps that only tune the tools (click sound, theme, pedal) come after it,
 * where a tester who already hears themselves can skip them.
 */
import type { StepGate } from "../onboardingMachine";
import type { WizardStepDef } from "./types";
import { WelcomeStep } from "./WelcomeStep";
import { InstrumentStep } from "./InstrumentStep";
import { StartLevelStep, StartPathStep, StartStep } from "./StartStep";
import { HandsFreeStep } from "./HandsFreeStep";
import { CoachStep } from "./CoachStep";
import { AudioInputStep } from "./AudioInputStep";
import { HearItWorkStep } from "./HearItWorkStep";
import { ReadyStep } from "./ReadyStep";
import { IS_MOBILE } from "../../../platform";

export const ONBOARDING_STEPS: WizardStepDef[] = [
  { id: "welcome", Component: WelcomeStep, hideInProgress: true },
  { id: "instrument", Component: InstrumentStep },
  // On every run, phone included: the learning side is the app's front door.
  { id: "start", Component: StartStep },
  // "Choose a Path yourself" opens this screen; it is not a dot of its own,
  // and a run that never opened it never passes through it.
  {
    id: "start-path",
    Component: StartPathStep,
    hideInProgress: true,
    isEnabled: (ctx) => ctx.startChoosing === true,
  },
  { id: "start-level", Component: StartLevelStep },
  // On a computer (MVP, 2026-11-16; off a phone since 2026-11-28, above). It used to be gated on the coach tier,
  // with an opt-in for timing-only users (plan decision 3); the learning side
  // cannot grade without an input, so the question is now asked of everyone,
  // and "Skip, I'll set this up later" is still there for a player who only
  // wants the click.
  ...(IS_MOBILE ? [] : ([{ id: "audio-input", Component: AudioInputStep }] as WizardStepDef[])),
  // W6 gates on the *outcome* of W5, not on the intent: an input that never
  // produced signal (skipped W5, or a dead interface) has nothing to
  // demonstrate, and "hear it work" with nothing to hear is the fake result
  // the plan forbids. `inputConfigured` is set by W5's commit, so skipping W5
  // skips W6 with it.
  ...(IS_MOBILE
    ? []
    : ([
        {
          id: "hear-it-work",
          Component: HearItWorkStep,
          isEnabled: (ctx) => ctx.inputConfigured === true,
        },
      ] as WizardStepDef[])),
  // Not on a phone: the coach's model tiers do not run there (no LLM in a
  // phone build), and the template coach needs no setting.
  ...(IS_MOBILE ? [] : ([{ id: "coach", Component: CoachStep }] as WizardStepDef[])),
  // Footswitches are MIDI and keyboard shortcuts; a phone build has neither.
  ...(IS_MOBILE ? [] : ([{ id: "hands-free", Component: HandsFreeStep }] as WizardStepDef[])),
  { id: "ready", Component: ReadyStep },
];

/** The machine's view of the registry — ids and gates only, no components. */
export function stepGates(steps: WizardStepDef[] = ONBOARDING_STEPS): StepGate[] {
  return steps.map(({ id, isEnabled }) => ({ id, isEnabled }));
}

export type { WizardStepDef, WizardStepProps } from "./types";
