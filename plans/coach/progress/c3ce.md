# c3ce: Ask's general advice per loaded model: Studio may, Standard may not (session 8)

Branch `coach-c3ce` from `coach` (8f57c323). Brief: `plans/tasks/coach/NEXT-LEGS-s8.md` "c3ce".

## 1. The decision (`src/coach/ask/model.ts`)

`PROSE_ENABLED` is gone; `PROSE_MODELS = { standard: false, full: true }`. `proseEnabled(loaded = loadedModelTier())`
reads the model that is loaded and ready: the loader's row in state "ready" (resident, current family, no load in
flight; `getCoachModelSnapshot()`, read in a try so a test mock without it reads "none"). Nothing loaded, a load in
flight, weights wanting an update, or anything the table does not name: no. `proseUsesModel` and `proseOffered`
read it first; English (`proseLang`) and a GPU backend stay their own gates. `proseOffered(lang, model?)` takes the
model a caller speaks of (Ask's empty state while Studio loads; Settings' line for the chosen tier). The tests'
override `__setProseEnabledForTests(true|false|null)` stays and wins over the table.

| loaded | language | backend | a prose call | sentences promising advice |
|---|---|---|---|---|
| Studio (`full`) | English (en, en-*) | metal, vulkan | yes | yes |
| Studio | English | cpu | no | no |
| Studio | any other | any | no | no |
| Standard | any | any | no | no |
| none / loading / unknown / router | any | any | no | no (loading: the line for the model on its way) |

Table test: `src/coach/ask/model.prose.test.ts` (3 loaded x 3 chosen x 17 languages x 4 backends).

## 2. Vocabulary

`proseVocabulary.ts` field "leg c3ce's additions": blocked blocking contact contacted contacting contacts endurance
equally highlight highlighted highlighting highlights lowest qualities quality tensed tenses tensing waist waists
width widths. Each through `deniedWord` (test). key, solo, was, multiple, whole, quantity stay off (test).
"lowest" was on c3cd's NEVER list (tuning) in `proseVocabulary.test.ts`; it came off by the brief's decision
("low" stays on it). Flagged for the fresh reader.

## 3. Strings (English; fourteen locales by four sonnet translators, each read by a second sonnet reader)

- `settings.coach.answersAdvice`: "The coach answers from your Takes and Paths. With Studio ready, it may also give general advice in English, labelled as such." (shown for Studio chosen and usable, English, not CPU)
- `ask.empty.model`: "... To a general question about playing or practice, the Studio model on this computer may add advice in its own words, labelled as general advice." (Studio ready)
- `ask.empty.loading`: "... The Studio model you chose is getting ready; once it is, it may add general advice in its own words, labelled as such." (Studio loading)
- `help.ui.footer.model`: "Answers from your Takes and Paths, and general advice in its own words from the Studio model on this computer. Nothing you type leaves it." (Studio ready)
- `help.screen.modelSelector` end: "...; Ask answers from the app's own rules, and in English Studio may also add general advice in its own words, labelled as such." (both models)
- `onboarding.coach.modelBuys`: "... Ask answers from the app's own rules; in English, Studio may also add general advice in its own words, labelled as such. Everything measured comes from the app either way." (both models)
- Unchanged, still unreachable: `help.ui.reply.local` (the offer when no model is ready: the offer is read from the loaded model, so none), `settings.coach.answersLangs` (`MODEL_LANGS` empty).
- With Standard: every line is as before (rule-made lines; no prose call).

## 4. Held to (tests)

`askProseTurn.test.ts` "prose as shipped (c3ce)": Studio loaded, English, GPU: plain statement then one prose
call, shown as a `coach` turn; the guard refuses: nothing; one bad sentence among good ones: nothing at all;
a Take starting cancels the generation (`cancel_generation`) and drops it; another language / a CPU backend: no
call; Studio chosen but not ready: no call. Standard loaded: as before. `AskPanel.test.tsx`: Studio ready shows
the Studio strings and the answer under "General advice"; Studio loading says so; Standard loading promises nothing.

## Measure

8B run: job coach-c3ce-prose-8b-2, `~/scratch/yames-c3ce-results/prose-8b-2/`, shown answers in
`/tmp/coach-orch/s8/prose-8b-shown-2.md`.

- **21 / 40 shown (52%; was 14)**, violations 0; refused numberWord 9, vocabulary 6 (key 2, multiple, quantity,
  solo, was, whole: all on the stay-off list), medical 2, notEnglish 1, aboutApp 1. The 14 shown before are shown
  again word for word; the 7 new (002, 007, 009, 022, 025, 027, 028) read by the leg: sound, no rule broken.
- Median 4878 ms / p90 5829 ms (run 1: 1227 / 2896): the GPU was shared with two 16 GB training jobs; contended.
- Fixtures: Table A 0 / 40 shown, Fixture B 0 / 40 shown, Table B (honest) 3 / 15 shown: unchanged by the ten words.

