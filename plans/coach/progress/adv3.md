# adv3: the fourteen locales of the authored advice entries

Branch `coach-adv3` (from `coach-adv1` at 3f2f920a), worktree `/home/dgx-delgado/yames-coach-adv3`,
logs in `/tmp/coach-adv3/`. Brief: `plans/tasks/coach/NEXT-LEGS-s10.md` "adv3".

## How each locale is made

1. A sonnet translator writes `src/coach/ask/advice/text/<lng>.json` from `text/en.json`, with the
   app's names looked up in `src/locales/<lng>/` (shell, session, help and the rest).
2. A second, fresh sonnet reader (never the translator) reads it against the English and the
   README's rules as a native-speaking guitar and bass teacher, writes its findings to
   `/tmp/coach-adv3/<lng>-read.md`, and **fixes the file itself** (the reader is the fixer).
3. A third sonnet helper, who never opens `text/<lng>.json` (it gets the English entries and
   fixtures and only the locale's answers, extracted to `/tmp/coach-adv3/<lng>-answers.json`),
   writes `fixtures/<lng>.json`: about 30 held-out questions and about 20 near misses.
4. `node /tmp/coach-adv3/check.mjs <lng>` is the quick shape check; `advice.locales.test.ts` is
   the test.

## The length bound

Words for the languages that space words (90, against English's 60: one and a half times);
Vietnamese spaces every syllable (130); characters, letters only, for ja (240), ko (200), zh-CN and
zh-TW (180). Measured maxima per locale below.

## Per locale

| lng | translator | reader found / fixed | fixtures (questions / none) | max length |
|---|---|---|---|---|
| de | done (du) | 30 / 30 | 36 / 21 | 56 words |
| es | done (tú) | 23 / 23 | 40 / 25 | 64 words |
| fr | done (tu) | 22 / 22 | 33 / 22 | 66 words |
| it | done (tu) | 28 / 27 | 40 / 21 | 63 words |
| ja | | | | |
| ko | | | | |
| zh-CN | | | | |
| zh-TW | | | | |
| nl | | | | |
| pl | | | | |
| pt-BR | | | | |
| ru | | | | |
| tr | | | | |
| vi | | | | |

## Terms decided

- de: Drill = Tempo-Training, Songs = Songs, Today = Heute, count-in = Einzähler, loop said as "eine
  Stelle wiederholen lassen" (the locale has no loop word); triplets counted "eins-la-li"
  (the reader's choice over "eins-tri-ole"), sixteenths "eins e und e".
- es: Drill = Rampa de tempo, Songs = Canciones, take = toma, loop = bucle, fretting hand = "mano del
  mástil" (as the locale says it), fret = pisar; triplets "tre-si-llo".
- fr: Drill = Rampe, Songs = Morceaux, take = prise, count-in = décompte, bend = tiré, pocket =
  groove, the picking hand "main qui pince"/"attaque" (no right-hand assumption); triplets "tri-o-let".
- it: Drill = Rampa, Songs = Brani, Setlist = Scaletta, count-in = conteggio iniziale, fret buzz =
  "frigge"; triplets "tri-o-la".

## Left as flagged

- it rhythm.counting: sixteenths "uno e e a" follow the English syllables; no agreed Italian
  syllables found in the locale (the reader's one unfixed finding).

## Gates
