# w3-int2: the four RTX-only layout failures on wave3 2ccf7c35

The RTX layout gate (Windows ARM64) failed four tests on 2ccf7c35 that pass on the DGX. Branch `w3-int2` from
`wave3` 2ccf7c35f2, one commit.

**Reproducing on the DGX.** Ivory's body face is Georgia; Linux has no Georgia and sets Liberation Serif (narrow).
A fontconfig alias Georgia -> DejaVu Serif (`FONTCONFIG_FILE`, outside the checkout) reproduced 1 and 2 exactly.
Fraunces (Ivory's headings, the kicker, the tool name) is bundled, so it is the same on both machines; only the
body text differs. The tests now do it themselves: `widenIvory(page)` in `tests/layout/fits.ts` (the stand-in
wizard-fit.spec.ts already used), called in the two Ivory checks.

## 1. grading.spec.ts:165, the ask footer covers the picture (360x640, Ivory). FIXED

Cause: on the phone build the pass mark wrapped under the tempo (its flex-basis, 16em, did not fit beside it at
302 px), the ask note ran to three lines in Georgia, and the tab's panel kept the desktop's 14 px margin-top. The
footer sat 86.5 px under the picture's top (floor 100).

Fix (`src/styles/phone-learning.css`, phone only): the pass mark beside the tempo as on a desktop (flex 1 1 10em,
centred on the number, gap 16), line-height 1.3 on the pass mark and the ask note (14 px kept: body floor), and no
14 px margin over the tab's panel on a phone. Wide Ivory 86.5 -> 126.3 px; Ember 120.4 -> 176.9; ru Ivory 103.3.

Also found on the same screen: **the tempo stepper's + ran out of its box** at 360 (Ember by 13 px, Ivory past the
window's edge, visibly cut). The mock fixes the stepper at 150 x 44 (164 at 412) with 44 px thumbs, leaving 62 px for
"80 BPM", which took 77 (Ember) / 92 (Ivory) on one line. Fix (`src/styles/session.css`, <=480 px): the number at
24 px over BPM (13 px), centred; the stepper's rect is unchanged, so transport.spec's mock rects still hold.

Test: the Ivory case now runs with `widenIvory`, and checks both stepper buttons are inside the stepper and 8 px in
from the window's edge. Reverted CSS: fails "the footer covers the picture" (86.5) in Ivory and "the stepper's
button is outside it" (358 > 345) in Ember.

## 2. phone-header.spec.ts:153, "Metronome" cut at 360 in Ivory. FIXED

Cause: "Metronome" in Fraunces at 16 px is 86 px; Ask's label is body text (Georgia on Windows), so the right half
grew 4 px and the name had 82. Fix (`src/styles/shell.css`, phone <=374 px): the save area's gap 10 -> 2 px; Save's
own 5 px margin already keeps its 44 px tap box clear. The name has 90 px; no ellipsis in English, no font step.
Test: the Ivory loop calls `widenIvory`. Reverted CSS: fails `"Metronome" is cut at 360 in ivory`.

## 3. tour.spec.ts:204, "Today cannot scroll that far" (want 311.77, got 310). FIXED (test setup)

The room was only added when the rounded scrollHeight said the page was short; on Windows it said it was not and the
page stopped 1.8 px short. The room is now always added (shortfall + 40 px), and the check allows 2 px (scrollTop
lands on a device pixel). Not reproducible on the DGX (passes before and after).

## 4. smooth.spec.ts:204, a 56 ms long task on the Runway [default] (Windows). NOTHING FOUND

Profiled `session-runway-playing` (smooth-measure, V8 sampler) on 2ccf7c35 against 34bc12ea96 (before w3-neck2,
w3-attempt, w3-int), two runs each, desktop. Per React commit the script cost is the same (about 2.4 vs 2.5 ms per
commit in dev mode); commits per second are lower now (10-11 vs 14-15). No running CSS animations in either. The
button row (TransportCluster) is not among the components that render per commit beyond RunwayTakeScreen's own
(RunwayTakeScreen self time 0.09 -> 0.17 ms per commit: noise-level). New per-onset work in `Runway.place` (the
pinned chord name, w3-neck2) writes text only when the index changes and only for exercises with chords; it reads no
layout. The layout reads in the new code (Runway's lane size, useTightHead) are ResizeObserver-driven, not per frame,
and useTightHead is not on the Runway screen. The largest per-commit costs (add/removeEventListener about 17 ms/s,
MainWindow's render, ZoomToast's formatZoom) are the shell re-rendering per beat, unchanged since before wave 3
(AGENTS.md "The app's shell still re-renders at every beat"). Budget not relaxed. The 56 ms is most likely the
owner using the RTX during the run; re-run it quiet.

On the DGX under heavy load (load average 20-46 from other agents) `the lane is moving` (runwayFrames > 10)
fails now and then on the runway smooth tests, desktop and phone: 4 of 20 with this branch's CSS and 4 of 20 on
2ccf7c35 itself, back to back (`--repeat-each 4`). A load flake on both trees, not this branch and not the Windows
failure (which was a long task, not a still lane).

## Shared files touched

`tests/layout/fits.ts` (new `widenIvory`), `src/styles/session.css` (one <=480 block after the <=380 stepper
rule), `src/styles/shell.css` (<=374 block), `src/styles/phone-learning.css` (the phone ready meta row).

## Gates on the DGX (nice -n 19, direct; the queue is blocked)

tsc clean. grading, phone-header, tour, smooth, session, phone-* (7), transport, w3-attempt-shots, runway,
wizard-fit: 753 passed, 2 failed, both `the lane is moving` above (load average 21-26 at the start). The four RTX
specs pass. The relay re-runs them on the RTX.
