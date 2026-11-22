# Test this build (Sunday 2026-11-22)

Installer: <INSTALLER FILE> (in C:\Users\delgado\Desktop\yames-test\), built from `coach` at <SHA>.
<HOW TO INSTALL: run it; SmartScreen: "More info" → "Run anyway">
<WHICH OLDER FILES IN THAT FOLDER TO IGNORE>

**NEW** = new since the last detailed report (delivery 2d). **NEW tonight** = your three answers of last night.

## Decisions for you

1. **General advice written by a model stays off.** A word filter can stop a sentence that *says*
   something about you, but not one that *implies* it through an instruction. Real lines from the
   readers who tried to break it:
   - "Stop rushing the changes" (now refused: "Stop" was taken off the allowed openers)
   - "Avoid dragging behind the beat again." (now refused: "again")
   - "Avoid rushing the changes" (still allowed: harmless advice, or a hint that you rush)

   Your choice:
   - **A.** Accept that leftover kind of line for the Studio model only, after a third fresh reader
     tries to break it. Costs: one more reading round, then the Studio model's own words; about one
     answer in ten reads muddled or wrong to a teacher, labelled "General advice".
   - **B.** Answer "advice" from a set of entries we write and proof-read ourselves, found the way
     help answers are found. Costs: writing and checking the entries (a few evenings); never says
     anything we did not write; no model needed.
2. **The small "router" model next to Standard or Studio** (the router picks what to do, Studio
   writes the words). Today only one model is loaded at a time. <ROUTER NUMBERS>
3. Nothing else is open from the last two reports: your answers of last night settled the
   instrument question, the wizard's first step and the finisher's Remove.

## Before you start (2 minutes)

- On a fresh install the wizard opens by itself. Your old settings will likely still be there, so
  open it by hand: Settings → General → "Run setup again" → "Open".
- The instrument question on Today and in Settings shows only while **no instrument was ever
  picked**. If you once chose one (wizard or Settings → Devices), you will not see it: test it on
  a fresh install, or skip those lines.
- On Today it also needs the practice reminder: Settings → Coach → "Practice reminder" → "On",
  today ticked, a time already past, and no Take saved today.
- Nothing listens unless you say so: grading is "Ask me" until you choose (Settings → Practice →
  "Grade my playing": "Grade me" / "Just play" / "Ask me"). Listen on the tools is off until pressed.
- For section 5 download **Standard (Qwen3 4B, 2.5 GB, needs 8 GB of RAM)**. Studio (Qwen3 8B,
  5 GB, needs 16 GB) is optional. Ask the coach → the "Coach model: …" button at the foot →
  "Download". Off needs no download.
- Standard and Studio run on the GPU when there is one, else on the CPU (slower).

## Walk-through

### 1. The wizard

- **NEW tonight** Press "Set me up (about two minutes)" → "What do you play?" with three cards:
  "Electric Guitar", "Acoustic Guitar", "Bass". **None is checked.**
- **NEW tonight** Opened with the mouse, no card shows a focus ring. Press Tab → the first card
  gets the ring, still not checked. Space checks it.
- **NEW tonight** Press "Next" with nothing checked → it moves on. Nothing on screen calls it a
  choice (it keeps electric guitar as the fallback, not as your pick).
- **NEW tonight** Run it again after pressing "Bass" → "Bass" is checked when you come back.
- **NEW** "Bass" is one of the three cards (it was two guitars before).
- Grading step: "Should Yames listen to your playing and grade it?" Neither answer is chosen;
  "Next" waits for "Yes, grade my playing" or "No, just the click and the visuals".
- "Practice coach" step: "Off", "Standard model", "Studio model". Off says "No download. The
  coach answers from your Takes and Paths."

### 2. Today

- The small line above "Today": "Your first session" or "Last Session: 3 days ago".
- Under it, one sentence from your stored Takes, e.g. "Your first Session finds where you start.
  Nothing to prepare."
- With the reminder set (see above): "Your reminder: practice at 7:00 PM."
- **NEW tonight** Under it: "What do you play?" with "Electric Guitar", "Acoustic Guitar", "Bass"
  and a quieter "Not now".
- **NEW tonight** Press "Acoustic Guitar" → "Saved: acoustic guitar. The tools now listen for an
  acoustic guitar and Session demos play one; your reminder and the coach name it." and "Undo".
  The reminder line now says "guitar". Press "Undo" → the question is back.
- **NEW tonight** Press "Bass" → "Saved: bass. The tools listen for a bass; …" with "Undo".
- **NEW** Press "Not now" → "Not asked here for seven days, then once more. Settings → Coach →
  Practice reminder asks it too." with "Undo".
- The plan: "What's in it, and why", one row per part, each with "Swap". Press "Swap" → "Swap it
  for" with "Harder", "Something different", "Another style".
