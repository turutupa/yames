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
| ja | done (です・ます) | 22 / 22 | 31 / 20 | 137 chars |
| ko | done (해요체) | 16 / 16 | 35 / 20 (one pain question reworded by adv3) | 124 chars |
| zh-CN | done (你) | 16 / 16 | 32 / 20 | 83 chars |
| zh-TW | done (你) | 11 / 11 | 35 / 20 | 88 chars |
| nl | done (je) | 33 / 33; asks 346 → 730 | 34 / 21 | 58 words |
| pl | done (ty) | 41 / 41; asks 337 → 694 | 35 / 23 | 52 words |
| pt-BR | done (você) | 25 / 25; asks ~265 → 704 | 37 / 22 | 63 words |
| ru | done (вы) | 33 / 33; asks ~348 → 688 | 37 / 22 | 53 words |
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
- ja: Drill = テンポ練習, Songs = 曲 (named as 「曲」画面 where it is the screen), Today = 「今日」画面,
  bend = チョーキング, palm mute = ブリッジミュート; counts ワン・アンド・ツー・アンド, ワン・イー・アンド・ア.
- ko: Drill = 템포 연습, Songs = 곡, subdivision = 분할 (the locale's word); counts 원 앤 투 앤, 원 이 앤 어,
  triplets 원-트리-플릿.
- zh-CN: Drill = 变速练习, Jam = 即兴伴奏, Songs = 曲目, take = 一遍, click = 节拍声, pocket = 在律动里,
  sweep = 扫拨 (扫弦 is strumming); triplets 一二三、二二三; sixteenths "一e和a" (as the locale).
- zh-TW: Drill = 變速練習, Session = 一次練習, take = 一遍, click = 點擊聲 (the locale's own word), runs =
  跑句 (連奏 is legato in Taiwan), pocket kept as "pocket"; triplets "一 trip let".

- nl: Drill = Tempotraining, Songs = Nummers, Today = Vandaag, count-in = inteller, loop said as
  "herhalen" (the locale's word); clean = schoon/netjes (never "zuiver", which means in tune);
  triplets "tri-o-le"; greephand / slaghand.
- pl: Drill as shell.json names it, Songs = Utwory, Today = Dzisiaj, take = Take, subdivision = podział,
  count-in = odliczanie; triplets "tri-o-la"; hands "ręka na gryfie / ręka z kostką" (no left/right).
- pt-BR: Drill = Treino, Songs = Músicas, Today = Hoje, count-in = Contagem inicial (shell.json's label),
  take = "take" (help.json's word for Jam and Músicas), sweep picking kept in English.
- ru: Drill = Темповая тренировка, Songs = Песни, Today = Сегодня, take = дубль, count-in = отсчёт;
  off-beat said "на «и»" (not "слабая доля"); push = предвосхищение.

## The longer asks (orchestrator, mid-leg)

The English lookup fitted on held-out phrasings put the right entry first for only 57%: the
search is lexical. So the locales carry 6 to 10 varied asks an entry (the test allows 2 to 12):
nl, pl, pt-BR, ru got them from their readers (before their fixtures were written, so the fixtures
stay held out); tr and vi from their translators; de, es, fr, it, ja, ko, zh-CN, zh-TW get them
from one more fresh helper each that never opens the locale's fixtures.

Two readers (nl, pl) wrote the whole file with Write instead of Edit to extend the asks; the
check's id order and shape held, and the answers they did not fix were copied verbatim (they say).

## Left as flagged

- it rhythm.counting: sixteenths "uno e e a" follow the English syllables; no agreed Italian
  syllables found in the locale (the reader's one unfixed finding).

## Gates
