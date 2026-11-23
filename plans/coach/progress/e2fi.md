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

Status: code + English committed (WIP); translators next; then gates; then review.
