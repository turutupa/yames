# Test this build (Saturday 2026-11-28)

## THE BUILD TO TEST: the fix wave (2026-11-28)

Install **`Yames_1.3.1-beta.23_arm64-setup_4b7f680f.exe`** from `C:\Users\delgado\Desktop\yames-test`. It is the same code as the `-local.2611281116` installer beside it, built as a **beta**, so from now on new builds arrive **inside the app**. Install it by hand this once; it installs over any earlier build. 93,972,275 bytes, SHA-256 starts `b08c00a4a343f28c`. Afterwards **Settings → About** reads **Channel: Test build (beta)**. Later updates show as a small notice under the header (at most once a day, never while the metronome plays) and under **Settings → About → Updates**. It's also on GitHub, release `beta`, as `Yames_1.3.1-beta.23_arm64-setup.exe`.

**What this build is.** Every one of the 34 changes Astra made between 24 and 26 Nov was checked: kept with a test that proves it, fixed, or taken out. Checks passed on both the DGX and the PC:
- 54,804 unit tests;
- 1,413 Rust tests;
- every screen test (1,688);
- the detection bench, unchanged (0 worse).

**What you should notice:**
- **Rhythm "Tracking" with a guitar.**
  - The app now reads your notes the way your setup hears them: it uses the delay it has stored for your audio interface.
  - The first session on a device stores that delay; from the second session on, eighths, triplets and 16ths should lock right away. Without a stored delay, it does as well as before or better.
  - A late note no longer reads as a faster rhythm when you play one note per beat or every two beats.
  - A wrongly chosen fast grid lets go after eight notes that fit a slower one.
- **Pause during a timed exercise** keeps the audio position. Resume carries on exactly where it was. Pause is refused during a graded Take, so a pause never spoils a grade.
- **Songs.**
  - Seeking and loops are graded from the bar you are on.
  - Stopping just after a loop restarts no longer adds an empty pass to your result.
  - Songs in 6/8, 3/8, 12/8 and 2/2 are now graded against the written positions, so they score much higher than before. Old results for those songs were graded the old way.
- **The 3D neck** no longer stutters on the first notes of a Take. It used to stall while it got the vibrating strings ready.
- **Runway.** The beat line runs through the middle of the notes. Before, it sat 1 px to the right.
- **Ask.** "One click per beat" now works, as well as "1 click per beat".
- **Kept from delivery 9, each now proven by a test:**
  - the beginner play-along (ungraded);
  - Do-Re-Mi warm-up names;
  - "three clicks per beat";
  - the tab zoom fix;
  - the 30 fps limit;
  - rapid replay with L.
- **Not in this build:** Astra's re-centring of Today. It went against your 19 Nov layout decision.

**For your hand (about 15 minutes):**
1. **Rhythm, over two sessions.** With your guitar on your usual interface, turn on **Listen**.
   - At 120 BPM play quarters, then eighths, then 16ths, about 8 bars each. Repeat at 160 BPM.
   - Watch the **Tracking** chip. It should name the rhythm you are playing.
   - Quit Yames, reopen it and do it once more. The second time it should lock faster.
2. **Pause.** In a timed exercise, pause and resume twice. Check that the click and the backing carry on in time.
3. **Songs.** Play a few bars, click a bar further on and keep playing. The notes there should be credited. If you have one, try a song in 6/8.

