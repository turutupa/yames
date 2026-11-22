# plat1: a rest ends on a day (session 12, 2026-11-22)

Owner, 2026-11-22 11:05, item 3: the plateau card says "Rest it till Monday", not "Monday 4:49 AM".

## The rule (one function: `restEndsAt` in `src/session/rotation.ts`)

**A rested passage comes back at the start (local midnight) of the second calendar day after the
local day of its last Take.** `parkedUntil` returns that instant; `isParked` (the planner),
`plateausNow` (the card) and the recap all read it there.

The owner's example: a last Take Saturday 4:49 AM (or any time on Saturday) is back all of Monday,
and the card says "Rest it till Monday". The rest always covers one whole local day (Sunday).

**A rest is now between about 24 and 48 hours long, instead of exactly 48** (a Take at 23:59
Saturday rests 24 h; at 00:00, 48 h; a daylight saving change inside it moves that by an hour:
23 to 49 h).

(First version, superseded on the orchestrator's word at 11:30: the first local midnight 48 h or
more after the Take, which made the owner's example "Tuesday". The owner's example outranks the
brief's "never shorter than 48 h".)

Defined by the calendar (`setDate` / `setHours`), never by hours: "floor of Take + 48 h" would put a
Saturday 00:30 Take on Sunday across a 25-hour day (tested).

One count for the rest's length, `restDaysLeft(until, now)` = calendar days from today until it is
back, at least 1: the plan's "parked for N days" and the recap's "rests for N days" both say it (2
on the day of the park, 1 the next day). `parked_one` added in en, de, es, fr, it, nl, pt-BR, pl for
"1 day" (the base key stays the plural; ja, ko, zh, vi, tr, ru need no singular).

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

Review (`/tmp/coach-orch/s12/plat1-review.md`): MERGE; L1 fixed by `restDaysLeft` above. Left, as notes: a card
left open across the midnight its rest ends is not refreshed until the watch re-runs (as before);
fr's dated form reads "jusqu'à lundi 30 novembre" where "jusqu'au" is more usual (only a clock
moved back a week makes it); a zone change while the app is open shows the old zone's day until
the watch recomputes.

## Not changed, on purpose

- No store: nothing persists the end of a rest; it is derived from the Takes on every read, so a
  rest begun under the old rule is read by the new one (it comes back at the midnight before the
  old minute: shorter by the last Take's time of day).
- Undo: Rest writes nothing and changes nothing (the plan already rests it), so it has nothing to
  undo; "Not now" then Undo brings the card back with the same day (tested).
- The choice prompt: the plateau strings are not in it (`git grep` in `src/coach/ask`).

## Tests

`src/session/restDay.test.ts` (new; TZ pinned America/Los_Angeles): owner's example, midnight
edges (00:00:00.000, +1 ms, 23:59:59.999), spring forward, fall back, a sweep every 37 min over
both 2026 clock changes and the year's end in six zones (LA, Berlin, Lord Howe 30-min DST, Santiago
midnight DST, Tokyo, UTC), month/year/leap rollovers, the missing midnight, old-rule rest, clock
moved back, `restDaysLeft`, labels in en/de/fr. Plus `rotation.test.ts`, `CompanionCard.test.tsx`
(day on card, Rest line, Not now + Undo), `SessionCoach.recap.test.ts` (zone pinned: "rests for 2
days" on Saturday, "1 day" on Sunday; the plan's reason in the singular and plural).

## Gates

See the final report (job names `coach-plat1-*`).
