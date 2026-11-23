# e2fi — finding 29 (Songs verdict), session 14 wave 3

Worktree `/home/dgx-delgado/yames-coach-e2fi`, branch `coach-e2fi` from `coach` 8cb44b90.

1. Summary line: "Bars 1–8 at 100% — 7 of 30 notes landed". `100%` was `review.tempoPercent`
   (the passage's speed as a share of the written tempo), `7 of 30` the notes landed of the
   notes scored. Now the speed is said in BPM (`review.bpm`, the click's tempo for the pass,
   the unit the loop button uses): "Bars 1–8 at 96 BPM — 7 of 30 notes landed"; a one-bar
   passage reads "Bar 2 at 96 BPM — …" (new key `summaryBar`).
2. "The rest holds up": `missShape.ts` reads the marks the review draws; `verdict.ts`
   `sentenceChoice` picks the consistent-miss variants by what is true (rest held / most of
   the passage missed / neither) and by one go vs several. New keys `say.consistentMissOnce.*`,
   `say.consistentMissWide.1`; `consistentMiss.2/.3` reworded (no "1 times", no "bars … keeps").
3. "Go again": not a defect. It was there and was renamed "Back to the tab" on purpose
   (comment in `SongReview.tsx` above the button). Nothing added; the journey's check now
   looks for "Back to the tab".
4. Part menu: `TrackMenu` takes `closeOn`; SongsView passes playing state + attempt id, so it
   closes when the song starts and when the verdict arrives.

Status: done. Locales translated and read back. Review 1 MERGE AFTER M1 (tally per go): fixed; review 2 MERGE.
Gates: tsc (tsc2), vitest (vit1, vit2, vit3, vit4), build (build2), layout songs-review/songs-coach/songs/tool-coach
(layout3: 209 passed; layout1 had one songs-coach dock flake at 1160, passed on layout2 re-run).
Tests failing on 8cb44b90 (job coach-e2fi-oldfail): 11 failures across TrackMenu, SongReview.note, verdict tests.
Left: L1 tempo map summary names the range's opening BPM; L2 "what else" re-resolves per render (pre-existing);
L4 repeat bars "Bars 5–5" (pre-existing); "most of the passage" counted over all goes.
