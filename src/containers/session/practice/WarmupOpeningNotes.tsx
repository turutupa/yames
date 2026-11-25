import { useTranslation } from "react-i18next";
import { useWarmupNoteNames } from "../../../coach/warmupNoteNames";
import { nameToPitchClass, noteName, parseChordName, parseKey, pitchClassOf, spellingForKey } from "../../../jam/harmony";
import { fixedDoNoteName, spellChord } from "../../../paths/theory";
import type { PlanStep } from "../../../session/planner";
import type { TakePlan } from "../../../session/take";
import { playedBarAtTick } from "../../../songs/position";

function asciiAccidentals(name: string): string {
  return name.replace(/♯/g, "#").replace(/♭/g, "b");
}

/** The first three played attacks. The schedule supplies the selected bars and simultaneous notes. */
function openingNotes({ score, exercise, schedule }: TakePlan): string {
  const harmony = exercise.harmony;
  const spelled = harmony && harmony.kind !== "chordTones" ? harmony.spelled : [];
  const extra = harmony?.kind === "scaleOverChords" ? harmony.allowed : [];
  const writtenNames = [...spelled, ...extra].map(asciiAccidentals);
  const key = exercise.backing.kind === "jam" ? parseKey(asciiAccidentals(exercise.backing.key)) : null;
  const fallback = key ? spellingForKey(key) : "sharp";
  const groups: string[] = [];
  for (const onset of schedule.onsets) {
    const notes = onset.noteIds.map((id) => score.notes[id]).filter((n) => !n.dead);
    if (!notes.length) continue;
    const chords = exercise.chords;
    const chord = chords?.length ? asciiAccidentals(chords[playedBarAtTick(score, notes[0].tick) % chords.length]) : undefined;
    const chordTones = chord && parseChordName(chord) ? spellChord(chord) : [];
    const names = [...writtenNames, ...chordTones];
    const pitches = notes.map((n) => n.midi).sort((a, b) => a - b);
    const syllables = pitches.map((midi) => {
      const pc = pitchClassOf(midi);
      return fixedDoNoteName(names.find((name) => nameToPitchClass(name) === pc) ?? noteName(pc, fallback));
    });
    groups.push([...new Set(syllables)].join(" + "));
    if (groups.length === 3) break;
  }
  return groups.join(", ");
}

export function WarmupOpeningNotes({ step, take }: { step: PlanStep; take: TakePlan }) {
  const { preference } = useWarmupNoteNames();
  const { t } = useTranslation();
  if (step.kind !== "metronome" || step.id !== "warmup" || preference !== "fixed-do") return null;
  const notes = openingNotes(take);
  if (!notes) return null;
  return <span data-testid="warmup-opening-notes">{t("session.practice.warmupOpeningNotes", { notes })} </span>;
}
