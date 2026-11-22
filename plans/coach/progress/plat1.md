# plat1: a rest ends on a day (session 12, 2026-11-22)

Owner, 2026-11-22 11:05, item 3: the plateau card says "Rest it till Monday", not "Monday 4:49 AM".

## The rule (one function: `restEndsAt` in `src/session/rotation.ts`)

A parked Exercise comes back at the start of the first local day (player's time zone) that begins
48 hours after its last Take or later. `parkedUntil` returns that instant; `isParked` (the planner),
`plateausNow` (the card) and the recap all read it there.

Rounding chosen: **up**, to the next local midnight (or exactly that midnight when the 48 hours end
on one). Why: the brief's two conditions together force it. "Never shorter than 48 h" rules out
rounding down; "reads 'till Monday' and finds it back on Monday whenever on Monday they open the
app" means it must be back from Monday 00:00. So a rest lasts 48 h to just under 72 h (73 with a
25-hour day). The owner's own example, a last Take Saturday 4:49 AM, is now back **Tuesday**
(48 h ends Monday 4:49; Monday is not whole-day true), and the card says "till Tuesday".

Midnight is found with the calendar (`setDate` / `setHours`), never by adding 24 h, so daylight
saving changes inside the rest keep it at a midnight and never shorten it (spring forward: Friday
23:30 PST is back Tuesday, since Monday 00:00 PDT would be 47.5 h).

## What the card says (`restDayLabel` in `src/coach/nudges.ts`)

The weekday alone, 1 to 6 calendar days ahead; weekday with date otherwise (7+ days ahead: only a
clock moved back makes that). Never a time, never "today"/"tomorrow" (the fifteen sentences put the
day after prepositions/articles a relative word does not take).

| rest ends | en | de | fr |
|---|---|---|---|
| today | no card: the Exercise is back that day | | |
| tomorrow (Mon) | Rest it till Monday | Bis Montag ruhen lassen | Le laisser reposer jusqu'à lundi |
| in 3 days (Wed) | Rest it till Wednesday | Bis Mittwoch ruhen lassen | Le laisser reposer jusqu'à mercredi |
| in 8 days | Rest it till Monday, November 30 | Bis Montag, 30. November ruhen lassen | Le laisser reposer jusqu'à lundi 30 novembre |

Locales: the English sentences are unchanged. {{day}} is now a bare nominative weekday, so pl, ru,
tr (case grammar after the preposition) were reworded to put the day after a colon ("Wraca:",
"Возвращается:", "geri döneceği gün:"); it "fino al" → "fino a", fr "jusqu'au" → "jusqu'à". The
other nine read right as they were (sonnet translators + a second sonnet reader).

Recap line: "rests for N days" now counts calendar days to the return day (a 25-hour day no longer
adds one).

## Not changed, on purpose

- No store: nothing persists the end of a rest; it is derived from the Takes on every read, so a
  rest begun under the old rule is read by the new one (only lengthened to the next midnight).
- The planner's reason "parked for {{days}} days" keeps `PARK_DAYS` (2): the whole days it sits out
  between its last day and its return day are 2 (1 only for a last Take at exactly 00:00:00.000).
- Undo: Rest writes nothing and changes nothing (the plan already rests it), so it has nothing to
  undo; "Not now" then Undo brings the card back with the same day (tested).
- The choice prompt: the plateau strings are not in it (`git grep` in `src/coach/ask`).

## Tests

`src/session/restDay.test.ts` (new; TZ pinned America/Los_Angeles): owner's example, midnight
edges (00:00:00.000, +1 ms, 23:59:59.999), spring forward, fall back, a sweep every 37 min over
both 2026 clock changes in six zones (LA, Berlin, Lord Howe 30-min DST, Santiago midnight DST,
Tokyo, UTC), old-rule rest, clock moved back, labels in en/de/fr. Plus `rotation.test.ts`,
`CompanionCard.test.tsx` (day on card, Rest line, Not now + Undo), `SessionCoach.recap.test.ts`.

## Gates

See the final report (job names `coach-plat1-*`).
