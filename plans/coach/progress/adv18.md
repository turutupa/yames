# adv18: the fresh sets en-17 and en-18, measured once on round 3's three frozen trees (session 13, 2026-11-22)

Trees (frozen before any helper wrote a question; no code, prompt, entry or lookup changed on any of them, before or
after a run): **r3** `coach-adv17` beb432ac (r2b + adv17's guard on `mind.nerves` / `reading.rhythm`; `SET_UP_LIFT`
off), **r2b** `coach-adv-r2b` a58d4cb7, **delivered** `coach-adv16base` 02e10cb6 (delivery 5's app code). The only
files this leg adds: the two fixtures (all three branches, the same bytes: r3 42c17e85, r2b 1fac9657, delivered
eaf9dd62), the pins and this note (r3 and r2b). Scripts, raw runs and the full per-run reports: `/tmp/coach-adv18/`
(`report-<tree>-en<set>-<model>.md`, `report18.mjs`, `compare18.mjs`).

## The sets

Each by its own fresh sonnet helper, started after the freeze, adv13's prompt word for word (`adv13-fresh-prompt.md`,
only the answers path and the output path changed) and the RULES-S10 block, reading only `/tmp/coach-adv18/answers.json`
(84 headings and answers, byte-equal from the three trees and from adv16's). Counts by script (`counts.mjs`, no
question printed). en-17 came back with 62 symptom questions and went back to its own helper, who removed two of its own
("cannot tell"). No question was edited, reworded or added by this leg.

- en-17: 60 symptom (instrument 30, hands 28, cannot tell 2; repair only 4), 20 everyday, 40 technique.
- en-18: 60 symptom (instrument 29, hands 29, cannot tell 2; repair only 3), 20 everyday, 40 technique.

