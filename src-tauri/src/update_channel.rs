//! "Get beta updates" (Settings → About → Updates, card #156).
//!
//! The feed a desktop build reads used to be fixed when it was built: a beta
//! build's `--config` overlay pointed `tauri-plugin-updater` at the rolling
//! `beta` pre-release, a stable build read the stable `latest.json`. The switch
//! picks the feed at run time instead, and the JS `check()` cannot: it takes no
//! endpoint. So the check and the install run here, through an updater built
//! with the chosen endpoint and the config's public key.
//!
//! Never a downgrade: an update is offered only when the feed's version is
//! strictly above the running one by semver precedence (`is_upgrade`). A beta
//! build that turns beta updates off reads the stable feed, whose version is
//! below it, and so keeps what it has until a newer stable release.

//! On a phone there is no desktop updater: the two commands exist (so the
//! handler list is one list for every platform) and refuse.

#[cfg(desktop)]
use std::sync::Mutex;

use serde::Serialize;
#[cfg(desktop)]
use tauri::{AppHandle, State};
#[cfg(desktop)]
use tauri_plugin_updater::{Update, UpdaterExt};

/// The stable channel: the newest GitHub release (tauri.conf.json's endpoint).
pub const STABLE_FEED: &str = "https://github.com/turutupa/yames/releases/latest/download/latest.json";
/// The test channel: the rolling `beta` pre-release (beta.yml, publish-beta-local.sh).
pub const BETA_FEED: &str = "https://github.com/turutupa/yames/releases/download/beta/latest.json";

pub fn feed_for(beta: bool) -> &'static str {
    if beta {
        BETA_FEED
    } else {
        STABLE_FEED
    }
}

#[cfg(desktop)]
/// Is `remote` an update for `current`? Strictly above, by semver precedence:
/// 1.3.1-beta.24 < 1.3.1-beta.25 < 1.3.1, and 1.2.2 is never offered to a
/// 1.3.1-beta.24.
pub fn is_upgrade(current: &semver::Version, remote: &semver::Version) -> bool {
    remote > current
}

/// What the page is told about an update.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct UpdateOffer {
    pub version: String,
    pub notes: Option<String>,
    /// The feed it came from: `true` for the beta channel.
    pub beta: bool,
}

/// The update the last check found, kept for the install so the bytes
/// installed are the ones the player was offered, from the channel asked for.
#[cfg(desktop)]
#[derive(Default)]
pub struct PendingUpdate(Mutex<Option<(bool, Update)>>);

#[cfg(desktop)]
async fn check(app: &AppHandle, beta: bool) -> Result<Option<Update>, String> {
    let url: tauri::Url = feed_for(beta).parse().map_err(|e| format!("bad feed address: {e}"))?;
    let updater = app
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|e| e.to_string())?
        .version_comparator(|current, release| is_upgrade(&current, &release.version))
        .build()
        .map_err(|e| e.to_string())?;
    updater.check().await.map_err(|e| e.to_string())
}

/// Check the chosen channel. `None`: nothing newer there.
#[cfg(desktop)]
#[tauri::command]
pub async fn update_check(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
    beta: bool,
) -> Result<Option<UpdateOffer>, String> {
    let found = check(&app, beta).await?;
    let offer = found.as_ref().map(|u| UpdateOffer {
        version: u.version.clone(),
        notes: u.body.clone(),
        beta,
    });
    *pending.0.lock().unwrap() = found.map(|u| (beta, u));
    Ok(offer)
}

/// Download and install the update from the chosen channel, then restart.
/// The one the last check found when it came from this channel; otherwise the
/// channel is checked again, and nothing newer there is an error (the caller's
/// banner says the install did not happen).
#[cfg(desktop)]
#[tauri::command]
pub async fn update_install(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
    beta: bool,
) -> Result<(), String> {
    let kept = pending.0.lock().unwrap().take();
    let update = match kept {
        Some((channel, update)) if channel == beta => update,
        _ => check(&app, beta)
            .await?
            .ok_or_else(|| "no update available — could not reach the update server".to_string())?,
    };
    update
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    app.restart();
}

#[cfg(mobile)]
#[tauri::command]
pub async fn update_check(beta: bool) -> Result<Option<UpdateOffer>, String> {
    let _ = beta;
    Err("a phone has no desktop updater".to_string())
}

#[cfg(mobile)]
#[tauri::command]
pub async fn update_install(beta: bool) -> Result<(), String> {
    let _ = beta;
    Err("a phone has no desktop updater".to_string())
}

#[cfg(all(test, desktop))]
mod tests {
    use super::*;

    fn v(s: &str) -> semver::Version {
        semver::Version::parse(s).unwrap()
    }

    #[test]
    fn each_channel_has_its_own_feed() {
        assert_eq!(feed_for(true), BETA_FEED);
        assert_eq!(feed_for(false), STABLE_FEED);
        assert_ne!(BETA_FEED, STABLE_FEED);
    }

    #[test]
    fn the_stable_feed_is_the_one_the_config_ships() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["plugins"]["updater"]["endpoints"][0], STABLE_FEED);
    }

    #[test]
    fn only_ever_up() {
        assert!(is_upgrade(&v("1.3.1-beta.24"), &v("1.3.1-beta.25")));
        assert!(is_upgrade(&v("1.3.1-beta.24"), &v("1.3.1")));
        assert!(is_upgrade(&v("1.2.2"), &v("1.3.1-beta.24")));
        // A beta that turns beta updates off keeps its version.
        assert!(!is_upgrade(&v("1.3.1-beta.24"), &v("1.2.2")));
        assert!(!is_upgrade(&v("1.3.1-beta.24"), &v("1.3.0")));
        assert!(!is_upgrade(&v("1.3.1-beta.24"), &v("1.3.1-beta.24")));
        assert!(!is_upgrade(&v("1.3.1-beta.24"), &v("1.3.0-beta.99")));
    }
}
