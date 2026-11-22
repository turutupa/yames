# How the coach behaves — a draft for the owner to react to

> **Status:** Draft, 2026-09-20. Written by the orchestrator on the owner's
> instruction ("follow your gut feeling given all the context we already
> have"). Nothing here is decided until the owner says so; every entry
> carries a proposed default so that reacting is one line each.
> **Relations:** `SONGS.md` S0.6 (the verdict ships with Songs), S0.8 (this
> is the other half of coach work), `LEARNING_PATHS_DECISIONS.md` group E,
> `ROADMAP.md` §1 principles 2 and 3.
> **Superseded in most of its entries by the coach build (2026-11).** The
> design is `/home/dgx-delgado/yames-coach-design-out/DESIGN.md` (outside the
> repo; the owner's decisions on it are in `plans/tasks/coach/BRIEF.md`).
> Each section below carries a one-line pointer to what replaced it; what
> the build made is in section F, "The coach as built (2026-11)". The
> entries are kept as they were written.

Status key: **decided** · **open** · **deferred**

---

## 0. What a good teacher does, and the coach does not yet

The owner's north star: a teacher a player logs in to, because guidance is
what most players are missing. A good teacher does five things in a
lesson. They **remember** where you were last week. They **choose** what
today is for. They **stay out of the way** while you play. They **say one
thing** when you stop — the thing that matters most — and show you what to
do about it. And they **notice progress** you cannot hear yourself.

Today's coach talks during play, about timing against the click, from a
feed beside the metronome. It has no plan, no memory a player can see, and
nothing to say about what was played. The technical wave gives it ears,
a score and a memory. This document is about manners.

## A. The shape of a session

> **Superseded (2026-11):** A1's card is gone (deleted in leg c2a2); the coach
> is one voice in the page and one Ask panel (DESIGN 3; `CoachLine.tsx`,
> `CoachNote.tsx`, `AskPanel.tsx`). A2 is Today's line (`src/coach/todayLine.ts`),
> A3 the one order during a Take (`TakeOrder` in `CoachLine.tsx`), A4 and A5
> the note after a Take with its chips (`CoachNote.tsx`, DESIGN 4). See F.

- **A1 — The coach is a person in the room, not a panel.** *open.* One
  voice, one place, in every mode: the same coach greets you in Metronome,
  Drill, Jam and Songs, and knows what you did in the others.
  Proposed default: the coach card stays where it is and becomes
  mode-aware; no separate "coach mode".
- **A2 — Arrival.** *open.* What you see when you open the app.
  Proposed default: one line from memory and one suggestion, never a
  dashboard: "Yesterday bars 17–24 got to 85 %. Pick it up there?" with a
  single button that loads exactly that. Dismissed by just doing
  something else. Silent if there is nothing worth saying.
- **A3 — While you play, the coach is quiet.** *open.* A teacher who talks
  over your playing is a bad teacher, and speech during a take ruins the
  take.
  Proposed default: in Songs and Jam, nothing spoken and nothing that
  moves in the feed while the transport runs; the only live feedback is
  the notes lighting on the tab (`SONGS.md` A7). Metronome and Drill keep
  today's live tips, because there the exercise is the conversation. A
  footswitch "how am I doing?" is the one way to ask mid-pass.
- **A4 — When you stop: one thing.** *open.* The verdict.
  Proposed default: the single most useful finding, in a sentence a
  teacher would say, with the fix as a button. Everything else is there if
  you open it, never pushed. Ranking rule, in order: a passage you
  consistently miss (same bars, several passes) → a tendency (rushing
  sixteenths, late after position shifts) → a tempo ceiling → praise that
  is specific ("the bend in bar 9 was dead on, three times") when nothing
  is wrong. Never generic praise; never more than one correction.
- **A5 — The fix is always an action.** *open.* Guidance nobody can act on
  is commentary.
  Proposed default: every correction resolves to something the app can set
  up in one tap or one footswitch press: loop these bars at this tempo,
  start a ramp from here, switch the click to eighths for this passage,
  come back to this tomorrow.
- **A6 — Leaving.** *open.* Proposed default: when a session ends, one
  line on what moved and what is due next time. It becomes tomorrow's A2.

## B. Voice and tone

> **Superseded (2026-11):** voice and register are DESIGN 2 (the coach states
> only measured facts; "couldn't tell" never blocks); B3 holds and is
> enforced in code (`src/coach/tools/run.ts`, the model names and the app
> resolves). See F.

- **B1 — Who is speaking.** *open.* Proposed default: a patient session
  player, not a cheerleader and not a drill sergeant. Plain musician's
  words, second person, present tense. Numbers when they help ("about a
  sixteenth early"), never a percentage as the headline.
- **B2 — Honesty about what it could not hear.** *open.* Chords are not
  checked for notes yet; a quiet hammer-on may go undetected.
  Proposed default: the coach says so once, where it matters ("I can't
  check the notes in chords yet, only their timing"), and never guesses.
- **B3 — Rules decide, the model narrates.** *decided* (roadmap principle
  3). Findings, rankings and fixes are computed. A model, when one is
  loaded, only rephrases and answers questions from those facts. With no
  model the coach is the same coach with plainer sentences.
- **B4 — Speech.** *open.* Proposed default: spoken only at boundaries
  (arrival, stop, leaving) and only if the player turned voice on; never
  over playing; always skippable by starting to play.

## C. Memory a player can see

> **Superseded (2026-11):** C1 is the Notebook (DESIGN 6;
> `src/containers/coach/Notebook.tsx`, Ask's second tab, and Settings →
> Coach's Notebook group); C2 is Today's plan; C3 is the milestones and the
> weekly look-back, each said once (`coach.milestones`, `coach.lookBacks`). See F.

- **C1 — The notebook.** *open.* A teacher's notes on you, readable by you.
  Proposed default: a short, dated list per song, exercise and tendency —
  "rushes sixteenths above 140", "bars 17–24 of <song>: 70 % → 85 % → 100 %
  over nine days" — that the coach reads from and the player can correct
  or delete. This is what makes it feel like someone who knows you, and it
  is also the trust view: nothing the coach believes is hidden.
- **C2 — Due today.** *open.* Proposed default: at most three things,
  chosen by spaced review and by what was left unfinished, each one tap to
  start. Never a backlog, never a streak to protect.
- **C3 — Progress you cannot hear.** *open.* Proposed default: the coach
  volunteers a before-and-after only when it is real and it is big
  ("a month ago this passage topped out at 96; today you held 120"), with
  the two takes side by side if both were recorded.

## D. Asking the coach things

> **Superseded (2026-11):** Ask (DESIGN 5, 13): chips, typed commands and
> free wording all reach one list of tools (`src/coach/tools/registry.ts`);
> D3's blocks are built (`src/coach/blocks/`); D2 is the model selector
> (owner, 2026-11-20). See F.

- **D1 — Chips before chat.** *open.* Proposed default: after a verdict,
  two or three tappable questions drawn from the facts at hand ("why do I
  rush there?", "what should I do tomorrow?", "show me that bar"). A text
  box exists but is not the front door. Every answer is grounded in
  computed facts, and says so when it has none.
- **D3 — The coach answers in components, not paragraphs.** *open; the
  owner's idea, 2026-09-20:* "a JSON renderer for generative UI … feed the
  AI the available components … guitar shapes, fretboards and what not."
  A teacher points at the neck; they do not describe it. So an answer is a
  short list of **blocks** from a fixed catalogue, as JSON, and one
  renderer draws them wherever the coach speaks (the card, the review, the
  arrival line):
  `text` · `fretboard` (scale or notes on the neck, a position
  highlighted) · `chordShape` · `tabExcerpt` (bars of the loaded score,
  coloured by how they were played) · `progress` (this passage over time)
  · `take` (play back these bars of that take) · `compare` (two takes side
  by side) · `action` (the A5 button: loop, ramp, load, remind).
  Three rules keep it honest:
  1. **Blocks carry references, never content.** `{ "type": "chordShape",
     "chord": "Am7", "shape": 2 }`, `{ "type": "tabExcerpt", "score": "…",
     "bars": [17, 20], "attempt": 412 }`. The theory code, the score and the
     store fill in the frets, the notes and the colours. A model never
     writes a fret number (roadmap principle 3); an unknown reference
     renders as nothing, not as a guess.
  2. **The output is constrained.** The catalogue is a JSON schema the
     model is held to (grammar-constrained locally, schema-constrained on a
     hosted model), so the renderer never sees a malformed answer and a
     bigger model only chooses better, never differently shaped.
  3. **The rules speak the same language.** The rule-computed verdict
     (`SONGS.md` S0.6) is emitted as the same blocks. One renderer, one
     catalogue, and the coach looks identical with no model loaded — the
     model only widens what can be asked.
  Proposed default: yes, and the review screen in the second Songs wave is
  the first thing built on it (`text` + `tabExcerpt` + `action`), which
  means the renderer and the catalogue exist before any model work starts.
  Most of the drawings already exist as components (chord diagrams and the
  neck in Jam's cheat sheet, the tab from Songs); they need a props shape a
  block can name.
- **D2 — The model, and who runs it.** *deferred* to the tier rewrite
  (`SONGS.md` S0.7): heavier local models are the direction, with an
  optional paid tier for players whose machine cannot run one. The
  behaviour in this document must not depend on which.

## E. What the first Songs release needs from this

Only A3, A4, A5 and B2: quiet while playing, one finding with its fix as a
button, and honesty about chords. Everything else can follow.

> **Superseded (2026-11):** the Songs review shows the coach's note with its
> evidence (`src/containers/songs/review/SongReview.tsx` renders `CoachNote`).

## F. The coach as built (2026-11)

What the `coach` branch does, read from its code on 2026-11-21 (head
689d58ce). The design it follows is DESIGN (outside the repo, see the head of
this file); the legs' notes are under `plans/coach/progress/`.

**Where it lives, per screen.** One glyph, one voice (`CoachLine.tsx`).
- *Today:* today's line (`src/coach/todayLine.ts`), the practice reminder's
  line, the instrument question, and today's plan.
- *A Session:* during a Take, one short order fixed before the count-in
  (`TakeOrder`) and nothing else; after it, the note (`CoachNote.tsx`,
  chosen by `SessionCoach.tsx`).
- *Paths:* the Path suggestion (`PathSuggestion.tsx`). *Progress:* one card
  per app run, a milestone, the weekly look-back or the plateau question
  (`CompanionCard.tsx`).
- *Metronome, Drill, Jam (desktop):* a line and a note under the stage
  (`ToolCoach.tsx`); on Jam, a line after a stop about what was heard.
- *Songs:* the review's note (`SongReview.tsx`).
- *Ask*, from every screen (the rail on a desktop, a labelled Ask button in
  the phone's header): a dock, a drawer or a phone sheet
  (`AskPanel.tsx`, `src/styles/ask.css`), not mounted during a Take, with
  the model selector at its foot (in the sheet's head on a phone).

**The answer chain** for a typed sentence (`src/containers/coach/askTyped.ts`):
the typed-command router first (`src/coach/ask/router.ts`: a tool call,
"Which one?", "that one is yours", or not a command); then the next answerer
(a tuning refusal, the fact cards, the help set, a search of the player's
Paths: leg c2cb); then the model, where it may choose for this language and
tier; otherwise a plain statement. With a model selected the router still runs
first: a command is never handed to a model to be described instead of done.

**With no model** (Off in the selector, or a build without one) the whole
rule-made coach works: lines, notes, chips, typed commands, cards, help,
search, the Notebook, the reminder.

**The model's languages: none in this build.** `MODEL_LANGS` in
`src/coach/ask/model.ts` is empty for Standard (Qwen3 4B) and Studio
(Qwen3 8B). A language goes on only at right tool 90% or more in the chain.
Measured stock on leg c3d2bt's prompt, no language met that for either model
(`evals/coach/results/2026-11-21-c3d2b-stock.md`, measured on the DGX with two
trainings sharing its GPU; `plans/coach/progress/c3d2bt.md` section 2): in the
chain the 4B chose the right tool on 72.3% of parts 1 and 2 with 11.3% wrong
actions, the 8B 84.3% with 20.8%.

**General advice (built, off).** A model can write prose in Ask, in English,
labelled general advice (leg c3c), held by a grammar and an allow-list guard
(`src/coach/ask/proseGrammar.ts`, `src/coach/proseGuard.ts`). It ships off for
every model: `PROSE_MODELS` in `model.ts` is false for both. Why: the
Standard model's advice read wrong too often to show; two fresh readers still
got rule-breaking lines past the guard; and no word guard can hold "no claim
about the player" against a claim an instruction implies. Turning Studio on
needs a third fresh reader and the owner's word on that residue
(`plans/coach/progress/c3ce.md`).

**The router (built, not offered).** The typed-command router above is rules
and ships on. A small trained model for Ask's choice step (a 0.6B router) has
its training data and harness in this branch (`src/coach/train/`,
`evals/coach/train/`); the app side that loads it is on branch `coach-c3d3a`,
not merged into `coach`, and ships dark even there (`ROUTER_OFFERED` false,
`ROUTER_LANGS` empty). Why: no candidate has reached the gate on the held-out
set (`evals/coach/results/2026-11-21-c3d2-selection.md`: the best in the chain
had right tool 81.4%), and nothing trained ships before it beats stock there
(owner, 2026-11-20).

**The Notebook** (`src/containers/coach/Notebook.tsx`, Ask's second tab):
"What I've noticed" (each tendency with its evidence and a Leave out, which
deletes nothing) and "What you're working toward" (the goal, set through a
tool with a receipt and Undo); built when the tab opens, never during a
Take. Settings → Coach's Notebook group (`CoachNotebookGroup.tsx`) brings a
left-out line back.

**The reminder** is in the app only: no notification, no new permission
(owner, 2026-11-20). When it is on, its day and time have come and the player
has not practised, Today says "Your reminder: guitar at 18:00." (the player's
instrument, or none named) (`src/coach/reminder.ts`).

**What is stored**, in the settings store, never SQLite (`src/coach/store.ts`;
the parity manifest `src/test/parity/manifest.json`): `coach.suggestions`,
`coach.cards`, `coach.goal`, `coach.suppressed`, `coach.reminder`,
`coach.milestones`, `coach.lookBacks`, and today's finisher under
`coach.finisher`. Every write is a player's press except two: a milestone and
a week's look-back are recorded once their card is on screen, so each is said
once (owner, 2026-11-21). The selected model is `coachBrainTier`.

**Added on 2026-11-21:**
- *The instrument question offers three answers* (leg inst3): "What do you
  play?" with Electric Guitar, Acoustic Guitar and Bass, one press each, a
  receipt that names what was pressed and Undo ("Not now" on Today); asked of a
  player who never chose an instrument, on Today (`TodayReminder.tsx`) and,
  while the reminder is on, under Settings → Coach's reminder row
  (`src/containers/coach/InstrumentAsk.tsx`, `src/instrumentChoice.ts`).
- *The wizard's first step starts with nothing checked* (leg wiz1): a card is
  checked only when it states a choice the player made; Next with nothing
  checked stores the fallback, not as a choice; opened by a mouse, no card
  wears the keyboard's focus ring
  (`src/containers/onboarding/steps/InstrumentStep.tsx`).
- *"Hear it"* (leg hear1): a made Exercise plays once, from the first chip
  of its preview in Ask or from a row of My exercises; offered only on Today,
  Paths and Progress with nothing sounding; one press stops it, and leaving
  the screen does; nothing stored or recorded, the microphone untouched
  (`src/containers/main-window/hooks/useExerciseHear.ts`,
  `src/containers/coach/HearItChip.tsx`).
- *The weekly look-back is shown once* (leg lb2): a week is recorded in
  `coach.lookBacks` when its card is really on screen; it stays for that app
  run, then never again.
- *"Remove from today" for today's finisher* (leg fin1): **on branch
  `coach-fin1`, in review, landing tonight; not on `coach` at 689d58ce.** A
  button on the finisher's row on Today; one press clears `coach.finisher`
  and the plan is the planner's own again; the receipt says "Removed {jam}
  from today's Session. The jam itself is kept." with Undo for 10 s; only
  while no Session runs; an app button, not a tool.
