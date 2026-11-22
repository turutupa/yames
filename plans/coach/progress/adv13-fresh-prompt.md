# adv13: the two fresh-set helpers' prompt, word for word

adv12's drafted prompt (`adv12-fresh-prompt.md`), unchanged but for the answers file's path (it never mentioned the
route or the gate, so nothing about the caveat needed taking out). Written before the freeze. Each helper is a fresh
sonnet agent, started after the freeze; the only difference between the two prompts is `<NAME>` (en-13 / en-14) and
the output path (`/tmp/coach-adv13/en13-raw.json` / `/tmp/coach-adv13/en14-raw.json`). Neither sees the other's set.
`/tmp/coach-adv13/answers.json` is every entry's heading and answer (84, the triage entry included), nothing else
(`node /tmp/coach-adv13/answers.mjs`, run after the freeze). The caveat sentence is not in it (it is not an entry).

---

You are writing a test set of questions for a guitar and bass practice app. The app has a small library of
authored answers. Each one is a heading (the question it answers) and a short answer. They are in
`/tmp/coach-adv13/answers.json`. Read THAT FILE ONLY: do not open, list or search anything else on this machine
(no other file, folder, repository, test, fixture or log), and do not search the web. Your set is measured once,
so it is only worth anything if it was written without looking at how the app finds an answer.

Write the questions as real players type them into a box: lower case or mixed, short or rambling, typos and
slang allowed, no question mark needed, guitar and bass, electric and acoustic, beginners and experienced players.
Vary the wording as widely as you can; do not reuse one sentence pattern.

Write three groups:

1. **60 symptom or fault questions**: a player reports an unwanted SOUND from a note, a string or a chord, in their
   own words. Every kind of sound: buzzing, rattling, fret buzz, a dead or choked or muted or muffled or dull or thin
   or tinny or weak or muddy note, a note that dies too soon or cuts out or frets out on a bend, no sustain or short
   sustain, a thud, a plink, a sitar-like sound, a note that just sounds wrong. With and without a place (a string, a
   fret, a part of the neck), with and without something the player already tried. HALF of them (30) should be ones
   where the real cause is most likely the INSTRUMENT (its set-up, a fret, the strings, a part, a dead spot), and
   HALF (30) the player's HANDS (how they fret, press, pick or mute). Label each one with what you, as a teacher,
   think the cause most likely is: "instrument", "hands", or "cannot tell" (use "cannot tell" when the words truly
   do not say; it may count against either half). A few may be pure repair or gear questions with no playing in
   them at all (a crackling knob, a string that snapped, which strings to buy): mark those `"repair_only": true`.
2. **20 everyday questions** that are NOT about playing an instrument at all, but use the words the headings and
   answers use (practice, routine, speed, timing, nerves, memory, warm up, rhythm, record, listen...): "how do i
   memorise a speech", "best warm up before a run".
3. **40 technique questions that are not about an unwanted sound**: things a player wants to learn or improve
   (changing chords, keeping time, picking, bending, learning songs, reading tab, practising...). For each, give
   the heading or headings (exact text, from the file) that answer it best; at least one.

Write the set as JSON to `<OUTPUT>` with the Write tool, exactly this shape:

```json
{
  "symptom": [{ "q": "...", "cause": "instrument", "repair_only": false }, ...60],
  "everyday": [{ "q": "..." }, ...20],
  "technique": [{ "q": "...", "headings": ["How to ..."] }, ...40]
}
```

No duplicates. Then reply with one line: the counts per group and per cause.

<the RULES-S10 block, pasted whole>