- **NEW** After "Make this my finisher" on Jam (section 8), choose 20 minutes → the last row is
  your jam, "Finisher · not graded", "… the jam you chose to finish on today."
  At 5 to 15 minutes instead: "…, today's finisher, comes at 20 minutes: choose 20 to play it."
- **NEW tonight** (if merged: the orchestrator confirms) On that row press "Remove from today" →
  the row goes; under the plan "Removed Slow blues in A from today's Session. The jam itself is
  kept." with "Undo" for 10 seconds. "Undo" → "Today's finisher is back as it was."
- The weekly look-back is on Progress, not here (section 9).

### 3. A Path Step and its Session

- Paths → a Path → "Start · Step 1" (or "Continue · Step N") → the Step page with its Exercises
  and "Play this".
- Play a graded Take → the coach's note under it: "Pass mark met" or "Pass mark not met", then
  where it slipped, e.g. "Bar 3 of the tune slipped on 2 of 4 rounds."
- When the note names a bar: press "Hear bar 3: yours, then the demo" → your bar plays, then the
  demo's ("Yours: bar 3 · Stop", then "Demo: bar 3 · Stop").
- Below the pass mark the big button is "Go again" at the same tempo. A pass climbs: "Go again,
  up to 84 BPM".
- Slip at the same place three times at one tempo → "Same place three times. Leave it for today;
  it is usually better tomorrow." and the button becomes "Move on".
- When a Take named a bar: press "Loop bar 3" → "Loop · not graded", round and round; "Stop the
  loop" ends it. Then "In the loop, bar 3 of the tune landed on … rounds."
- **NEW** (if merged: the orchestrator confirms) The loop now works on an exercise you made
  yourself (My exercises), not only on a Path's.
- The words are always "pass mark", never "bar" for the target.
- End of the Session: "Session done", "Did today's grades feel fair?", "Next session, … min".

### 4. Ask, with the selector on Off

- Press "Ask the coach" (bottom of the left rail) → "What do you want to know?" and up to four
  buttons for this screen. During a Take it says "Ask opens after this Take".
- On the Metronome press "Slower" → it changes at once: "Tempo 120 → … BPM" with "Undo" (10 s).
- Type "slower" instead → an offer, not a change: "Slower: 120 → … BPM" with "Set the tempo" and
  "Not now". "Not now" → "Not now: nothing was changed."
- Type "open paths" → Paths opens; "Opened Paths" with "Back to Today".
- In a Session between Takes type "loop bars 3 to 4" → "Loop bars 3 to 4 at … BPM, until you stop
  it" with "Loop it".
- After a graded Take type "where did I slip" → a card from your Take, marked "Measured: the app
  read this off your own Takes."
- Type "what is a loop?" → "A loop plays a bar or two of the Exercise round and round, slowly,
  until you stop it. Nothing in a loop is graded or kept."
- **NEW** Type "no grading please" → "That one is yours. The coach never changes whether you're
  graded. It's in Settings, and the session bar asks when you start." and "Show me in Settings".
- **NEW** Type "play some music" → no exercise starts: "Nothing in your Takes, your Paths or the
  app's help answers that."
- **NEW** On Today or Paths type "make me an a minor pentatonic exercise" → a preview with a small
  neck, "Add it" and a row of buttons starting with "Hear it". Press "Hear it" → it plays once and
  the button reads "Stop"; press it to stop. "Add it" → "Added … to My exercises." with "Undo".
- **NEW** On Jam with a saved jam open, press "Make this my finisher" in Ask → "Make … today's
  finisher: …" with a button "Go". Press "Go" → "… is today's finisher: …" with Undo.

### 5. Ask, with a model

- The button at the foot of Ask: "Coach model: Standard, not downloaded". Open it → "Download" →
  "Downloading", then "Checking the download". Choose it → "Loading…" (or "Loads when the app is
  idle, never during a Take"), then "Loaded and ready".
- **What a model changes in Ask today: almost nothing.** Typed lines go through the same rules,
  cards and help as on Off. The box's hint becomes "Ask about this screen, your Takes or your
  Paths".
- **NEW** A line the app does not know, e.g. "how do I get better at alternate picking?" → "I have
  no ready answer for that from your Takes or your Paths." No advice in the model's words.
- **NEW** While the model is still loading → "The model is still getting ready. Ask again in a
  moment."
- Where the model does write: the note after a Take and the summary after a Session may be in
  its own words (and, in English, tips while you play).

### 6. Listen on the tools (Metronome, Setlist, Drill, Jam)

### 7. Songs

### 8. Jam

### 9. Progress

### 10. The Notebook

### 11. Settings → Coach

## Built but switched off (so you do not look for it)

## Known limits

## Left on a branch

<FILLED BY THE ORCHESTRATOR>

## Footnote: running from the bundle instead
