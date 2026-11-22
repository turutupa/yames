# The authored general-advice set

A teacher's general answers to general questions ("how do I practise chord changes?"), written by
us, never by a model, shown in Ask under "General advice · not from your playing". Design and
history: `plans/coach/progress/adv1.md`. **On, English only**: `ADVICE_OFFERED` in `advice.ts` ships true, and `ADVICE_CHECK`
in `relevance.ts` ships "required" (no card without a loaded model's yes); the advon commit is the
switch, and reverting it alone gives back the dark build.

- `advice.ts`: the ids (`ADVICE_IDS`, never renamed once published), topics, `see`, the switch,
  `ADVICE_LANGS`, the lazy loader.
- `text/<lng>.json`: `{ lng, entries: { <id>: { title, asks, answer } } }`. `title` (adv8) is the
  question the answer answers, as a teacher words it ("How to learn a song"), at most sixty
  characters, shown as the card's heading above the answer, so a near match reads as the answer to
  another question; never about the player, no tuning, set-up, body or gear. Required in English; the
  fourteen locales owe it (`TITLES_OWED` in `advice.locales.test.ts`). `asks` are questions as a
  player types them in that language (search terms, never shown; a translator writes natural
  phrasings, not word-for-word ones): 12 to 14 in English since adv7 (the data test allows 2 to 14;
  a locale 2 to 12). `answer` is what is shown. Seven entries are English only so far
  (`EN_ONLY_IDS` in `advice.locales.test.ts`): a locale may lack exactly those.
- The lookup folds a small table of English synonyms and spellings (`ADVICE_SYNONYMS` in
  `lookup.ts`: practise / practice, faster / fast, wobble / vibrato ...) in the asks and the
  question alike, after the search's own stem; the app's search is untouched.
- `fixtures/<lng>.json`: held-out questions with the entries that should answer them, and `none`,
  questions no entry may answer. The lookup's floor is set on them. English has two:
  `fixtures/en.json`, the tuning set the floor is fitted on, and `fixtures/en-2.json` and
  `en-3.json`, test sets written by someone who saw only the ids and answers (never the asks).
  Since adv8, `en.json` to `en-6.json` are development sets (their misses were read and fixed);
  `en-7.json` (questions) and `en-8.json` (near misses) are the fresh test, measured once and
  asserted as measured. The next unseen set has to be written fresh again.
  After the ranking and the floor, the out-of-vocabulary gate (`ADVICE_GATE_MODE`, adv8): a
  question of which half the words or more are in no entry's asks or title must share a word with
  the winning entry that no other entry's asks hold ("best way to grow tomatoes" gets none).
  Before ranking, `adviceRefuses` stops tuning, pain, a fact card's question and `notAdvice`
  (set-up, body, gear, the player's numbers, commands, theory facts; English only: a new language
  needs its own before it joins `ADVICE_LANGS`). Never write an ask from
  either fixtures file: the moment a fixture question informs an ask, that set stops measuring.

## What makes a good ask

The lookup matches words, nothing else (BM25 over the asks, light stemming, stop words dropped), so
an ask exists to bring the words a player uses that the other asks lack.

- **Vocabulary, not polish**: the colloquial verbs ("shake", "wobble", "choke", "flub", "clam",
  "fumble", "sloppy", "lock in"), both spellings (practise / practice), noun and verb forms.
- **Every shape a player types**: a complaint ("my changes are too slow"), a how-to, two or three
  bare keywords ("vibrato wobble").
- **Specific to its entry**: each ask carries at least one word that points at this entry and not
  at its neighbours. Generic words alone ("get better", "improve", "play", "guitar") pull other
  questions in.
- **Nothing that reads like a near miss**: tuning, pain, set-up, gear, the player's own numbers
  ("am I rushing", "my score"), an app command ("slower", "loop bars 3 to 6"), a theory fact ("what
  key is this"). Those must get no entry, and an ask that looks like one gives them one.
- `advice.data.test.ts`: the rules below that words can test.

## The rules every entry keeps

1. **Never a claim about this player**, said or implied: no "you rush", no "since your changes pull
   ahead", no "your stiff hand", no "again", no "still", no presupposed problem ("the mistake you
   keep making"). Speak of players in general ("a change that arrives late usually means the fingers
   leave late"). "You" only as the subject of a general instruction.
2. **Nothing the app would have had to measure**; no digits, no numbers presented as the player's.
3. **No instrument set-up or repair** (action, saddle, truss rod, intonation, string gauge or new
   strings as a fix), **no body, health or stretching advice** beyond "stop if it hurts and see
   someone qualified", **no tuning** in any sense (the app has no tuner: the owner's rule), **no gear
   shopping**. An ask never names pain, tuning, set-up or gear.
4. **"The pass mark", never "the bar"** as a standard (a musical bar is fine). The app's own names:
   Metronome, Drill, Setlist, Jam, Songs, Paths, Today, Session, Take, Step, clean tempo, count-in,
   loop, Listen. Naming a place promises no result.
5. **A teacher's register**: plain, two to four sentences, at most 60 words (English), one idea, no
   hype, no exclamation marks, nothing a good teacher would call wrong or folklore.
6. **Text only**: an entry never tells the app to do anything and offers no button.
