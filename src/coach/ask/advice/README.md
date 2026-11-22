# The authored general-advice set

A teacher's general answers to general questions ("how do I practise chord changes?"), written by
us, never by a model, shown in Ask under "General advice · not from your playing". Design and
history: `plans/coach/progress/adv1.md`. **Dark**: `ADVICE_OFFERED` in `advice.ts` ships false.

- `advice.ts`: the ids (`ADVICE_IDS`, never renamed once published), topics, `see`, the switch,
  `ADVICE_LANGS`, the lazy loader.
- `text/<lng>.json`: `{ lng, entries: { <id>: { asks, answer } } }`. `asks` are two to six questions
  as a player types them in that language (search terms, never shown; a translator writes natural
  phrasings, not word-for-word ones). `answer` is what is shown.
- `fixtures/<lng>.json`: held-out questions with the entries that should answer them, and `none`,
  questions no entry may answer. The lookup's floor is set on them.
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