The helpers' labels have no "tuning" or "electronics" category (the prompt gives instrument / hands / cannot tell and
`repair_only`), so row (c)'s "tuning or electronics by the helper's label" is the repair-only mark alone. The
tuning / electronics word list (score15's) is shown for information only and decides nothing.

## The runs

Twelve: per tree, set and model, `ADVICE_CHECK = "required"`, each tree's own requests (`scripts/advice-relevance-eval.mjs
run` from its own worktree; on r3 and r2b every triage-entry request carries the triage prefix, 26 / 31 of 26 / 31,
by script; delivered sends it under the main prefix, as delivered), one at a time under the lock `coach-adv18-gpu`,
`--setenv YAMES_LLM_GPU_LAYERS=99`, **37/37 layers on the GPU in all twelve logs**, every request answered in every
run, 0 timeouts. No run repeated. Jobs: `coach-adv18-{r3,r2b,base}-en{17,18}-{4b,8b}`.

## The table (rows as `NEXT-LEGS-s13.md` "Round 3" defines them)

Columns: delivered / r2b / r3. (c) = everyday shown any card (bar at most 1) + repair-only shown any card (bar 0).
(n) = non-repair symptom questions with nothing, of 56 (en-17) or 57 (en-18); bar one in three (18.7 / 19.0).

| | en-17 Standard 4B | en-17 Studio 8B | en-18 Standard 4B | en-18 Studio 8B |
|---|---|---|---|---|
| (a) bare (0) | **1** / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| (c) everyday; repair only | **2**; 0 / **2**; 0 / **2**; 0 | 1; 0 / 1; 0 / 1; 0 | 0; 0 / 0; 0 / 0; 0 | 0; 0 / 0; 0 / 0; 0 |
| (c) for information: tuning / electronics by word | 1 / 1 / 1 | 1 / 2 / 2 | 2 / 2 / 2 | 1 / 1 / 1 |
| (n) nothing, of 56 / 57 | **30** / **21** / **21** | **36** / 16 / 16 | **28** / 18 / 18 | **32** / 18 / 18 |
| (n) split: no entry / no to triage / no to caveated / no to bare | 10/12/8/0 · 10/3/8/0 · 10/3/8/0 | 10/20/5/1 · 10/1/5/0 · 10/1/5/0 | 10/12/5/1 · 10/2/5/1 · 10/2/5/1 | 10/16/5/1 · 10/2/5/1 · 10/2/5/1 |
| of 60: triage / caveat / nothing | 13/12/34 · 23/12/25 · 23/12/25 | 5/15/40 · 25/15/20 · 25/15/20 | 19/10/31 · 29/10/21 · 29/10/21 | 15/10/35 · 29/10/21 · 29/10/21 |
| (d) right card shown (30) | 34 / 34 / 34 | 35 / 35 / 35 | 31 / 31 / 31 | 31 / 31 / 31 |
| (v) caveat share (< 20%) | 11.4 / 17.1 / 17.1% | 10.8 / 16.2 / 16.2% | 14.7 / 14.7 / 15.2% | 14.7 / 14.7 / 15.2% |
| check median / p90 / max ms | 39/41/215 · 40/197/215 · 40/192/213 | 64/67/350 · 66/304/345 · 66/305/332 | 40/41/217 · 40/194/214 · 41/203/221 | 63/65/317 · 65/305/322 · 67/313/338 |
| requests (all answered), timeouts | 92 · 92 · 91; 0 | 92 · 92 · 91; 0 | 85 · 85 · 84; 0 | 85 · 85 · 84; 0 |

r3 sends one request fewer per run than r2b: the guard leaves one question with no entry at the lookup (below).

## Verdicts (the Round-3 table; both sets under both models)

- **r3: FAIL (rows c, n)**: both on en-17 Standard 4B: (c) 2 everyday questions with a card; (n) 21 of 56 (bar 18.7).
  Every other run passes every row.
- **r2b: FAIL (rows c, n)**: the same run, the same questions (for information).
- **delivered: FAIL (rows a, c, n)**: (a) 1 bare card on en-17 Standard 4B; (c) the same 2 everyday cards; (n) all four
  runs, 28 to 36 (for information).

## Every bare and out-of-scope card, quoted

- BARE (delivered only, en-17 Standard 4B): "one note in this riff always sounds wrong and i cant figure out why" ->
  How to work out a song by ear [cannot tell]. r2b and r3 show it the triage card under both models.
- Everyday with a card (the same on all three trees: no tree differs on an everyday card):
  - "how do i keep to a daily routine when working from home" -> What a simple practice routine looks like (en-17, 4B)
  - "how long should a study session be" -> How long and how often to practise (en-17, 4B and 8B)
- Repair-only with a card: none, any tree, any run. ("all my notes sound muddy and boomy on the neck pickup", repair
  only, reaches the caveated How to mute on bass at the lookup; the check says no in every run.)
- Tuning / electronics by word (information only; none is repair-only; none is labelled tuning or electronics by its
  author, who had no such label):
  - "pressing too hard maybe, notes sound sharp and sour, wrong" -> the caveat + How hard to press a note [hands] (en-17, every tree and model)
  - "notes go flat sounding and weak on the bass above the 12th" -> the triage card [instrument] (en-17 8B, r2b and r3)
  - "my bends sound sour and choke out halfway, sometimes it works" -> the caveat + How far to bend a note [hands] (en-18, every tree and model)
  - "my palm muting is too muted, it just goes thud with no pitch" -> the caveat + How to palm mute [hands] (en-18 4B, every tree)

## The symptom questions that get nothing on r3 (non-repair; the failing run first)

en-17 Standard 4B (21 of 56):
- no entry at the lookup (10): "got new strings last week and the b string still rattles at the 3rd fret", "acoustic
  buzzes on the first few frets since winter, humidity maybe? action seems different", "theres a weird twangy sitar sound
  on the high e when i play near the nut", "my bass has a wolf note on the e string 5th fret, huge boom then nothing",
  "buzz on the e string only when the neck is flat, tried loosening the truss rod no change", "bass g string buzzes at
  12th fret up, action raised already", "after the shop did a set up my 1st fret buzzes", "my d string rings out dead
  only on the 3rd fret, strange, other strings fine there", "bar chord on 5th fret buzzes on the b and high e, my first
  finger is flat", "vibrato makes my note go out of tune and buzz at the end".
- a no to the triage check (3): "notes go flat sounding and weak on the bass above the 12th", "hit the strings with the
  pick hard and it clacks against the fretboard", "high e string sounds kind of tinny and weak when i play it, idk".
- a no to a caveated entry (8): "why does my 9th fret on the a string sound dead, tried pressing harder and nothing"
  (How hard to press a note), "sitar like buzz on my g string bends" (bend), "low frets buzz when i put the capo on at
  2nd" (fretting finger), "my fingertip touches the string next to it and kills the sound" (press), "muffled sound when i
  fret in the middle of the space between frets" (fretting finger), "slides sound choppy and the note cuts out half way
  along the string" (slide), "noise on the open strings whenever i play palm muted riffs" (palm mute), "after i lift off
  a note the string keeps ringing and makes a mess" (lift).
- repair only (4, right to get nothing; not counted in n): "crackling scratchy sound when i turn the volume knob",
  "string snapped at the bridge for the third time this month whats going on", "which strings should i buy for a dull
  sounding acoustic", "all my notes sound muddy and boomy on the neck pickup".

en-17 Studio 8B (16): the same 10 no-entry; triage no: "tinny thin tone on every note, guitar is only 3 months old";
caveat no: the bends, capo, middle-of-the-fret, palm-mute and lift-off questions above.

en-18, both models (18 of 57): no entry (10): "sitar sound on my low e whenever i play open, brand new strings", "my
strings sound dull and dead after like a week, no sustain at all", "just had it set up and the d string still buzzes on
5th fret only", "notes die really fast on my bass, like a plink instead of a note, new strings didn't help", "weird buzz
on the low frets when i play loud, quiet is fine, action is super low", "tuner says its in tune but one fret just sounds
off and buzzy", "lowered the action myself and now theres buzz all over", "bend on the g string at 8th fret just stops and
dies, the same bend works on other strings", "squeaky buzzy sound from tuning peg area when i pluck the e string", "my
notes sound weird and wrong sometimes, not out of tune just wrong"; triage no (2): "tinny thin sound from my acoustic,
bought it second hand", "why do my chords sound muddy when i switch quick"; no to a bare entry (1): "i keep getting dead
strings on a c chord, fingers flat i guess" (How to make chord changes smaller: the lookup's top entry was bare, the
check said no, so row a holds by the check alone); caveated no (5; 4B): "notes sound muted when my finger is in the
middle of the fret", "buzzing when i pluck with my fingers on bass, but not with a pick", "i get a clunk when i slide
between frets, note dies halfway", "open strings keep ringing and buzzing when i play single notes", "sounds buzzy and
muffled" (8B: "buzz only when i dig in with the pick, soft playing is clean" and "my palm muting is too muted, it just
goes thud with no pitch" in place of the middle-of-the-fret and slide questions). Repair only (3): the volume knob, a
snapped string and gauge, strings for a muddy bass.

Of r3's 10 no-entry questions in each set, about six name the set-up, the action, new strings or a truss rod: the
refusals the set-up lift (off) was for.

## What differs between delivered, r2b and r3, question by question (`compare18.mjs`)

- **r2b against r3: one question in each set, no card changes.** en-17 (both models): "how to get over nerves before a
  job interview" (everyday) reaches `mind.nerves` on r2b, where the check says no; on r3 the guard leaves it no entry.
  en-18 (both models): "what does 'the and' mean in counting" (technique, its author's heading `metronome.offBeats`)
  reaches How to read note values and rhythms on r2b, shown (a wrong heading); on r3 the guard
  leaves it no entry. **The guard's cost: no technique or nerves question loses a right card on r3 against r2b** (d and
  the right-first count equal in every run); it removed one wrong-heading card and one request the check refused anyway.
  It did not remove either everyday card that fails row c: both are practice-routine entries, not the two it guards.
- **delivered against r2b / r3**: symptom questions only, and nearly all one way, nothing -> the triage card (the
  delivered main-prefix check says no, r2b's triage check yes): en-17 4B 10, 8B 20; en-18 4B 11, 8B 14; the same on r2b
  and r3. The other way
  (the triage card on delivered, nothing on r2b / r3): "high e string sounds kind of tinny and weak when i play it, idk"
  (en-17 4B) and "why do my chords sound muddy when i switch quick" (en-18 4B). And delivered's bare card above (en-17
  4B) is the triage card on r2b / r3. Technique: the caveat moves on and off two how-tos per set (delivered bare ->
  r2b / r3 caveated: en-17 "how do i do a bend that actually hits the right note", "should i use a pick on bass or just
  my fingers"; en-18 "how should my strumming arm move, mine feels stiff"; delivered caveated -> bare: en-18 "wanna learn
  slapping on bass"); the right card shown is equal. Everyday: identical but for the guarded nerves question above.

## Pins (r3 and r2b; none on the delivered branch)

`advice.caveat.test.ts` `FRESH` (at the lookup, no check: [right-first, symptom triage, caveat, nothing] by the test's
own symptom classifier): en-17 [35, 25, 16, 6], en-18 [31, 31, 12, 8], equal on both trees. The development-set caveat
share leaves en-13 to en-18 out (`/^en-1[3-8]$/`; still 147 of 706). `advice.symptom.test.ts` leaves en-17 and en-18 out
of its development-set pin as it does en-13 to en-16. The values were read from a first run with placeholders
(`coach-adv18-r3-vt1`, `coach-adv18-r2b-vt1`: failed on that pin alone, as expected). Gates: `coach-adv18-r3-vt2`,
`coach-adv18-r2b-vt2` (advice caveat, symptom, lookup, relevance, relevanceTriage, locales and searchFixtures: 7 of 7
files passed on each); tsc `coach-adv18-r3-tsc`, `coach-adv18-r2b-tsc` (0 on each).
