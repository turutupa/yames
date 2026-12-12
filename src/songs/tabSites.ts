/**
 * The tab sites this must never contain, by name or by domain.
 *
 * Not a blocklist that does anything — nothing filters against it — but the
 * assertion that the feature is what it claims to be. Shared by findTab.test.ts
 * (the search link) and the locale test on Songs' empty screen (w3-setup F2:
 * its line on where tab files come from names none of them either). If somebody ever
 * "improves" this by pointing it straight at a site, one of these fires.
 */
export const TAB_SITES = [
  "ultimate-guitar",
  "ultimateguitar",
  "songsterr",
  "gprotab",
  "911tabs",
  "tabs.ultimate",
  "mysongbook",
  "guitarprotabs",
  "tabnabber",
  // Scores rather than tabs, but the third name the panel kept off the Songs
  // screen's line (w3-setup F2).
  "musescore",
];