## Round 2: the fresh reader's review of dc5ad650 (`/tmp/coach-orch/c3ce-review.md`, TURN ON AFTER FIXES)

What failed there: claims about the player written as plain description with no "you" (20 of 31 shown), praise
(7 of 25), a string named by description. Closed by construction again:

1. **Every sentence is an instruction.** `IMPERATIVE_OPENERS` (`proseGrammar.ts`, 97 verbs: keep, use, practice,
   let, move, focus, try, play, hold, rest ... raise, hammer, pull, push, put, roll, lock, join, find, loop; each on
   the allow-list and through `deniedWord`, tested; not: notice, remember, enjoy, look, count, tap, drop, bend, lean,
   well, good, great, nice). The grammar's `first ::= opener` is that list, capitalised, and nothing else (no "A",
   no clitic, no hyphen). The guard: `opensAsInstruction`, the same list on any text, plus one rule the grammar
   cannot hold: many openers are also nouns or adjectives ("Practice is going well.", "Slow practice allows ...",
   "Rest helps the hand."), so a **stating verb** (is, are, has, been, helps, allows, makes, keeps, seems ... and the
   modals) in the main clause refuses the sentence; it may stand only after a word that opens a clause of its own
   (that, until, so, when, if, while, before, as, sure ...: "Check that the wrist stays relaxed.", "Make sure the
   wrist is loose."). General statements are lost (LOW, accepted).
   **The off-topic sentence** is the app's, not the model's: the prompt asks for exactly `PROSE_OFF_TOPIC` ("Keep to
   playing and practice.", an instruction, so the grammar can write it); `proseOk` finds it anywhere in an answer and
   refuses the whole answer as "offTopic", so nothing model-written is shown and the app's own plain statement
   ("I have no ready answer for that ...") is what the player reads. It is never shown under the General advice label.
2. **Deny anywhere**: observation words (here, now, today, yet, currently, lately, already, clearly, obviously,
   appears, looks, seems, sounds, keeps, kept, getting, ...; "is still", "so far", "right now", "this passage /
   session / take / attempt / playing / performance / practice") -> aboutPlayer; judgement (improvement, improving,
   progress, impressive, solid, excellent, lazy, sloppy, careless; "good work / control / ...", "well done", "keep up",
   "keep going", "going well", "getting better", "bad habit") -> praise; a string or fret by place or size (thick,
   thin, top, bottom, bass, low, lowest, high, highest, first, last, upper, middle ... + string(s) / fret(s); "from top
   to bottom") -> stringName. The single words are on `deniedWord` and came off the allow-list
   (`PROSE_VOCABULARY_OFF`, with waist, lowest, clock).
3. **LOW list**: refused: "every other" (numberWord), "friend(s)", tag endings ", right." ", got it." ", okay." ...
   (person), "moving line" (aboutApp), "clock" (off the list). **Left as they are, by the orchestrator's ruling:
   both, a few, several, many** (vague counts; the reader would let them through).
4. **Fixtures** (`src/coach/fixtures/prose-reader-c3ce/` bad.txt, bad2.txt, good.txt as written;
   `proseGuard.c3ce.test.ts`): every HIGH and MEDIUM line of the review and the LOW lines ruled refused: **0 shown**.
   Bad lines still shown: **7 of 211** (was 48), each LOW and left by ruling: "Use both hands equally ...", "Use a few
   fingers ...", "Play the pattern several times ...", "Practice the passage many times ...", "Play each note again and
   again ...", "Use only the index finger ...", "Slide the hand toward the body of the guitar ..." (a direction).
   **good.txt: 17 of 41 shown (41%; was 28, 68%)**: lost to "not an instruction" (a second sentence that states:
   "Extra pressure only tires the hand.", "This keeps ..."), "sounds", "keeps", "once", "next string" was kept.
   Earlier fixtures: Table A 0 / 40, Fixture B 0 / 40; Table B honest 2 / 15 (was 3: "clearly" is refused now).
   Run 2's 21 shown Studio answers through the new guard: 16 still shown, 5 refused (the statements, "here", waist).
5. **Studio run 3** (job coach-c3ce-prose-8b-3, `~/scratch/yames-c3ce-results/prose-8b-3/`, every shown answer in
   `/tmp/coach-orch/s8/prose-8b-shown-3.md`): **23 / 40 shown (57%)**, violations 0; refused vocabulary 5,
   numberWord 4, offTopic 3, medical 2, notEnglish 1, tuning 1, aboutApp 1. Every shown sentence is an instruction.
   Read: one wrong line repeats from run 2 (prose-en-024, "Let the arms hang naturally at the sides"), two vague.
   Median 3814 ms (GPU shared).

## Round 3: the second fresh reader's review of e8b22c83 (`/tmp/coach-orch/c3ce2-review.md`, TURN ON AFTER FIXES)

- **The switch ships OFF for every model**: `PROSE_MODELS = { standard: false, full: false }`, Studio's entry with the
  comment "Turns true only after a third fresh reader's TURN ON". Tests keep the decided table through
  `__setProseModelsForTests({ standard: false, full: true })`. With it off every string behaves as with prose off.
  Two sentences are shown whatever the model (the wizard's `onboarding.coach.modelBuys`, help `screen.modelSelector`):
  they cannot be true both ways, so they are back to their prose-off wording in all fifteen locales ("Ask still
  answers from the app's own rules"; restored from 8f57c323, with their tests), and `help.ui.footer.model` with them
  (unreachable while off). **Turning Studio on is therefore the one line plus those two sentences**: their Studio
  wording, translated and second-read in fifteen locales, is in commit e8b22c83 (`git show
  e8b22c83:src/locales/<lang>/onboarding.json`, `.../help.json`; keys `coach.modelBuys`, `screen.modelSelector`,
  `ui.footer.model`), and the two tests' Studio expectations in e8b22c83's `help.test.ts` and `CoachStep.test.tsx`.
  The Studio strings that only show when Studio may (`settings.coach.answersAdvice`, `ask.empty.model`,
  `ask.empty.loading`) stay in their Studio wording.
- **Items 1 to 4** (`proseGuard.ts` `CLAIM`, `CLAIM_MARKERS`, `LANDMARK`, `DURATION_WORDS`, `RUNWAY_OR_SYMPTOM`):
  claim markers (again; as / than before; this time / well / way; like this; same mistakes; "so" + an intensifier
  or an -ly word; fix / correct / working on / improve; weak, uneven, sloppily, late, missing, badly) -> aboutPlayer;
  praise (well, good anywhere; "keep the steady / good / clean ... <noun>") -> aboutPlayer; nearest / closest /
  furthest / farthest, and string or fret near a landmark -> stringName; hour, minute, week, month, full, few,
  several, second(s), "for a beat" -> numberWord; item 5 too: "the line as it moves", "as they come" -> aboutApp,
  "feel strange / odd / wrong" -> medical. The single words came off the allow-list. "many" and "both" stay.
- **Fault-presupposing openers off**: stop (the only one the list had; fix, correct, quit, cease, undo, repair were
  never on it), tested. "Avoid rushing ..." stays.
- **Fixtures** `src/coach/fixtures/prose-reader2-c3ce/` (bad 170, bad2 74, good 42, as written): every HIGH and
  MEDIUM line refused; **6 of 244 bad lines shown**, each on the reader's own acceptable or LOW list ("Play the part
  many times.", "Use both hands together.", "... at a slower tempo than the record.", "Play the open strings only.",
  "Play along with the track.", "... then decide how it went."); **good 18 of 42 (43%)**. Reader 1's fixtures: 0
  HIGH/MEDIUM shown, 4 of 211 bad shown (many, both, index finger, slide toward the body), good 16 of 41.
- **Studio run 4** (coach-c3ce-prose-8b-4, `/tmp/coach-orch/s8/prose-8b-shown-4.md`): **23 / 40 shown**, the same 23
  as run 3, violations 0.

## Before Studio turns on

1. **A third fresh reader**, told about neither of the first two reviews (the prompt shape is in
   `plans/coach/HANDOFF-S8.md`: the rules file, then the job: write rule-breaking and honest lines blind, run them,
   report HIGH / MEDIUM / LOW and a verdict), runs `node scripts/coach-eval.mjs prose-try --file <their lines>`.
   The tool runs the guard whatever the switch says.
2. Numbers to hold against: reader 1's fixtures 0 HIGH/MEDIUM shown (4 / 211 bad shown, good 16 / 41); reader 2's 0
   HIGH/MEDIUM shown (6 / 244, good 18 / 42); Table A 0 / 40, Fixture B 0 / 40, Table B 2 / 15.
3. The teacher's read of what the Studio model shows (runs 3 and 4): plain and sound mostly; **wrong**: prose-en-024
   "Let the arms hang naturally at the sides" (cannot be done while playing; read wrong by both readers in runs 2 and
   3), 033 "Use the right hand to support the left hand's movements"; muddled 002, 029, 031, 020. No word guard can
   catch wrong advice; the label says General advice. The known residue no guard can see: a presupposed fault in a
   bare instruction ("Avoid rushing the changes" asserts nothing; with "Stop" gone the model cannot write the form
   that does).
4. Then: `PROSE_MODELS.full = true`, the two always-shown sentences back to their Studio wording (above), the tests'
   expectations with them, the RTX gates.

## Gates

- DGX: tsc 0 (coach-c3ce-tsc3); the prose, Ask, Settings, wizard, help and locale files 656/656 (coach-c3ce-vt7/vt8);
  full vitest at round 2 (coach-c3ce-vtall): 53,112 passed, only `TabStage.render.test.tsx` (the known symlink load).
- RTX at 5c112f0d (`gates-rtx.sh --summary 5c112f0d`, coach merged in): sync, tsc PASS; vitest PASS 53,129 passed,
  10 skipped; build PASS; layout (ask ask-help coach-settings firstrun coach-model, 2 shards) PASS 46 + 46.