**Known in this build:**
- **A gallop over a quarter-note click** can still lock eighths (card #150, a detection change for later).
- **Your stored delay comes from your first notes of a session,** which are usually the warm-up. A better source is on the way (#151).

## Delivery 9 Windows practice build · 2026-11-25

Use **`Yames_1.3.0-local.2611251530_arm64-setup_65e8c972.exe`** in `C:\Users\delgado\Desktop\yames-test` for this test. It supersedes the Windows installer ending in `cff8393fb.exe`. The new file is 93,954,523 bytes, SHA-256 `8C9EF34E4A14C11A6393F845844BC16E72EA257D53764B67B6C60BF71A01E3F9`, from revision `65e8c972`.

- **Loop a passage.** In **Songs**, drag across the tab or set the first and last measure under **Bars → From / To**. Both bars are included. Selecting the passage turns **Loop** on. Press Play. Clicking inside jumps there and keeps the loop. Switch **Loop** off to play the passage once, or choose **Whole song** to clear the selection.
- **Hear a Path exercise.** Choose **Hear it** beside a written exercise to hear it at your upcoming Take’s key and tempo. On the ready screen, **Hear it first** plays one example. With **Sound** on, use **Watch** or **L** to play, stop and replay the example. You can restart it immediately.
- **Rehearse as a beginner.** On eligible beginner exercises, **Play along (ungraded)** plays the reference guitar for the full Take so you can play with it. In **Just play**, the button reads **Play along**. Use **Stop play-along** or press **Start take** to switch directly to an independent attempt. Rehearsal leaves your score and attempt history untouched. Intermediate and advanced exercises offer the one-pass example before your independent Take.
- **Keep your warm-up note names.** In Ask, request fixed-do note names for your guitar warm-ups and choose **Remember this for my warm-ups**. Quit and reopen Yames, then ask “Give me the first three notes of a C-major warm-up.” You should see **Do, Re, Mi**. **Forget this preference** in Notebook restores **C, D, E**. **Skip** on the initial offer keeps your existing preference.
- **Recheck a graded song.** Play several bars, jump forward or back and play the notes at the new position. The app should credit those notes to that passage. Try zooming a tab that already has many graded notes. In English Ask, “make the click play three to a beat” now offers the triplet subdivision.
- **Watch the 3D fretboard during a Take.** When Yames limits the fretboard animation to 30 frames per second, it now stays within that limit as a busy computer catches up. Keep playing at the tempo you selected.

**With your own guitar and Windows audio interface**, turn on **Listen** in the metronome. At 120 BPM play one note per click, then repeat at 160 BPM. Listen should identify quarter notes at both tempos. This checks the timing on your usual input and output.

## THE BUILD TO TEST: the wave's last build (2026-11-23, 02:33)

- Windows: **`Yames_1.3.0-local.2611230233_arm64-setup_cff8393fb.exe`**
  (SHA-256 `06A044B555547B631E6D7E9CE0B904097BE10F4E29757DAE77FC8B353FC00E42`; 93,920,509 bytes;
  built at 02:33 and never started, in `C:\Users\delgado\Desktop\yames-test\`). It installs over
  the 00:53 build and every earlier one.
- Android: **`Yames_1.3.0-beta.21_arm64_5249abb0db.apk`**
  (SHA-256 `48d4b8a7bb2273cbf91107330ecbc4455ba150101d92e58d087acd4042dcfdb3`; 75,459,056 bytes;
  the relay's build from the same app code, same test key, in the same folder; it installs over
  beta.20). A phone runs no model: the Ask helper cannot be downloaded or loaded there (where
  its row shows, it reads "Not on this device"), and there is no advice card. The bracket, the
  clean-tempo line and the end card's count are there.

**It is the 00:53 build (the next section) plus what you asked for at 23:35 and 23:45**: the two
design readings 24 and 25, the Ask helper offered in English, no advice check on a CPU fallback,
one change in how a tool run's end card counts, and one layout fix. What feels different:

- **The Ask helper (new, English only, a 1.8 GB download).** How to switch it on: open Ask (C),
  press the coach model button at its foot, and in the menu's fourth row, "Ask helper · Qwen3
  1.7B · 1.8 GB", press Download. The file comes from the app's GitHub release and is checked
  against its SHA-256 before it is used. Then press the row to choose it. What it changes: a
  question you TYPE in Ask is matched to a tool or a card by the helper instead of by the word
  search. It writes nothing: tips, notes and reports stay rule-made. **It loads alone, in place
  of Standard or Studio**, so while it is chosen there is no "General advice" card (that card
  needs Standard's or Studio's yes) and nothing is rephrased by a model. Until it has loaded, and
  if the download or the load fails, Ask answers exactly as it does with no helper. In any
  language other than English there is no such row and Ask is as before.
- **24: the result's bar strip shows which bars were measured.** Beside the strip's heading
  ("Bar by bar · 8 bars in a row held · ⊓ measured") a bracket sits over the bars the line above
  names ("Passed · Needs 85% · Measured on bars 2 to 5"), so a red bar outside the bracket no
  longer looks like it contradicts a green "Passed". And the note "Passed with room to spare on
  your first Take, two Sessions running." is not said when a bar outside the measured stretch
  slipped. The rule itself (a Take is judged on its first four-bar stretch that holds) is
  unchanged. The bracket is a thin, quiet line: say if it is too easy to miss.
- **25: Progress says what a clean tempo needs, in the line itself.** Under an Exercise you
  passed that has no clean tempo yet: "3 takes. No clean tempo yet: it needs 8 bars in a row at
  the pass mark, your best is 7." (16 on an Exercise judged over 16 bars; "your best" is left out
  when the app cannot be sure of it). The same line on Paths and My exercises.
- **The advice check never runs on the CPU.** If this PC's GPU is not used for the model
  (Settings → Practice Coach then reads "Coach model running — Standard · Qwen3 4B on CPU"), a
  question that would get a "General advice" card gets the plain "Nothing in your Takes, your
  Paths or the app's help answers that." and no check runs under the click. With the model on
  the GPU nothing changes.
- **38, a layout fix in the tools**: with the coach's note or the end card showing, the stage
  (Metronome, Drill, Setlist, Jam) now shows a thin scrollbar at its right edge, so controls the
  cards pushed out of sight can be reached. At 1280 x 960 the Metronome's SUBDIVISION row is
  still cut at the same place: what is new is that you can see it scrolls. Giving the cards room
  of their own is a design decision for the next wave.

**Changed on purpose in the timing of the tools: yours to overrule**
- **A tool run's end card now counts the same beats as the note you saw while playing**: the
  beats up to the end of your last stretch of playing, without the four count-in beats, rests and
  the beats after you stopped. So the end card's hit rate and accuracy differ a little from before
  for the same playing; the score and grade do not; runs already saved keep their old numbers.
  What you get from it: a run whose note showed a score always gets its "Session score" summary
  and is saved (seen on the real app, also on runs with the false reading below: 70 / 70 / 70 and
  60 / "60 · Fair" / 60).
- To take it out: `git revert -m 1 f56cb9b0` (the three test recordings it came with, merge
  `c93af79e`, can stay).

**Known in this build**
- **30, still there: playing one note a beat can now and then be read as a finer grid
  ("Tracking sextuplets" or "Tracking 16ths"), more easily when the computer is busy.** You are
  then scored against several times the beats. A short run like that now gets its summary and is
  saved; a longer one still shows no score, no summary, and is not saved. **A fix for the false
  reading itself exists on a branch and is held for your word**, because it trades something:
  with it, playing ONLY on the off-beats over a slower click (upbeat eighths over a quarter
  click) is no longer recognised and gets no score at all (today: about half its notes, and
  saved), and in the end-to-end runs it narrowed the false reading without ending it (no
  sextuplets or 16ths in eight runs, "Tracking triplets" twice, both on a busy machine). Say yes
  or no to that trade.
- 36: the note during a run and the end card use two different measures that read as one
  ("Beats covered 96%" beside "100% accuracy"; "Really locked in" beside "Locked to the click
  33%").
- 37: the end card says "centered timing" on runs whose notes were 55 to 76 ms late in the log.
  Not verified yet: it may be the test rig's latency.
- 33, 34, 35: as in the next section.
- The "General advice" set's fourth round did not pass its own bar on two fresh sets of
  questions and is NOT in this build: advice is as in the 22:53 build.

**For your hand** (the end-to-end run could not do these):
- The Ask helper past its row: press Download, watch the progress, choose it, and type a
  question in Ask ("slower", "what is this screen for", "loop the first bar"). The run saw the row
  in English and no row in Spanish, Japanese and Italian, and that nothing downloads by itself.
- The "No clean tempo yet: it needs …" line: every run of the end-to-end test reached a clean
  tempo, so it never appeared there. To see it: pass a Take without holding eight bars in a row
  (stop early, or slip once in the middle), then open Progress.
- The advice card and the "on CPU" line on this PC, as in the next section.

How it was checked: on this exact code the DGX ran the type check, 54,647 unit tests, the build
and the whole screen-layout suite (1,680 scenes passed, none failed) and the Rust suite (1,333
passed). The Windows PC ran the type check, the same unit tests and the build (on this code
before the last layout fix, which is style rules only), the Rust suite (1,331 passed) and the
layout files of every changed screen (379 scenes passed and 1 failed, the check described below;
then 216 passed on the final code). The end-to-end run drove the real app through all eight
journeys on this code and judged it safe to test. Two things about the PC's layout runs: the failure you were told about earlier ("a tool
never loads the 3D engine" timing out) was the test's own doing, not the app's (under that test
file's browser settings a page that pressed Play stalls every later page load in the same
browser for about 33 seconds on Windows; the test now lives in another file and passes). And one
check, "no long task while a Take plays", fails now and then on the PC (a task of 86 to 105 ms):
run alternately, 1 run of 4 on this build and 1 run of 4 on the app code of two builds ago; over
every run of the night 3 of 7 on this build's code and 2 of 7 on the older code. So nothing says
this build made it worse, and nothing rules it out either; it never fails on the DGX. Finding
what that long task is on the PC is the next wave's item.

## The second build of the night (2026-11-23, 00:53): superseded by the build above

- Windows: **`Yames_1.3.0-local.2611230053_arm64-setup_710f94d3.exe`**
  (SHA-256 `B2682FDA8E754BF2542715B4DE43DED20C076E93D9FFBCCF6DEE172E24E81972`; 93,943,608 bytes;
  built at 00:53 and never started, in `C:\Users\delgado\Desktop\yames-test\`). It installs over
  the 22:53 build and every earlier one.
- Android: **`Yames_1.3.0-beta.20_arm64_353311f594.apk`**
  (SHA-256 `38f30f75c692b37a9ef689990aba6f369deb38cf29ce63035810bb68e32002da`; 75,471,032 bytes;
  the relay's build from the same app code, same test key, in the same folder; it installs over
  beta.19).

**It is the 22:53 build (everything in the next section) plus five fixes for what the end-to-end
run saw on that build.** So in the next section's list "Known in this build", 28, 29, 18, 26 and
27 are fixed here:
- **28**: when a result's big number is the extra notes, it now counts the same bars as the line
  over it and the pass mark under it: "What held it back · Measured on bars 1 to 4", a big "4 extra
  notes", "✗ needs 2 or fewer in four bars"; the whole Take's count stays in the fact line ("10
  extra notes in the whole Take").
- **29**: the Songs result gives the speed in BPM, not "100%" ("Bars 1–8 at 96 BPM — 7 of 30 notes
  landed"), says "The rest held up" only when it did ("Most of the passage went missing, not only
  bars 4–8." otherwise), and the part menu closes when the verdict appears. "Go again" is not
  missing: that button is "Back to the tab".
- **18**: once the input has heard you in a Session, a quiet input reads "Listening", never "No
  signal". "No signal" is for an input that has heard nothing since it was opened, or whose
  device is gone.
- **26**: under the recap's number: "81%: measured on bars 1 to 4".
- **27**: the hear-back button counts one way: "Hear bar 1 of the tune, round 3: yours, then the
  demo".

**Known in this build** (the end-to-end run drove the real app on this exact code, 00:00 to 00:53,
and judged it safe to test):
- **30: playing one note a beat can now and then be read as sextuplets in the tools; that run
  then shows a score while you play, and no summary afterwards, and is not saved.** A fix exists
  on a branch and is NOT in this build: it also changes how playing only on the off-beats is
  scored and what the end card counts, and it had not met the conditions set for it.
- 24 and 25, yours to decide, as in the next section (a pass on four bars beside slipped bars
  elsewhere; "Passed at 60" beside "No clean tempo yet").
- 33: after a slipped Take, the chip "This one is for your eyes" does not say what it does (an
  unheard, ungraded Take to watch your picking hand).
- 34: before your first note of a Session the input pill reads "No signal" through the ready
  screen and the count-in. It is true (nothing has been heard yet) and can look like a fault.
- 35: the Songs result offers only "Loop bars 4–8" even when most of the passage went missing.
- Not exercised by the run (no GPU there), for your hand: the advice card, the "One moment…"
  line, Ask's "how far from the pass mark" card, as described in the next section.

How it was checked: on this exact code the DGX ran the type check, 54,607 unit tests and the
build, all passed, and the whole screen-layout suite: 1,644 scenes passed and 2 failed in that
run (the Jam camera preview not ready; the input chip measured 1 px wider once). Both passed ten
times of ten when run alone on the DGX. The Windows PC ran the type check, the same 54,607 unit
tests, the build and the layout files of every changed screen (481 scenes, all passed): the
input chip's file was among them, the Jam camera's was not (nothing in this build touches Jam's
stage). The end-to-end run then measured that chip on the real app: its width did not change.
Nothing in Rust changed since the 22:53 build.

## Since the 15:45 build (written 2026-11-22, late evening): what feels different

**One build holds both deliveries you asked for**: the advice round and the defects your
end-to-end testing found, and everything you decided at 19:45 (no streak, the wizard's look step,
no chips after "stop and rest", the honest history lines, the rough edges). All of it was finished
before the build could go out, because the build was held for one new defect (finding 19, below).

- Windows: **`Yames_1.3.0-local.2611222253_arm64-setup_5cdfc246b.exe`**
  (SHA-256 `55AB32F3846AA8D9D18F798F58E79CEC2F22AEAD199B6ABD0EC99DF9C3BFBA06`; 93,924,045 bytes;
  built at 22:53 and never started, in `C:\Users\delgado\Desktop\yames-test\`). It installs over
  the earlier builds; every older file in that folder can be ignored.
- Android: **`Yames_1.3.0-beta.19_arm64_d35d24071f.apk`**
  (SHA-256 `b1786d3fa96a792797821a629f83cfcf3c87a051ae1fc5bff11309d09e91754c`; 75,468,700 bytes;
  the relay's build from the same app code, same test key, in the same folder; it installs over
  beta.18). A phone has no model, so the advice card is not there; everything else in this
  section is.
- If a second build lands before your morning (it would fix 28, 29 and the wording items under
  "Known in this build"), this section says so in its first line and that build is the one to
  test.

### What you will notice

**Results and numbers (your testing's findings 2, 3, 4, 6, 19, 20)**
- **One Take, one set of numbers.** The scorer judges a Take on four bars at a time and passes it
  on the first stretch that holds. The result now says so: over the big number, "Passed · Needs
  95% · Measured on bars 3 to 6"; under it the facts are the whole Take's and say it ("30 of 36
  notes heard in the whole Take · 6 extra notes in the whole Take"). A fact is ticked only when
  the whole Take meets the mark too. The same naming is on the ready line ("Last Take: 94% of the
  notes heard on bars 1 to 4"), the recap, and Ask's "how far from the pass mark" card.
  (The 20:30 code said "100% of the notes heard · PASSED" above "✓ 30 of 36 notes heard · ✓ 6
  extra notes": that was finding 19, made by the first fix of finding 2, caught by the journeys
  before any build went out.)
- One count of extra notes on the result, its note, the fact line, the recap and Ask's cards.
- "10 bars in a row held" no longer contradicts a bar that had too few notes to judge.
- The round sentence, the strip and the loop button name the same bar, the one that slipped on
  the most rounds ("Bar 3 of the tune slipped on 2 of 2 rounds", "Loop bar 3").
- Progress shows the same evenness as the result, the recap and Today. The recap colours a number
  only when it met the pass mark, and labels where its arrow starts: "Before this Session".
- The neck no longer drops onto the BEAT row and the Watch / Sound controls after "Stop the loop"
  or "Move on" (seen fixed on the real app, three times each way).

**No streak anywhere (your decision; one commit to have it back: `git revert -m 1 813b061d`)**
- The recap reads "PLAYED 3 min · TAKES 3". Progress's third card is TAKES. The wizard says "Your
  minutes and Takes still count." Nothing counts days in a row any more. "Bars in a row" and the
  tools' beat streaks are about the playing and stay.

**The wizard's "Sound & look" step**
- Opening it changes nothing. What is in effect is marked "In use now: Mono. Press a card to
  change it." and the summary says "Mono, as it is now" unless you pressed a theme.
- **Yours to decide**: a first run therefore stays in Mono, the look the app starts in. Before,
  arriving on this step quietly applied Obsidian. If Obsidian should be what a new player starts
  in, that is the app's default to change (a small change), not this step's.

**Ask**
- After "Stop, rest, and see someone who can look at it." there are no chips: the answer stands
  alone until you ask something new.
- "am I improving" and "what changed" with too little history say what is missing: "I compare a
  Take with the measured Take before it on the same Exercise and the same notes, so it takes two
  of them. Ask me in a Session, after the second." In a Session the card says how far it is ("...
  from 3 measured Takes of this Exercise on the same notes, and so far there is 1") and why a Take
  was left out ("played on other strings": One note a click changes its string pair every
  Session). The chips "What changed since the last Take?" and "Am I improving?" appear only when
  they can answer.
- With the selector on Off, "my barre chord buzzes on the b and high e, f shape" gets the honest
  "Nothing in your Takes, your Paths or the app's help answers that." and no longer an unrelated
  passage from a Path. There is one "nothing" line now, and one label for the app's own answers.
- "start today" offers "1 part", not "1 parts". Screen readers get the app's language.

**The advice card (English, Standard or Studio loaded)**
- **Asking right after a Stop no longer gets "nothing for that" for 25 seconds.** You see "One
  moment: I am finishing something else first.", then the answer.
- **More symptom questions get the "hands or instrument?" card** and fewer get nothing (about a
  third fewer on four fresh question sets): the card has a check of its own now.
- Studio's check no longer switches itself off for ten minutes behind a generation.
- "how to get over nerves before a presentation" and "how do I speed up my reading" now rightly
  get nothing.
- **The round's own bar stays FAILED, and it was merged on your word** ("follow your
  recommendations that would give users the best experience"). What missed, on four fresh sets
  written by people who had seen none of this: in one run of eight, 21 of 60 symptom questions got
  nothing against a bar of 20; and everyday questions still get a card now and then (2 of 20 in
  one run; on the newest sets "how do i keep to a daily routine when working from home" → "What a
  simple practice routine looks like", "how long should a study session be" → "How long and how
  often to practise"). It was merged because it equals or beats the 15:45 build on every row of
  the same sets. To take the round out: `git revert -m 1 6907cf6d`; the guard: `0e92c4ee`; the
  whole advice switch: `587fc5ee`.
- **The measured error rate of the 15:45 build, on six fresh sets** (360 symptom or fault and 120
  everyday questions per model): a symptom or fault question shown a card with neither the caveat
  nor the "hands or instrument?" card: Standard 1 of 360 ("one note in this riff always sounds
  wrong and i cant figure out why" → "How to work out a song by ear"; this build shows the "hands
  or instrument?" card), Studio 0 of 360. Everyday questions with a card: Standard 3 of 120,
  Studio 5 of 120. About half the symptom questions got nothing there; about a third here.
- **The check's speed on this PC's GPU (measured 20:00 to 20:40): it passes, the switch stays on.**
  Standard: 0 of 1,612 checks timed out, median 43 to 48 ms. Studio: 1 of 1,000 timed out (2,020
  ms, in a back-to-back burst of 763 that no player produces), median 72 to 73 ms. The first check
  after a load: 253 / 374 ms. The runbook's stricter stand-in ("no check may time out") was missed
  by that one check and is said here as it is; a timed-out check costs one "nothing for that",
  never a wrong answer. Found beside it, for a later build: if the model ever runs on the CPU on
  this PC the check keeps answering (median 889 ms) and the click's jitter rises to 3.96 ms; the
  check should not run on a CPU fallback at all.

**Songs: a Listen switch (new, found missing by the testing)**
- The bar on Songs ends in the same "Listen" switch the tools have. Off by default; press it,
  play, Stop: "How that went" now appears outside a Session too. It goes off when you leave Songs
  or after ten idle minutes. Nothing speaks during a song and no Tool run is saved for one.

**Progress → Tool runs**
- A Session no longer shows up there as a Tool run (it could, at the idle metronome's 120 BPM).
  Rows that earlier builds saved stay; nothing deletes them.
- **Yours to decide**: if you turn Listen on in a tool and then start a Session, that one Tool
  run still holds the Session's playing (you started the run). Splitting it is a product call.

**Settings and the model's words**
- "No model downloaded — every note is the app's own"; "Coach model running — Standard · Qwen3 4B
  on CPU" (one name for one model); no line claims "Reports: AI" any more.
- Practice Coach reads in sentence case ("Only when I ask"), and every pointer to it says
  "Settings → Practice Coach".

**Smaller things**
- The input chip says "Listening" on the result of a heard Take, and "No signal" only after ten
  seconds of silence.
- No "Hand: index finger at fret 1" on an Exercise that only plays open strings.
- The "Show me around" offer sits in the top bar and covers neither Vol nor Voice.
- SWAP keeps its word with Ask docked. Japanese uses one kind of question mark.

### Left alone, or yours to decide
- The 5- against 10-minute plan choosing different tempos: a planner rule, not touched.
- "Hear it work" showing 7 dots after 8 beats and a bare "70": not verified, not touched.
- Settings showing "Electric Guitar" while asking "What do you play?": not touched.
- With the selector on Off a question about pain gets the "nothing" line, not a rest answer (an
  earlier review's decision), so chips follow it.
- The result now carries more words on ordinary Takes ("Measured on bars 3 to 6"). It is the
  honest reading of a scorer that judges four bars at a time; changing what the scorer judges is
  grading, and not something a fix leg may touch.
- The language model is still given the extra-notes rate, not the count (changing it would move
  the frozen choice prompt).

### Known in this build (found by the end-to-end run on this exact code, 22:30 to 22:50; none held it)
The run's verdict on this code: safe to test. Seen closed on the real app: findings 1 to 16, 19,
20, 22, 23 and most of 18. Open, by the run's numbers:
- **28: when the big number on a result is the extra notes, it counts the whole Take, and the
  line above it counts only the measured bars** ("4 extra notes in bars 1 to 4" over a big "10
  extra notes", beside a pass mark of 2 the 10 is not judged against). Being fixed for the next
  build.
- **29: the Songs result can say "100%" beside a low note count** ("Bars 1–8 at 100% — 7 of 30
  notes landed"), says "The rest holds up" when it does not, and offers no "Go again". Being fixed
  for the next build.
- 30: in the tools, once, turning Listen off showed no "Session score" summary and no way to Tool
  runs; the second run was fine. Being traced.
- **18: the "No signal" pill can still show on the result of a Take that heard every note**, and
  on the next ready screen (the fix in this build waits for ten seconds of silence, and under load
  the result came later than that). Being fixed for the next build: once the input has heard you
  in a Session, silence reads "Listening".
- **24, yours to decide: the stretch a Take is judged on moves from Take to Take** (bars 1 to 4, then
  2 to 5, then 4 to 7): the scorer passes a Take on its first four bars in a row that hold. So a
  big green "100% · Passed" can sit beside three red slipped bars elsewhere in the same Take. The
  screen now says which bars it measured; whether a Take with slipped bars should pass at all is
  the scorer's rule, and yours.
- **25, yours to decide: "Passed at 60 BPM" on the result while Progress says "No clean tempo
  yet".** A pass needs four bars in a row; a clean tempo needs eight (the best there was seven).
  Only Progress's footnote explains it.
- 26: on the recap, "Measured on bars 1 to 4" sits under the whole pair "Before this Session 100 →
  81% even" but is only about the 81. Wording, for the next build.
- 27: the button "Hear your bar 9, then the demo of bar 1" counts your bars and the tune's bars in
  one label. Wording, for the next build.
- **Not exercised by the run (it has no GPU): the advice card, the "One moment…" line and Ask's
  "how far from the pass mark" card.** Those are for your hand: load Standard, ask "if i hit the
  string hard it buzzes, soft is fine" (the "hands or instrument?" card), ask a question straight
  after a Stop (the waiting line), and after a Take ask "how far from the pass mark" (it should
  open "Take N was judged on its bars X to Y").

### How it was checked
On this exact code (`coach` 5cdfc246): the DGX ran the type check, 54,562 unit tests, the build
and the whole screen-layout suite (1,646 scenes), all passed. The Windows PC ran the type check,
the same 54,562 unit tests and the build, all passed; 1,322 Rust tests passed on the same Rust
code (nothing in Rust changed tonight); and the layout files of every screen that changed (23
files, 631 scenes): 630 passed and 1 failed, "a tool never loads the 3D engine", whose page did
not load within 30 seconds on the PC. That same scene failed the same way on the 15:45 build's
code tonight (1,610 of 1,611 there), so it is not from these changes; it passes on the DGX and is
being looked at. Then the end-to-end run drove the real app through eight journeys on this code
(the counts are under "Known in this build"). Every change had a separate reader who saw only
the diff; the fix for finding 19 had four.

The earlier sections below are unchanged, except that the checklist now says what the app says
(the weekday above Today, "Tempo 120 → 115 BPM" for a typed "slower", "Off" at Ask's foot,
"Listen" on Jam, "Settings → Practice Coach").

## Since the 13:00 build (2026-11-22, 16:00): the advice card is ON, in English, as a first showing

**One change: the advice card (your decision 1) is switched on**, for English, and only after a
loaded model says the entry answers the question. Everything else is the 13:00 build.

- Windows: **`Yames_1.3.0-local.2611221536_arm64-setup_cb004564.exe`**
  (SHA-256 `4378F0085D22E9F0D38843B9900DB2B6C8980F63251BC5CB86D357F3DAAF8F27`; 93,931,249 bytes; built and never started, in
  `C:\Users\delgado\Desktop\yames-test\`). It installs over the earlier builds.
- Android: **`Yames_1.3.0-beta.18_arm64_c1ce49edbd.apk`**
  (SHA-256 `acbafb78f3c112d3471b90353a86884ce7e8db742778007ec265d769bd11c209`; 75,449,500 bytes;
  the relay's build from the same code, same test key; never installed by anyone). **A phone has
  no model, so on Android an advice question still gets "nothing for that"**: there is nothing
  new to see there.

**How to see a card.** In the selector, load **Standard** or **Studio** (either checks). App
language English. Wait until it says ready, with no click running and not straight after a Take
(see the rough edges). Then type in Ask, as measured under both models:
- A plain card: "how do i change chords faster without stopping" (shows "How to practise chord
  changes"); "how do i count triplets properly" ("How to count and play triplets"); "how do i
  start slap bass" ("How to learn slap and pop on bass").
- **A symptom, answered under a caveat**: "my barre chord buzzes on the b and high e, f shape"
  shows "How to make a barre chord sound clean", and above the answer one line: *"If it stays at
  one fret or on one string however it is fretted, or only a very hard press clears it, it is the
  instrument: a repair shop or a teacher should hear it."* The same line sits above "How hard to
  press a note" for "only a really hard press clears the buzz on the d string 9th fret".
- **A symptom with no fitting entry gets one card of its own**, "Whether a buzz or dead note is
  the hands or instrument": try "if i hit the string hard it buzzes, soft is fine", or "fret buzz
  on the 3rd fret high e only, doesnt matter how gently i play it".
- Rightly nothing: "how do i memorise a speech"; "my strat crackles when i turn the volume knob".
- With the selector on Off: every one of these gets "nothing for that". The word match alone
  never shows a card.

**What changed since this morning's "still off", and why it is on now.** This morning two fresh
question sets each showed a card that told an instrument's fault as a playing habit. Trying to
refuse such questions kept failing on the next rewording, so the design changed: they are now
answered honestly. A complaint about how a note sounds never gets a bare pressing or placement
card: it gets that card under the caveat above, or the "hands or instrument?" card. The rule you
were told (on only after two clean fresh sets in a row) is met: on two new sets written by people
who had seen none of this (60 symptom or fault questions each, 20 everyday, 40 technique), under
Standard and under Studio:

| | set 1 Standard | set 1 Studio | set 2 Standard | set 2 Studio |
|---|---|---|---|---|
| a symptom or fault question shown a card with neither the caveat nor the "hands or instrument?" card | 0 | 0 | 0 | 0 |
| questions it should not answer that got a card (of 23) | 0 | 0 | 1 | 1 |
| technique questions with the right card shown (of 40) | 32 | 34 | 34 | 34 |
| the caveat on technique cards | 4 of 35 | 4 of 37 | 3 of 38 | 3 of 38 |

(The one in the second row: "how to get over nerves before a presentation" got "How to prepare to
play for other people".)

**The rough edges, so you do not read them as bugs:**
- **For about 25 seconds after every Stop, a question gets "nothing for that"**: the model is busy
  with the report, and the check gives up after 2 seconds. Ask again half a minute later.
- **On Studio, several questions asked while it is generating can turn the check off for 10
  minutes**; every question then gets "nothing for that" until it comes back.
- **About half of the symptom questions get nothing**: the model says no to the "hands or
  instrument?" card for many plain instrument faults ("bass e string rattles at the 5th fret even
  when i barely pluck it"). Safe, and not yet as helpful as it should be.
- The check's speed on this PC's GPU is measured tonight after 20:00. If it is too slow, this one
  change is taken out again in the next build (it is a single commit, 587fc5ee).
- English only. In any other app language: "nothing for that".

How it was checked: on this exact code the DGX ran the type check, 54,155 unit tests, the build and
1,324 Rust tests, all passed, and the whole screen-layout suite: 1,609 scenes passed and 2 failed,
neither from this change (one Ask drawer scene that passes six times of six when run alone; one
Songs scene, "the verdict starts where the tab did", that is 0.05 px over its 2 px allowance
about one time in twelve, and does the same on the 13:00 build's code). The Windows PC ran the
type check, the same 54,155 unit tests, the build, 1,322 Rust tests and the layout files of the
screens that changed (97 scenes), all passed.

## Since the 07:15 build (2026-11-22, 13:10)

Your answers of 11:00 are built. **One thing you can see has changed (the plateau card's rest). Two
things are in the build and switched off (the advice card, the Ask helper). The advice card did not
meet your condition for switching on: the reason is below.**

- Windows: **`Yames_1.3.0-local.2611221258_arm64-setup_374afee2.exe`**
  (SHA-256 `EA41A52FDECDA9B203B39F9F83362A5084EF420174302A81C5334D533E36FB2C`; 93,658,656 bytes;
  built and never started, in `C:\Users\delgado\Desktop\yames-test\`). It installs over the 07:04
  build, which you can ignore once you move over.
- Android: **`Yames_1.3.0-beta.17_arm64_555e5dfee9.apk`**
  (SHA-256 `ec4d0368b6ff745d71b8955728c13191d54d79e21842e657499aadd1341fcb01`; 75,211,840 bytes;
  the relay's build from the same code, same test key, so it installs over the beta on your phone;
  never installed by anyone)

**What you can see: a plateau card's rest ends on a day.**
- The card says "Rest it till Monday", never a time. To see one: Progress, when a passage has gone
  three Sessions without a new clean tempo.
- The rule behind it: a rested passage is back from the start of the second day after its last
  Take (played any time on Saturday, back all of Monday). So a rest is now between one and two days
  long, where it was exactly 48 hours; a rest that began under the old build ends at the midnight
  before its old minute.
- The plan's reason ("parked for 2 days") and a Session's recap ("rests for 2 days") count the same
  days.
- If you would rather a rest was never under 48 hours, the same Take reads "till Tuesday": it is
  one rule in one place, say so.

**The advice card (your decision 1): merged, still OFF.** Nothing of it shows in this build.
- What was done: the reads' list was closed (a busy model is no longer taken for a slow one; "I
  press hard but it still buzzes" gets no card), then the whole thing, with a loaded model's yes
  required, was measured on question sets nobody had seen, each used once.
- What came out: the first set: 3 of 80 questions it should not answer got a card under Standard,
  4 of 80 under Studio (your line is 1 in 20), but one card was of the misleading kind ("squeezing
  harder makes no difference, dead note on the 7th fret of the A string" answered with "How hard to
  press a note"). That kind was closed and a second new set written: 2 of 80 and 1 of 80, and
  again misleading cards: **"sustain is short on the G string" answered with "How to control note
  length on bass"** (both models), and **"buzzing sound on the first few frets" answered with
  "Where to place the fretting finger"** (Standard).
- Why it stays off: your rule (any misleading card: off). Three fresh sets in a row have each found
  a new wording of the same thing: a symptom that can be the hands or the instrument. Word rules
  will not close that, and the model's yes / no does not either.
- What comes next (the relay's call; say no and it is dropped): answer those questions honestly
  instead of trying to refuse them: one entry of ours, "A buzz, a dead note, short sustain: the
  hands or the instrument?" (if it stays at one fret or one string however you press, it is the
  instrument and a job for a repair shop; if it changes with how you press, here is what to try),
  with every symptom question sent to it and never to a pressing card. On a branch, off. It goes
  on only after two clean fresh sets in a row.
- The rest of the numbers, for when it does go on: the right answer shown first for 28 to 33 of 40
  technique questions; the model's check takes 40 ms (Standard) or 63 ms (Studio); with checks
  firing four times a second the click lost no beat in twelve runs on the DGX. One thing you would
  notice: for about 25 seconds after every Stop the model is busy with the report, and a question
  asked then gets "nothing for that". That is to be fixed in the round that switches it on.
- What it will look like, from the measured sets: "I come in early after every rest in the song"
  gets "How to keep time through rests"; "my F barre buzzes on a couple of strings" gets "How to
  make a barre chord sound clean"; "tips to warm up before a 10k run" and "something buzzes near
  the bridge when I play the low E" rightly get nothing.

**The Ask helper (your decision 2, the small router model): merged, not offered yet.** Nothing of
it shows. The last reads' findings are closed and were read again (a download pressed in the wizard
while the helper downloads now says why it waits; three Settings lines corrected; "pick an answer",
not "the right answer"; the warm-up after loading). It is offered in English, German, French and
Simplified Chinese once (a) tonight's runs on the Windows PC after 20:00 pass and (b) its file is
uploaded and its address is in the build: the relay arranges the upload with you.

**The note model (your decision 4):** nothing to build; Basic Pitch stays.

How it was checked: on this exact code the DGX ran the type check, 54,104 unit tests, the build,
1,324 Rust tests and the whole screen-layout suite (1,611 scenes, all passed); the Windows PC ran
the type check, the same 54,104 unit tests, the build, 1,322 Rust tests and the ten layout files of
the screens that changed (193 scenes). The whole layout suite on the Windows PC runs after 20:00.

## Since this morning's build (2026-11-22, 07:10)

A newer Windows build is in the same folder. It is this morning's newest build (the coach work plus
the note-detection work, its switches off) with a handful of small fixes. Nothing you have already
tested changes shape; you can keep testing the morning build and move over when it suits you.

- Windows: **`Yames_1.3.0-local.2611220704_arm64-setup_45f23f0d.exe`**
  (SHA-256 `1F0D503806E541C85B05F2E2F46749AC6CC8F489D53D665030FF504347B9364E`; built and never
  started, like the others)
- Android: **`Yames_1.3.0-beta.16_arm64_ddfd4cdc5d.apk`**
  (SHA-256 `91f30c93c588499f3d6e210d89ec4cc4876bb0864f8155265332862ade09da63`; the relay's build
  from the same code, same test key, so it installs over the beta on your phone; never installed
  by anyone)

What changed, and what to re-check (each is a minute):
- **Ivory theme: the text on the soft (tonal) buttons is a shade darker.** The wizard's "Skip,
  I'll set this up later" was just under the contrast line in Ivory. Look at it once in Ivory.
- **"What do you play?"** (Today, Settings → Coach): answer it, then pick the same instrument in
  Settings → Devices: the question's "Undo" is gone, so it can no longer undo a choice you made in
  Settings.
- **Paths: the "A Path to try next" card is as wide as the Paths under it** (it stopped 34 px short
  in a window about 1160 wide).
- **"Hear it" then Play pressed twice quickly with count-in on:** nothing starts and stops by itself
  any more (a brief blip before).
- **"Remove from today" on the finisher's row:** if saving ever takes long, Start comes back after
  5 seconds instead of staying held until a restart; the receipt and Undo still appear when the save
  lands. (Hard to provoke by hand.)
- **A model loaded right after "Off"** in the instant a Take ends could fail once ("could not load";
  the next try worked). That window is closed. (Hard to provoke by hand.)
- Not visible: a progress milestone is not said a second time after an update; a hidden Undo for the
  finisher stays hidden.

How it was checked: on this exact code the Windows PC ran the type check, 53,304 unit tests, the
build, 1,308 Rust tests and the whole screen-layout suite (1,592 scenes; the one that failed was a
test's own mistake, since corrected and re-run there); the DGX ran the same plus the detection
bench ("0 worse, 0 better", switches off).

New under "Built but switched off" (nothing to do, two things to decide when you like):
- **General advice from entries we wrote** (your decision 1, option B) is built on a branch and off:
  83 answers a teacher would give (76 of them in fifteen languages), never about your playing, each
  shown under the question it answers ("How to practise chord changes"). Measured once on questions
  nobody had seen (updated 09:00): **it puts the right answer first for 82 to 89 questions in 100**,
  another 8 get a neighbouring answer under its own heading, the rest "nothing for that". **Its weak
  side is questions it should not answer:** of 80 fresh ones (tuning, set-up, pain, gear, your own
  numbers, commands, and 20 that have nothing to do with guitar) 14 still got a card: 8 of the
  unrelated ones ("how do I pass my exams" under a practice heading: plainly beside the point), a
  few pitch and buzz symptoms, and one we count as misleading (a buzz on one string answered with
  where to put the fingertip). Matching on words cannot do better than that; with a model loaded,
  the model could be asked "does this entry answer the question?" first. Your call: merge it (still
  off); and switch it on as it is, only with a model's check, or not yet.
- **The small "router" model** (your decision 2): the newest one (1.7B) picks the right thing 92
  times in 100 with under 2 wrong actions in 100 when asked alone, in ten languages; in the app's
  order (rules first) it passes in English, German, French and Simplified Chinese. Offer it in those
  four, or wait? Numbers in `plans/coach/STATUS.md`, last lines.

---

All files are in `C:\Users\delgado\Desktop\yames-test\`. There are two pairs; use the first.

**Use these (the coach work plus the note-detection work, its switches off):**
- Windows: **`Yames_1.3.0-local.2611220139_arm64-setup_0a831f20.exe`**
  (SHA-256 `8A358A98643FB656432788AF84B0FF831FF7EFAB21F900ACB5EEFBDE1DC1C05C`)
- Android: **`Yames_1.3.0-beta.15_arm64_0a831f202d.apk`**
  (SHA-256 `311036ef16140441b08ea1a6920ff6fa32b3273ea7b934ebdef322cd265e5fa5`)
- Built by the relay from `revamp` at 0a831f20: everything in this checklist, plus the two
  note-detection branches with every model switch off. On that exact code the Windows PC ran
  the type check, 53,283 unit tests, the build and 1,307 Rust tests, all passing; the relay's
  detection bench reads "0 worse, 0 better" with the switches off. The full screen-layout
  suite and the click probe ran on the pair below, not on this one (the screens' code is the
  same but for six lines).

**The fallback (the coach work alone; what every line below was checked against):**
- Windows: `Yames_1.3.0-local.2611220039_arm64-setup_4aaf846b.exe`
  (SHA-256 `EE699E66108F33B59FAD404BDD2EDF71A1F373105D1A6D5B8050FF59F2A9F5B0`)
- Android: `Yames_1.3.0-beta.14_arm64_f33b814cba.apk`
  (SHA-256 `d9ffbfcc0fdb8b381ae4955f7a2e4d868342c2f322432582f348b3992569e741`)
- Use it if the newest misbehaves, and say what misbehaved: the difference is the detection code.

How to install, either pair:
- Windows: run the installer. SmartScreen: "More info" → "Run anyway". It is the same app with
  a newer version stamp, so it should install over the older test build and find your settings
  (not tried: nobody has run it). Every installer was built and never started: you are the
  first to open it. Nothing on this PC was changed besides the files in that folder.
- Android: same test key as the beta.11 on your phone, so it installs over it. Never installed
  by anyone.
- On the phone the coach is rule-made only: no model runs there (the selector's model rows
  should read "Not on this device"). Check the labelled "Ask" button in the header, a chip and
  a typed command in the sheet it opens, and Today's "What do you play?" (section 2).
  Section 5 is for the PC only. (These phone lines were not checked against a phone build.)

Ignore the other files in that folder: `…2611200616…9970a23e.exe` and `…beta.11…9970a23e.apk`
(from before any coach work), `…2611212139…d050bd9f.exe`, `…2611212227…8a84c0c2.exe`,
`…2611220009…fb12b568.exe` and `…beta.13…539a640b8c.apk` (last night's rehearsals and the first
delivery). The four files of the optional note-model kit are described near the end.

**NEW** = new since the last detailed report (delivery 2d). **NEW tonight** = your three answers of last night.

## Decisions for you

1. **General advice written by a model stays off.** A word filter can stop a sentence that *says*
   something about you, but not one that *implies* it through an instruction. Real lines from the
   readers who tried to break it:
   - "Stop rushing the changes" (now refused: "Stop" was taken off the allowed openers)
   - "Avoid dragging behind the beat again." (now refused: "again")
   - "Avoid rushing the changes" (still allowed: harmless advice, or a hint that you rush)
   **A third fresh reader tried last night: 119 of their 150 rule-breaking lines were shown, 68
   of them serious.** What gets through is a claim tucked behind "since" or into a noun:
   "Slow down, since the changes pull ahead of the beat." / "Relax the stiff picking hand before
   the next change." / "Relax, since the timing is in fine shape." It also let through set-up
   and body advice ("Adjust the saddle…", "Stretch the forearm…"). The reader's judgement: a
   word filter cannot close the first two without refusing good advice too.
   Your choice:
   - **A.** Keep working on a filter for the Studio model's own words. After three readers we do
     not believe a filter gets there; it would need a different kind of check (a second model
     judging each sentence), and about one answer in ten reads muddled or wrong to a teacher anyway.
   - **B.** Answer "advice" from a set of entries we write and proof-read ourselves, found the way
     help answers are found. Costs: writing and checking the entries (a few evenings); never says
     anything we did not write; no model needed. **This is what we recommend.**
2. **The small "router" model next to Standard or Studio** (the router picks what to do, Studio
   writes the words). Today only one model is loaded at a time. Nothing to decide yet: no
   trained router has passed the test (numbers under "Built but switched off"). If one does,
   you get what loading it beside Standard and beside Studio costs (memory, load time, the
   click) before anything is switched on.
3. **Which model hears your notes** (from the relay's note-detection work, not the coach's;
   see "Try the candidate note model" near the end). Keep the shipped one (Basic Pitch) as the
   default? The relay recommends yes. And: should real recordings of dead and muted strings be
   made to settle it?
4. **A rest that ends at a minute.** A plateau card can say "Rest it till Monday 4:49 AM", because
   a rested passage comes back 48 hours after its last Take. Should a rest end on a day ("till
   Monday")? That changes the planner's rule, so it waits for your word.
5. Nothing else is open from the earlier reports: your answers of Saturday night settled the
   instrument question, the wizard's first step and the finisher's Remove.

## Before you start (2 minutes)

- On a fresh install the wizard opens by itself. Your old settings will likely still be there, so
  open it by hand: Settings → General → "Run setup again" → "Open".
- The instrument question on Today and in Settings shows only while **no instrument was ever
  picked**. If you once chose one (wizard or Settings → Devices), you will not see it: test it on
  a fresh install, or skip those lines.
- On Today it also needs the practice reminder: Settings → Coach → "Practice reminder" → "On",
  today ticked, a time already past, and nothing practised today (a Take, a tool run with Listen
  or a song attempt all count as practice).
- Nothing listens unless you say so: grading is "Ask me" until you choose (Settings → Practice →
  "Grade my playing": "Grade me" / "Just play" / "Ask me"). Listen on the tools is off until pressed.
- For section 5 download **Standard (Qwen3 4B, 2.5 GB, needs 8 GB of RAM)**. Studio (Qwen3 8B,
  5 GB, needs 16 GB) is optional. Ask the coach → the "Coach model: …" button at the foot →
  "Download". Off needs no download. Both run on the GPU, else on the CPU (slower).

## Walk-through

### 1. The wizard

- **NEW tonight** Press "Set me up (about two minutes)" → "What do you play?" with three cards:
  "Electric Guitar", "Acoustic Guitar", "Bass" (**NEW**: Bass). **None is checked** (if you have
  never picked one; a real earlier pick shows checked).
- **NEW tonight** Opened with the mouse, no card shows a focus ring. Tab → the first card gets
  the ring, still not checked; Space checks it.
- **NEW tonight** Press "Next" with nothing checked → it moves on. Nothing on screen calls it a
  choice (it keeps electric guitar as the fallback, not as your pick).
- Grading step: "Should Yames listen to your playing and grade it?" Neither answer is chosen;
  "Next" waits for "Yes, grade my playing" or "No, just the click and the visuals".
- "Practice coach" step: "Off", "Standard model", "Studio model". Off says "No download. The
  coach answers from your Takes and Paths."
- **NEW tonight** Under the model tiers the step now says what a model really adds: "With a
  model, the tools' note when a Listen run stops and the summary when Listen goes off may be in
  the model's own words, and in English so may the tips while you play. A Session's notes and
  Ask's answers stay the app's own, and everything measured comes from the app either way."

### 2. Today

- Above "Today": "Your first session"; after a gap "Last Session: 3 days ago"; otherwise the day of
  the week ("SUNDAY"). Beside the plan, one sentence
  from your stored Takes, e.g. "Your first Session finds where you start. Nothing to prepare."
- With the reminder set (see above): "Your reminder: practice at 7:00 PM."
- **NEW tonight** Under it: "What do you play?" with "Electric Guitar", "Acoustic Guitar", "Bass"
  and a quieter "Not now".
- **NEW tonight** Press "Acoustic Guitar" → "Saved: acoustic guitar. The tools now listen for an
  acoustic guitar and Session demos play one; your reminder and the coach name it." and "Undo".
  The reminder line now says "guitar". Press "Undo" → the question is back.
- **NEW tonight** Press "Bass" → "Saved: bass. The tools listen for a bass; …" with "Undo".
- **NEW** Press "Not now" → "Not asked here for seven days, then once more. Settings → Practice
  Coach → Practice reminder asks it too." with "Undo".
- The plan: "What's in it, and why", one row per part, each with "Swap". Press "Swap" → "Swap it
  for" with "Harder", "Something different", "Another style".
- **NEW tonight** If you added exercises of your own to today (Paths → "My exercises" → "Add to today"; that section shows once you have made one)
  and they took the place of a review that was due: "1 review due today made room for the
  exercises you added. It stays due." Right after launch, while those exercises are still
  being built, Start waits: "The exercises you added for today are still being built. You can
  start once they're ready." (a few seconds at most).
- **NEW** After "Make this my finisher" on Jam (section 8), choose 20 minutes → the last row is
  your jam, "Finisher · not graded", "… the jam you chose to finish on today."
  At 5 to 15 minutes instead: "…, today's finisher, comes at 20 minutes: choose 20 to play it."
- **NEW tonight** On that row press "Remove from today" → the row goes; under the plan "Removed
  (your jam) from today's Session. The jam itself is kept." with "Undo" for 10 seconds.
  "Undo" → "Today's finisher is back as it was." At 5 to 15 minutes "Remove from today" sits
  beside the line that says the finisher comes at 20 minutes.

### 3. A Path Step and its Session

- Paths → a Path → "Start · Step 1" (or "Continue · Step N") → the Step page, "Play this".
- Play a graded Take → the coach's note under it: "Pass mark met" or "Pass mark not met", then
  where it slipped, e.g. "Bar 3 of the tune slipped on 2 of 4 rounds."
- When the note names a bar: press "Hear bar 3: yours, then the demo" → your bar plays, then the
  demo's ("Yours: bar 3 · Stop", then "Demo: bar 3 · Stop").
- Below the pass mark: "Go again" at the same tempo. A pass climbs: "Go again, up to 84 BPM".
- Slip at the same place three times at one tempo → "Same place three times. Leave it for today;
  it is usually better tomorrow." and the button becomes "Move on".
- When a Take named a bar: press "Loop bar 3" → "Loop · not graded"; "Stop the loop" ends it.
- **NEW** The loop now works on an exercise you made yourself (My exercises), not only on a
  Path's.
- The words are always "pass mark", never "bar" for the target.
- End of the Session: "Session done", "Did today's grades feel fair?", "Next session, … min".

### 4. Ask, with the selector on Off

- Press "Ask the coach" (bottom of the left rail) → "What do you want to know?" and up to four
  buttons for this screen. During a Take it says "Ask opens after this Take".
- Ask on the Metronome: press the button "Slower" → it changes at once: "Tempo 120 → … BPM"
  with "Undo" (10 s). Type "slower" instead → an offer: "Tempo 120 → 115 BPM" with "Set the
  tempo" and "Not now". "Not now" → "Not now: nothing was changed."
- On Today type "open paths" → Paths opens; "Opened Paths" with "Back to Today" (the button
  names the screen you typed on).
- In a Session between Takes type "loop bars 3 to 4" → "Loop bars 3 to 4 at … BPM, until you stop
  it" with "Loop it".
- After a graded Take type "where did I slip" → a card from your Take, marked "Measured: the app
  read this off your own Takes."
- Type "what is a loop?" → "A loop plays a bar or two of the Exercise round and round, slowly,
  until you stop it. Nothing in a loop is graded or kept."
- Type "no grading please" → "That one is yours. The coach never changes whether you're
  graded. It's in Settings, and the session bar asks when you start." and "Show me in Settings".
- **NEW** Type "play some music" → no exercise starts: "Nothing in your Takes, your Paths or the
  app's help answers that."
- **NEW** On Today or Paths type "make me an a minor pentatonic exercise" → a preview with a small
  neck, "Add it" and a row of buttons starting with "Hear it". Press "Hear it" → it plays once and
  the button reads "Stop"; press it to stop. "Add it" → "Added … to My exercises." with "Undo".
- **NEW** On Jam with a saved jam open, press "Make this my finisher" in Ask → "Make … today's
  finisher: …" with the button "Make this my finisher" (**NEW tonight**: it read "Go"). Press it
  → "… is today's finisher: …" with Undo.
- **NEW tonight** On a Path's Step page type "play (an exercise's name)" → while the offer is
  open in Ask, that exercise's row on the Step page wears an amber edge; "Not now" removes it.
  (Type a title that only one of your Paths uses; otherwise you get "Which one?" and no mark.)

### 5. Ask, with a model

- The button at the foot of Ask reads "Off" ("Coach model: Off, off" is only its name for a screen reader). Open it → Standard's row says
  "Not downloaded" → "Download" → "Downloading", then "Checking the download". Choose it →
  "Loading…" (or "Loads when the app is idle, never during a Take"), then "Loaded and ready".
- **What a model changes in Ask today: almost nothing.** Typed lines go through the same rules,
  cards and help as on Off; the box's hint becomes "Ask about this screen, your Takes or your Paths".
- **NEW** A line the app does not know, e.g. "how do I get better at alternate picking?" → "I have
  no ready answer for that from your Takes or your Paths." The old free chat with the model is
  gone; no advice in the model's words.
- While it is still loading → "The model is still getting ready. Ask again in a moment."
- Where the model does write: in the tools with Listen on (Metronome, Drill, Jam), the note when
  a run stops and the summary when you turn Listen off, and in English the tips while you play.
  A Path Session's notes and end screen are always the app's own.
- An English question about pain, with a model loaded → "Stop, rest, and see someone who can
  look at it."

### 6. Listen on the tools (Metronome, Setlist, Drill, Jam)

- Tools → Metronome → press "Listen" in the bar at the bottom → it reads "Listening"; a coach
  line appears under the stage.
- While the app has matched only a few of your notes, a tip may say "Only a few of your
  notes have matched the click so far. Keep playing." (it no longer blames noise, the microphone
  or the pedal). It comes once per run and only after half a minute of poor matching.
- Turn "Listen" off → "Session score … · …" and "Open Tool runs in Progress".

### 7. Songs

- Songs has no Listen switch. Play a passage with your input on and stop → "How that went",
  with "Go again". Nothing from the coach while a song plays.

### 8. Jam

- **NEW** Open a saved jam, band stopped → "Make this my finisher" at the end of the coach row.
  Press it → "(your jam) is today's finisher: the last part of your Session, not graded."
  with "Undo" (10 s). Then the row shows "Today's finisher".
- **NEW** At under 20 minutes on Today the receipt says so: "… Today is 10 minutes, and a
  finisher comes at 20: choose 20 minutes to play it."
- Stop line: with "Listen" on, input on, the timeline's "Chord names" **off**, play 20 s
  of chords and stop → "The chords the app heard most in your playing: … The chart has …."

### 9. Progress

- Progress (left rail) → "Everything here was measured from your playing: notes heard, timing
  evenness, clean tempo."
- **NEW** The weekly look-back card "Your week · … to …" shows **once** per week, then never
  again. It only exists for last calendar week if you played 3 or more Sessions in it.
- A milestone card ("From your Session on (date)") is said once, and stays said after a restart.
- "Hide" on a card → "Hidden for seven days. Settings → Practice Coach → Suggestions turns these off."
- After a graded Take answer "Was this grade fair?" with "No" → "Thanks: kept as not fair. Tap Yes
  to change it." That Take is left out of clean tempo.

### 10. The Notebook

- Ask the coach → tab "Notebook" → "What I've noticed" and "What you're working toward".
- With fewer than five Takes: "I need five Takes before I say anything here. Takes so far: …"
- "Add a goal" → "What are you working toward?" with "A song", "A tempo", … and "Save".
- A noticed line → "Leave out" → "Left out for 30 days. Every Take is kept." and "Undo".

### 11. Settings → Coach

- Settings → "Practice Coach". "Suggestions": "On" / "Only when I ask".
- "Practice reminder": "Off" / "On"; On shows the time and seven day buttons.
- **NEW tonight** With the reminder On and no instrument ever picked: "What do you play?" with
  "Electric Guitar", "Acoustic Guitar", "Bass", and **no "Not now"** here. A press → the same
  receipt as on Today, with "Undo".
- "Coach model": "Off" / "Standard" / "Studio"; one not on disk opens "Download AI Model".
- Once downloaded: "Standard · Qwen3 4B · 2.5 GB" with its own "Remove"; "Remove models and
  voices" removes all. Once Standard is loaded (on a GPU) a line reads "Tips and reports both
  use the AI" (**NEW tonight**: it said "chat", and Ask no longer has a free chat).

## Built but switched off (so you do not look for it)

- **The router** (a small trained model that would only pick Ask's action). The app can load
  it, but it is not offered: no row in the selector, no download. No trained one has passed the
  test yet. The test: 375 requests it never saw, in fifteen languages, the app's rules first and
  then the model; to ship it must pick the right action 90% of the time with under 2% wrong
  actions, in each language.
  All on the fixed prompt, measured last night:
  - Standard as it is: 73.9% right, 12.1% wrong actions, 1.5 s.
  - Studio as it is: 84.5% right, 20.6% wrong actions, 1.8 s.
  - **The trained router: 83.5% right, 3.0% wrong actions, 0.25 s.** It makes a quarter of
    Standard's wrong moves and a seventh of Studio's, and answers six times faster, but it
    misses the bar overall. Two languages pass on their own: English and Simplified Chinese.
  - A larger router (1.7B) is still training; its score comes later.
  So nothing is offered yet. A question this raises for later, not for this morning: offer the
  router in the languages that pass (it would be English and Simplified Chinese), or wait for
  one that passes everywhere.
- **General advice in a model's words**: off for Standard and Studio (decision 1 above). Ask
  says "I have no ready answer for that from your Takes or your Paths." instead.
- **A model choosing Ask's action from free text**: off in every language. Typed lines are read by
  the app's own rules, with or without a model.

## Known limits

- Typed changes ("slower", "loop bars 3 to 4") are offers with one button; only the chips act
  at once. Typed commands work in every app language; typed questions are matched in English
  only (other languages get the chips and a search over your Paths).
- "Hear it" works only on Today, Paths and Progress, one at a time, and not while anything plays.
- If you press Play twice fast while a "Hear it" preview is still loading, a short click can
  still come through (Metronome, where Play arms a count-in).
- Jam's stop line is never said with "Chord names" on (the default).
- "Only when I ask" does not hide the instrument question; in Settings it needs the reminder On.
- With "Remove from today", that row's minutes sit a little left of the other rows'.
- Without a usable GPU the model is too slow for tips while you play: Settings then says "Tips:
  instant templates · Reports and chat: AI".
- On this Windows PC five of about 1,600 automatic screen checks fail that pass on Linux. All
  five failed before last night's work too. The only one you might see: in the Ivory theme the
  wizard's "Skip, I'll set this up later" is a shade too faint (contrast 4.44, should be 4.5).
  The others are a Russian phone-width wrap, a hidden screen-reader line, and two frame-timing
  checks (a seek while a song plays, the 3D neck's pluck).

## Left on a branch

Nothing of the app. Everything finished last night is in this build. Only the router's score
tables are still being written (they are numbers, not code).

## Try the candidate note model (optional, Windows only)

This part is the relay's note-detection work. Its numbers are the relay's; the readers who
checked this checklist did not check them.

- In the test folder: `Yames-candidate-note-model.cmd`, `n1i-s2-final.nnef.tar`, `t1k.nnef.tar`,
  `ML-KIT-READ-ME.txt`. The launcher starts the installed app with the candidate note model
  switched on. It needs the newest installer (0a831f20) or later. It has never been run on
  this PC.
- Quit Yames first, then run the launcher. Nothing on screen says which model is running.
- What to expect with it: chords are confirmed much more often (on the bench, chord tones 57%
  to 93%), and wrong notes are counted as right less often (1.0% to 0.4%). But a muted or dead
  string inside a chord gets credit about 2 times in 3 when the same note rings an octave away
  (the shipped model: about 1 in 13). That is why the recommendation is not to make it the
  default.
- Android cannot be switched. The technique model shows nothing on screen yet.

## Footnote: running from the bundle instead

`coach` is also in `/tmp/yames-coach-out.bundle` on the DGX: `git clone yames-coach-out.bundle
yames -b coach`, `npm install`, `npm run tauri dev` (picks the model feature itself; uses your real settings).
