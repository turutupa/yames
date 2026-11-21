# Leg inst2: the instrument question, the relay's three answers

Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "inst2" (OWNER-UPDATES 2026-11-21 ~15:45). Branch `coach-inst2`,
logs and pictures `/tmp/coach-inst2/`. Stands on inst1 / inst1b / inst1c; keeps what their reviews fixed (a
failed read of the store writes nothing over a stored choice; an untouched Next is not a pick).

## Item 3 first: what reads the difference between electric and acoustic guitar

Searched every reader of the stored instrument id (`electric-guitar` / `acoustic-guitar`) in `src/` and
`src-tauri/src/` (tests left out). Settings → Devices and W1 already offer the two guitars as two ids.

| Where | What differs between `electric-guitar` and `acoustic-guitar` | Seen or heard by the player? |
|---|---|---|
| `src-tauri/src/instrument.rs` `profile()` (pushed by `set_instrument` on every write) | The onset detector and the matcher: refractory floor 40 vs 50 ms, cluster window 20 vs 25 ms, `max_onsets_per_beat` 3 vs 4 (the tremolo cap, `timing::onsets_per_quarter_cap`), spectral weights mid vs mid-high. Score weights and vocabulary are the same. | **Yes**: which notes are heard, counted and matched, so the timing figures and the grades a Take gets. |
| `commands.rs` calibration cache | The input delay is cached per instrument and device: a switch starts without one. | Yes, indirectly (the first Takes after a switch). |
| `src/session/listenDemo.ts` `listenProgram` | The Listen / Hear-bar demo plays GM 25 (steel acoustic) vs 27 (clean electric). | **Yes**: a different sound. |
| `src/hooks/useSession.ts` `coachInstrumentLabel` / `vocab` | The coach's prompts say "acoustic guitar" vs "electric guitar"; the template vocabulary id differs (`templates.ts` has both). | Yes: the model's wording and the template catalogue's lines. |
| `src/components/MetronomeIcons.tsx` | A different icon (W1's cards, Settings). | Yes (a picture). |
| `src/coach/reminder.ts`, `jam/lineup.ts`, `JamView.tsx` (`neckFor`), `JamSetupSheet.tsx`, `AudioInputStep.tsx` `GUIDED_INSTRUMENTS`, `constants/instruments.ts` `isGuitar` | Treat both the same. | No. |

**Conclusion: something a player hears and sees depends on it** (what the tools hear and score, the demo's
voice). Per the brief, item 3 stops at this list: the owner's call. Nothing changed for item 3: no question
added (none was asked for), "Guitar" in the question still stores `electric-guitar` as inst1 built it (its
receipt says so), the wizard keeps its two guitar cards, nothing migrated.

## Item 1: Bass on W1

(in progress)

## Item 2: "Not now"

(in progress)
