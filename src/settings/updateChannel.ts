/**
 * "Get beta updates" (Settings → About → Updates, card #156).
 *
 * Which feed the updater reads. It used to be fixed when the app was built (a
 * beta build read the beta feed, a stable build the stable `latest.json`);
 * now it is the player's, kept in the settings store. Absent, it follows the
 * build: on for a test build, off for a stable one.
 *
 * Desktop: the feed is picked in Rust (`update_check` / `update_install`,
 * src-tauri/src/update_channel.rs), which never offers a lower version.
 * Android: only the test build has an in-app updater (android-beta.json); the
 * switch turns its check off, and there is no stable Android feed to read
 * instead (a store build is kept current by the store, the website's build by
 * its "newer version" line). A stable Android build has no switch at all.
 */
import { IS_BETA } from "../platform";

export const BETA_UPDATES_KEY = "updates.beta";

/** The switch's value when the store has none: the build's own channel. */
export const BETA_UPDATES_DEFAULT: boolean = IS_BETA;

/** A stored value is honoured only when it is a boolean we wrote. */
export function betaUpdatesFrom(stored: unknown): boolean {
  return typeof stored === "boolean" ? stored : BETA_UPDATES_DEFAULT;
}
