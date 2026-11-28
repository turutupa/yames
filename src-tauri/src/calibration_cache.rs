//! Per-instrument calibration cache (DSP & Coach plan §"Per-instrument
//! calibration cache" + OQ10).
//!
//! Stores the auto-calibration offset that the timing analyzer learns
//! during a session, keyed on `(instrument_id, audio_device)`. Skipping
//! the ~8-beat re-convergence period for a familiar gear combo is the
//! whole point: a user who plays bass through their Scarlett every day
//! shouldn't relearn the same ~30ms latency offset on every session
//! start.
//!
//! ## Eviction policy
//!
//! OQ10's recommendation is **30-day TTL + explicit recalibrate button**.
//! Hardware can drift, drivers update, OS changes alter the audio path;
//! a month is roughly "longer than the user remembers, shorter than
//! anything plausibly changed." The recalibrate button is the escape
//! hatch when something does change before the TTL expires.
//!
//! Lookups silently skip entries older than 30 days — they're not
//! deleted on read (that'd require a write lock on every session
//! start). A background sweep on app startup handles eviction so the
//! store doesn't accumulate dead entries indefinitely.
//!
//! ## What is written, and when
//!
//! A session's own estimate of the lag (`lag_evidence`): the median `stamp -
//! tick` of its clear, unambiguously paired notes after the warm-up, refused
//! when they are few or spread. [`absorb`] folds it into the entry slowly,
//! and replaces an entry it disagrees with only when enough stands behind
//! the disagreement. MIDI notes never write: the key is an audio input.
//!
//! Until 2026-11 the entry was the matcher's running median at the moment 16
//! notes had been matched, overwritten every session: the warm-up, a figure
//! 10 ms out as often as not.
//!
//! ## Confidence
//!
//! Every entry is written with confidence 1.0; the field and
//! `PERSIST_CONFIDENCE_THRESHOLD` are kept for the stored shape.

use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

/// 30-day TTL in seconds. Past this, a cached entry is ignored on
/// lookup and swept on startup.
pub const CALIBRATION_TTL_SECS: u64 = 30 * 24 * 60 * 60;

/// Minimum confidence required to PERSIST an entry. Lower-confidence
/// values aren't worth caching — relearning is cheap, but anchoring
/// onto noise is expensive (the next session inherits a bad offset).
///
/// In practice the timing analyzer only fires the convergence callback
/// when the running-median buffer is fully refilled with real samples
/// (confidence == 1.0), so this is always satisfied; the constant is
/// used by `persist_to_store` to filter out low-confidence entries
/// before writing to disk.
pub const PERSIST_CONFIDENCE_THRESHOLD: f64 = 0.95;

/// One cached `(instrument, device)` calibration entry.
///
/// `last_updated_secs` is unix epoch seconds; we compare against
/// `SystemTime::now()` for TTL eviction.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct CalibrationEntry {
    /// The rig's lag in milliseconds: how far after the logged click a note
    /// on the click is stamped. Same units as
    /// `BeatFeedback.calibration_offset_ms` (raw_offset - learned offset).
    pub offset_ms: f64,
    /// Confidence at the time of persistence (0.0..=1.0). Only persisted
    /// when ≥ `PERSIST_CONFIDENCE_THRESHOLD`.
    pub confidence: f64,
    /// Unix epoch seconds the entry was written.
    pub last_updated_secs: u64,
    /// How many sessions' estimates are in `offset_ms` ([`absorb`]). 0 on an
    /// entry written before estimates were kept (the 16-note figure), which
    /// counts as one.
    #[serde(default)]
    pub sessions: u32,
    /// A figure that disagrees with `offset_ms`, measured since and not yet
    /// believed ([`absorb`]).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending: Option<PendingLag>,
    /// Nothing is believed for this rig yet: the entry only carries
    /// `pending`, and no reader is given it ([`CalibrationCache::lookup`]).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub unconfirmed: bool,
}

/// A lag that disagrees with the stored one, and how much stands behind it.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct PendingLag {
    pub offset_ms: f64,
    /// Notes behind it, over all the sessions that agreed on it.
    pub notes: u32,
    /// Sessions that agreed on it.
    pub sessions: u32,
}

/// A session's estimate this near the stored lag agrees with it, ms, and
/// refines it. It has to hold a player's ordinary day-to-day lean and the
/// estimate's own error, or every other session would be a disagreement.
pub const AGREES_MS: f64 = 15.0;
/// Up to this far the stored lag still moves a part of the way towards a
/// session that disagrees, ms; past it, it does not move at all until the
/// disagreement replaces it. 25 ms is under any step between two rigs that
/// matters to a reader (the grid gives a cache up from 25 ms over the
/// detector's delay; a Take stops trusting it at 40).
pub const NEAR_MS: f64 = 25.0;
/// The least a session moves the stored lag towards its own estimate once
/// there are several in it: an average over about the last four sessions.
/// The first sessions are a plain mean (1/2, 1/3, 1/4).
pub const SESSION_GAIN_FLOOR: f64 = 0.25;
/// How near each other two disagreeing estimates must be to count as the
/// same disagreement, ms.
pub const PENDING_AGREES_MS: f64 = 15.0;
/// How many notes a disagreement needs behind it, over the sessions that
/// agree on it, before it replaces the stored lag.
pub const REPLACE_AFTER_NOTES: u32 = 96;
/// How many sessions must agree on a disagreement before it replaces the
/// stored lag. Never one: a session played behind the beat, or on one
/// figure between the clicks from the first note to the last (which the
/// matcher's own calibration walks onto), measures exactly like another
/// rig, however many notes it has.
pub const REPLACE_AFTER_SESSIONS: u32 = 2;

/// What [`absorb`] did with a session's estimate.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Absorbed {
    /// Nothing was believed: the estimate is the entry.
    Adopted,
    /// It agrees with the stored lag, which moved a part of the way to it.
    Refined,
    /// It disagrees: noted. The stored lag moved a part of the way if the
    /// two are near, and not at all otherwise.
    Noted,
    /// It disagrees, as an earlier session did: it is the entry now.
    Replaced,
    /// The click's reading agrees with the stored lag: nothing to do.
    Agreed,
    /// Not a figure a rig can have: nothing changed.
    Refused,
}

/// The entry after a session that began with `stored` and measured
/// `estimate`. One estimate a session: a session that hands over a growing
/// estimate absorbs each into the entry it BEGAN with ([`SessionWriter`]).
///
/// An estimate from notes the matcher paired (`LagSource::Matched`):
/// * Nothing believed: it is adopted.
/// * It says what the last session's noted disagreement said
///   ([`PENDING_AGREES_MS`], and nearer that than the stored lag): the two
///   are added up, and with [`REPLACE_AFTER_SESSIONS`] sessions and
///   [`REPLACE_AFTER_NOTES`] notes behind them they replace the stored lag.
///   That is how a cache that is far off recovers, whichever way it got
///   there, and how a real change of 20 ms is followed in two sessions and
///   not five.
/// * Within [`AGREES_MS`] of the stored lag: that moves towards it by `1 /
///   (sessions + 1)`, at least [`SESSION_GAIN_FLOOR`], and any noted
///   disagreement is forgotten: the rig has just confirmed the stored
///   figure.
/// * Further: a disagreement, noted in place of any other. Up to
///   [`NEAR_MS`] the stored lag also moves towards it as above; past that it
///   stays where it is. So one session, whatever it was, moves an entry
///   that has four sessions in it 6.25 ms at the very most.
///
/// An estimate from notes against the click, in a session the matcher could
/// not follow (`LagSource::Click`), is weaker: it never moves the stored lag
/// and is never adopted by itself. It is noted, and replaces like any other
/// disagreement once a second session agrees.
pub fn absorb(
    stored: Option<&CalibrationEntry>,
    estimate: &crate::lag_evidence::LagEstimate,
    now_secs: u64,
) -> (Option<CalibrationEntry>, Absorbed) {
    use crate::lag_evidence::{LagSource, LAG_RANGE_MS};
    let measured = estimate.offset_ms;
    if !measured.is_finite() || !(LAG_RANGE_MS.0..=LAG_RANGE_MS.1).contains(&measured) || estimate.notes == 0 {
        return (stored.cloned(), Absorbed::Refused);
    }
    let fresh = |offset_ms: f64, sessions: u32| CalibrationEntry {
        offset_ms,
        confidence: 1.0,
        last_updated_secs: now_secs,
        sessions,
        pending: None,
        unconfirmed: false,
    };
    let believed = stored.filter(|e| !e.unconfirmed && e.offset_ms.is_finite());
    let matched = estimate.source == LagSource::Matched;
    let Some(believed) = believed else {
        if matched {
            return (Some(fresh(measured, 1)), Absorbed::Adopted);
        }
        let pending = noted(stored, estimate, None);
        if replaces(&pending) {
            return (Some(fresh(pending.offset_ms, 1)), Absorbed::Replaced);
        }
        return (Some(CalibrationEntry { unconfirmed: true, pending: Some(pending), ..fresh(measured, 0) }), Absorbed::Noted);
    };
    let apart = measured - believed.offset_ms;
    let pending = noted(stored, estimate, Some(apart.abs()));
    if pending.sessions > 1 && replaces(&pending) {
        return (Some(fresh(pending.offset_ms, 1)), Absorbed::Replaced);
    }
    let moved = || {
        let sessions = believed.sessions.max(1);
        let gain = (1.0 / (sessions as f64 + 1.0)).max(SESSION_GAIN_FLOOR);
        fresh(believed.offset_ms + gain * apart, sessions.saturating_add(1))
    };
    if apart.abs() <= AGREES_MS && pending.sessions == 1 {
        return match matched {
            true => (Some(moved()), Absorbed::Refined),
            false => (stored.cloned(), Absorbed::Agreed),
        };
    }
    let entry = if matched && apart.abs() <= NEAR_MS {
        CalibrationEntry { pending: Some(pending), ..moved() }
    } else {
        // The stored lag keeps its own date: a figure nobody has confirmed
        // for thirty days still runs out.
        CalibrationEntry { pending: Some(pending), ..believed.clone() }
    };
    (Some(entry), Absorbed::Noted)
}

/// The disagreement on record after this estimate: added to the one already
/// noted when it says the same (and is nearer that than the stored lag,
/// `from_stored_ms` away), or in its place.
fn noted(stored: Option<&CalibrationEntry>, estimate: &crate::lag_evidence::LagEstimate, from_stored_ms: Option<f64>) -> PendingLag {
    let measured = estimate.offset_ms;
    let earlier = stored.and_then(|e| e.pending.as_ref()).filter(|p| {
        let from_noted_ms = (p.offset_ms - measured).abs();
        from_noted_ms <= PENDING_AGREES_MS && from_stored_ms.is_none_or(|from_stored_ms| from_noted_ms < from_stored_ms)
    });
    match earlier {
        Some(earlier) => {
            let notes = earlier.notes.saturating_add(estimate.notes);
            PendingLag {
                offset_ms: (earlier.offset_ms * earlier.notes as f64 + measured * estimate.notes as f64) / notes as f64,
                notes,
                sessions: earlier.sessions.saturating_add(1),
            }
        }
        None => PendingLag { offset_ms: measured, notes: estimate.notes, sessions: 1 },
    }
}

fn replaces(pending: &PendingLag) -> bool {
    pending.sessions >= REPLACE_AFTER_SESSIONS && pending.notes >= REPLACE_AFTER_NOTES
}

/// Writes one session's estimates for one `(instrument, device)`.
///
/// A session hands its estimate over several times as it grows (and once
/// more when it ends), and may take it back. Each is absorbed into the entry
/// the session BEGAN with, so a long session counts once, like a short one.
/// If the entry was changed by someone else meanwhile (the player's
/// "Recalibrate", which clears it), that is the entry the session goes on
/// from.
#[derive(Debug)]
pub struct SessionWriter {
    instrument_id: String,
    device_name: String,
    began_with: Option<CalibrationEntry>,
    wrote: Option<CalibrationEntry>,
}

impl SessionWriter {
    /// For a session starting now on `cache` as it is.
    pub fn new(cache: &CalibrationCache, instrument_id: &str, device_name: &str) -> Self {
        let began_with = cache.stored(instrument_id, device_name).cloned();
        Self {
            instrument_id: instrument_id.to_string(),
            device_name: device_name.to_string(),
            wrote: began_with.clone(),
            began_with,
        }
    }

    /// The session's estimate so far (`None`: it has none any more). The
    /// return is whether the cache changed.
    pub fn hand_over(&mut self, cache: &mut CalibrationCache, estimate: Option<&crate::lag_evidence::LagEstimate>) -> bool {
        let now = now_secs();
        let there = cache.stored(&self.instrument_id, &self.device_name).cloned();
        if there != self.wrote {
            self.began_with = there.clone();
        }
        let next = match estimate {
            Some(estimate) => absorb(self.began_with.as_ref(), estimate, now).0,
            None => self.began_with.clone(),
        };
        self.wrote = next.clone();
        if next == there {
            return false;
        }
        match next {
            Some(entry) => cache.put(&self.instrument_id, &self.device_name, entry),
            None => cache.clear(&self.instrument_id, &self.device_name),
        }
        true
    }
}

/// In-memory cache keyed on `(instrument_id, device_name)`. The instrument
/// id matches `Instrument::id()` (kebab-case); the device name matches
/// whatever cpal returned for the active input device.
#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct CalibrationCache {
    /// Flat list for serialization friendliness. We index into it via
    /// `lookup` so lookups are O(n) — n is small (one entry per
    /// instrument × device combo the user has tried, realistically
    /// under 20).
    pub entries: Vec<CachedPair>,
}

/// One entry in the on-disk cache. Flattened so the JSON shape is
/// stable when we add fields (additive only — never rename).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CachedPair {
    pub instrument_id: String,
    pub device_name: String,
    pub entry: CalibrationEntry,
}

impl CalibrationCache {
    /// The lag believed for an `(instrument, device)` pair: what a session
    /// is seeded with and what Settings shows. `None` when the pair isn't
    /// cached, when the entry has expired past the 30-day TTL, or when it
    /// only carries a figure not yet believed (`unconfirmed`).
    pub fn lookup(&self, instrument_id: &str, device_name: &str) -> Option<&CalibrationEntry> {
        self.stored(instrument_id, device_name).filter(|entry| !entry.unconfirmed)
    }

    /// The entry for the pair as it is stored, believed or not, unless it
    /// has expired. What a session's writer goes on from.
    pub fn stored(&self, instrument_id: &str, device_name: &str) -> Option<&CalibrationEntry> {
        let now = now_secs();
        self.entries
            .iter()
            .find(|p| p.instrument_id == instrument_id && p.device_name == device_name)
            .map(|p| &p.entry)
            .filter(|entry| now.saturating_sub(entry.last_updated_secs) < CALIBRATION_TTL_SECS)
    }

    /// Write a calibration result for `(instrument, device)`. Replaces
    /// any prior entry for the same pair. Caller is expected to gate on
    /// `confidence >= PERSIST_CONFIDENCE_THRESHOLD`; we don't re-check
    /// here because the timing-analysis thread has more context (e.g.
    /// "the cached value matches what we just learned, no need to
    /// rewrite").
    #[allow(dead_code)]
    pub fn insert(
        &mut self,
        instrument_id: String,
        device_name: String,
        offset_ms: f64,
        confidence: f64,
    ) {
        let entry = CalibrationEntry {
            offset_ms,
            confidence,
            last_updated_secs: now_secs(),
            ..CalibrationEntry::default()
        };
        self.put(&instrument_id, &device_name, entry);
    }

    /// Store `entry` for `(instrument, device)` as it is, in place of any
    /// other.
    pub fn put(&mut self, instrument_id: &str, device_name: &str, entry: CalibrationEntry) {
        if let Some(existing) = self
            .entries
            .iter_mut()
            .find(|p| p.instrument_id == instrument_id && p.device_name == device_name)
        {
            existing.entry = entry;
        } else {
            self.entries.push(CachedPair {
                instrument_id: instrument_id.to_string(),
                device_name: device_name.to_string(),
                entry,
            });
        }
    }

    /// Forget the cached calibration for a specific `(instrument, device)`
    /// pair — wired to the "Recalibrate" button in Settings. The next
    /// session for that pair re-converges from scratch.
    pub fn clear(&mut self, instrument_id: &str, device_name: &str) {
        self.entries
            .retain(|p| !(p.instrument_id == instrument_id && p.device_name == device_name));
    }

    /// Forget everything. Exposed for tests and for the "factory reset"
    /// settings option (not surfaced in UI yet but useful for support).
    #[allow(dead_code)]
    pub fn clear_all(&mut self) {
        self.entries.clear();
    }

    /// Drop entries older than 30 days. Called on app startup so the
    /// on-disk store doesn't accumulate stale entries from instruments
    /// the user no longer plays. Returns the number of evicted entries
    /// for logging.
    pub fn evict_expired(&mut self) -> usize {
        let now = now_secs();
        let before = self.entries.len();
        self.entries
            .retain(|p| now.saturating_sub(p.entry.last_updated_secs) < CALIBRATION_TTL_SECS);
        before - self.entries.len()
    }
}

/// Current unix epoch seconds. Falls back to 0 on the (effectively
/// impossible) clock-before-epoch case so we don't panic.
fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub type SharedCalibrationCache = Arc<Mutex<CalibrationCache>>;

pub fn create_shared_calibration_cache() -> SharedCalibrationCache {
    Arc::new(Mutex::new(CalibrationCache::default()))
}

/// Persist the current cache snapshot into the `settings.json` store.
/// Best-effort — a failure here is logged but never bubbled. The in-
/// memory cache stays authoritative until the next launch.
///
/// Only entries whose `confidence >= PERSIST_CONFIDENCE_THRESHOLD` are
/// written to disk — low-confidence offsets aren't trustworthy enough
/// to bootstrap a future session and are silently dropped here.
pub fn persist_to_store(cache: &CalibrationCache, app_handle: &tauri::AppHandle) {
    use tauri_plugin_store::StoreExt;
    // Filter to entries that met the confidence threshold before
    // serializing. The in-memory cache is unchanged — only the
    // on-disk snapshot is restricted.
    let to_persist = CalibrationCache {
        entries: cache
            .entries
            .iter()
            .filter(|p| p.entry.confidence >= PERSIST_CONFIDENCE_THRESHOLD)
            .cloned()
            .collect(),
    };
    if let Ok(store) = app_handle.store("settings.json") {
        match serde_json::to_value(&to_persist) {
            Ok(json) => {
                store.set("calibrationCache", json);
            }
            Err(e) => {
                eprintln!("[calibration_cache] failed to serialize: {e}");
            }
        }
    }
}

/// Hydrate the cache from `settings.json` at app startup. Returns the
/// number of expired entries evicted (logged by the caller for
/// diagnostics). Silent no-op if the store is unreachable or the key
/// is absent — first launch is the common case.
pub fn load_from_store(app_handle: &tauri::AppHandle) -> CalibrationCache {
    use tauri_plugin_store::StoreExt;
    let mut cache = match app_handle.store("settings.json") {
        Ok(store) => match store.get("calibrationCache") {
            Some(v) => serde_json::from_value::<CalibrationCache>(v).unwrap_or_default(),
            None => CalibrationCache::default(),
        },
        Err(_) => CalibrationCache::default(),
    };
    let evicted = cache.evict_expired();
    if evicted > 0 {
        eprintln!(
            "[calibration_cache] evicted {} expired entries on startup",
            evicted
        );
        // Write back the trimmed cache so the next launch doesn't redo
        // this work. Best-effort.
        persist_to_store(&cache, app_handle);
    }
    cache
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(offset: f64, age_secs: u64) -> CalibrationEntry {
        CalibrationEntry {
            offset_ms: offset,
            confidence: 0.98,
            last_updated_secs: now_secs().saturating_sub(age_secs),
            ..CalibrationEntry::default()
        }
    }

    #[test]
    fn lookup_misses_for_unknown_pair() {
        let cache = CalibrationCache::default();
        assert!(cache.lookup("bass", "Scarlett 2i2").is_none());
    }

    #[test]
    fn insert_then_lookup_roundtrips() {
        let mut cache = CalibrationCache::default();
        cache.insert("bass".into(), "Scarlett".into(), 25.0, 0.97);
        let hit = cache.lookup("bass", "Scarlett").expect("must hit");
        assert!((hit.offset_ms - 25.0).abs() < 1e-9);
        assert!((hit.confidence - 0.97).abs() < 1e-9);
    }

    #[test]
    fn insert_replaces_existing_pair() {
        let mut cache = CalibrationCache::default();
        cache.insert("bass".into(), "Scarlett".into(), 25.0, 0.97);
        cache.insert("bass".into(), "Scarlett".into(), 32.0, 0.99);
        let hit = cache.lookup("bass", "Scarlett").expect("must hit");
        assert!((hit.offset_ms - 32.0).abs() < 1e-9);
        // Only one entry should exist.
        assert_eq!(cache.entries.len(), 1);
    }

    #[test]
    fn lookup_skips_expired_entries() {
        let mut cache = CalibrationCache::default();
        cache.entries.push(CachedPair {
            instrument_id: "bass".into(),
            device_name: "Scarlett".into(),
            entry: entry(25.0, CALIBRATION_TTL_SECS + 60), // 1 min past TTL
        });
        assert!(cache.lookup("bass", "Scarlett").is_none());
    }

    #[test]
    fn evict_drops_expired_only() {
        let mut cache = CalibrationCache::default();
        cache.entries.push(CachedPair {
            instrument_id: "bass".into(),
            device_name: "Scarlett".into(),
            entry: entry(25.0, CALIBRATION_TTL_SECS + 60),
        });
        cache.entries.push(CachedPair {
            instrument_id: "drums".into(),
            device_name: "MacBook Mic".into(),
            entry: entry(8.0, 100),
        });
        let evicted = cache.evict_expired();
        assert_eq!(evicted, 1);
        assert_eq!(cache.entries.len(), 1);
        assert_eq!(cache.entries[0].instrument_id, "drums");
    }

    #[test]
    fn clear_targets_one_pair() {
        let mut cache = CalibrationCache::default();
        cache.insert("bass".into(), "A".into(), 25.0, 0.97);
        cache.insert("bass".into(), "B".into(), 30.0, 0.97);
        cache.insert("drums".into(), "A".into(), 5.0, 0.97);
        cache.clear("bass", "A");
        assert!(cache.lookup("bass", "A").is_none());
        // Same instrument on a different device survives.
        assert!(cache.lookup("bass", "B").is_some());
        // Different instrument on the cleared device survives.
        assert!(cache.lookup("drums", "A").is_some());
    }

    #[test]
    fn different_devices_share_instrument_independently() {
        let mut cache = CalibrationCache::default();
        cache.insert("bass".into(), "MacBook Mic".into(), 10.0, 0.97);
        cache.insert("bass".into(), "Scarlett".into(), 25.0, 0.97);
        let macbook = cache.lookup("bass", "MacBook Mic").unwrap();
        let scarlett = cache.lookup("bass", "Scarlett").unwrap();
        assert_ne!(macbook.offset_ms, scarlett.offset_ms);
    }

    #[test]
    fn serializes_round_trip() {
        let mut cache = CalibrationCache::default();
        cache.insert("bass".into(), "Scarlett".into(), 25.0, 0.97);
        let json = serde_json::to_string(&cache).expect("serialize");
        let parsed: CalibrationCache = serde_json::from_str(&json).expect("deserialize");
        assert_eq!(parsed.entries, cache.entries);
    }

    // ── What a session's estimate does to the entry ─────────────────────

    use crate::lag_evidence::{LagEstimate, LagSource};

    fn measured(offset_ms: f64, notes: u32) -> LagEstimate {
        LagEstimate { offset_ms, spread_ms: 8.0, notes, source: LagSource::Matched }
    }

    fn stored(offset_ms: f64, sessions: u32) -> CalibrationEntry {
        CalibrationEntry { offset_ms, confidence: 1.0, last_updated_secs: 1_000, sessions, pending: None, unconfirmed: false }
    }

    fn from_the_click(offset_ms: f64, notes: u32) -> LagEstimate {
        LagEstimate { source: LagSource::Click, ..measured(offset_ms, notes) }
    }

    #[test]
    fn the_first_estimate_is_adopted() {
        let (entry, did) = absorb(None, &measured(42.0, 60), 5_000);
        assert_eq!(did, Absorbed::Adopted);
        assert_eq!(entry, Some(CalibrationEntry { last_updated_secs: 5_000, ..stored(42.0, 1) }));
    }

    #[test]
    fn an_estimate_that_agrees_moves_the_entry_part_of_the_way() {
        // The second session: half-way. The mean of the two.
        let (entry, did) = absorb(Some(&stored(40.0, 1)), &measured(48.0, 60), 5_000);
        assert_eq!(did, Absorbed::Refined);
        let entry = entry.unwrap();
        assert!((entry.offset_ms - 44.0).abs() < 1e-9);
        assert_eq!((entry.sessions, entry.last_updated_secs), (2, 5_000));
        // The tenth: a quarter of the way, no less.
        let (entry, _) = absorb(Some(&stored(40.0, 9)), &measured(48.0, 60), 5_000);
        assert!((entry.unwrap().offset_ms - 42.0).abs() < 1e-9);
        // An entry from before estimates were kept counts as one session.
        let (entry, _) = absorb(Some(&stored(40.0, 0)), &measured(48.0, 60), 5_000);
        assert!((entry.unwrap().offset_ms - 44.0).abs() < 1e-9);
    }

    #[test]
    fn one_session_cannot_move_a_settled_entry_far() {
        // The worst a single session can do to an entry several sessions
        // old: the edge of "near", a quarter of the way. And it is noted as
        // a disagreement, not taken as agreement.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(65.0, 2_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let entry = entry.unwrap();
        assert!((entry.offset_ms - 46.25).abs() < 1e-9);
        assert_eq!(entry.pending, Some(PendingLag { offset_ms: 65.0, notes: 2_000, sessions: 1 }));
        // A millisecond further and it does not move at all.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(66.0, 2_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let entry = entry.unwrap();
        assert_eq!((entry.offset_ms, entry.sessions, entry.last_updated_secs), (40.0, 6, 1_000));
        assert_eq!(entry.pending, Some(PendingLag { offset_ms: 66.0, notes: 2_000, sessions: 1 }));
        // The session after it, back where the player usually is, undoes
        // most of the first case and forgets the disagreement.
        let (moved, _) = absorb(Some(&stored(40.0, 6)), &measured(65.0, 2_000), 5_000);
        let (back, did) = absorb(moved.as_ref(), &measured(40.0, 200), 6_000);
        assert_eq!(did, Absorbed::Refined);
        let back = back.unwrap();
        assert!((back.offset_ms - 40.0).abs() < 5.0, "{back:?}");
        assert_eq!(back.pending, None);
    }

    #[test]
    fn a_change_of_eighteen_milliseconds_is_followed_in_two_sessions() {
        // The buffer size went up. Blending alone would take five sessions
        // to come within 5 ms.
        let (first, did) = absorb(Some(&stored(40.0, 6)), &measured(58.0, 70), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert!((first.as_ref().unwrap().offset_ms - 44.5).abs() < 1e-9);
        let (second, did) = absorb(first.as_ref(), &measured(59.0, 70), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((second.unwrap().offset_ms - 58.5).abs() < 1e-9);
    }

    #[test]
    fn the_clicks_reading_is_believed_only_when_two_sessions_agree() {
        // Nothing stored: noted, and no reader is given it.
        let (first, did) = absorb(None, &from_the_click(130.0, 80), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let first = first.unwrap();
        assert!(first.unconfirmed);
        let mut cache = CalibrationCache::default();
        cache.put("guitar", "default", CalibrationEntry { last_updated_secs: now_secs(), ..first.clone() });
        assert!(cache.lookup("guitar", "default").is_none(), "a session would be seeded with one session's guess");
        assert!(cache.stored("guitar", "default").is_some());
        // The next session says the same: believed.
        let (second, did) = absorb(Some(&first), &from_the_click(134.0, 80), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert_eq!(second, Some(CalibrationEntry { last_updated_secs: 6_000, ..stored(132.0, 1) }));
        // The next session says something else: the first is forgotten.
        let (other, did) = absorb(Some(&first), &from_the_click(60.0, 80), 6_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(other.unwrap().pending.unwrap(), PendingLag { offset_ms: 60.0, notes: 80, sessions: 1 });
        // The matcher's own notes, when it can follow, are adopted at once.
        let (adopted, did) = absorb(Some(&first), &measured(45.0, 40), 6_000);
        assert_eq!(did, Absorbed::Adopted);
        assert_eq!(adopted, Some(CalibrationEntry { last_updated_secs: 6_000, ..stored(45.0, 1) }));
    }

    #[test]
    fn the_clicks_reading_never_replaces_a_stored_lag_from_one_session() {
        // 100 ms out and a thousand notes: one figure played between the
        // clicks all session reads exactly so.
        let (first, did) = absorb(Some(&stored(40.0, 6)), &from_the_click(140.0, 1_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(first.as_ref().unwrap().offset_ms, 40.0);
        let (second, did) = absorb(first.as_ref(), &from_the_click(138.0, 200), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((second.unwrap().offset_ms - 139.0).abs() < 1.0);
        // Near the stored lag it moves nothing either, in the 10 to 25 ms
        // band where the matcher's notes would.
        let (near, did) = absorb(Some(&stored(40.0, 6)), &from_the_click(60.0, 1_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(near.unwrap().offset_ms, 40.0);
        // And where it agrees there is nothing to do.
        assert_eq!(absorb(Some(&stored(40.0, 6)), &from_the_click(45.0, 1_000), 5_000), (Some(stored(40.0, 6)), Absorbed::Agreed));
    }

    #[test]
    fn a_disagreement_two_sessions_agree_on_replaces_the_entry() {
        let (first, did) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 70), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let (second, did) = absorb(first.as_ref(), &measured(79.0, 70), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        let second = second.unwrap();
        assert!((second.offset_ms - 77.0).abs() < 1e-9);
        assert_eq!((second.sessions, second.pending.clone(), second.last_updated_secs), (1, None, 6_000));
        // Two short sessions that agree are not yet enough notes.
        let (first, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 40), 5_000);
        let (second, did) = absorb(first.as_ref(), &measured(75.0, 40), 6_000);
        assert_eq!(second.as_ref().unwrap().pending.as_ref().unwrap().sessions, 2);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(second.as_ref().unwrap().offset_ms, 40.0);
        let (third, did) = absorb(second.as_ref(), &measured(75.0, 40), 7_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((third.unwrap().offset_ms - 75.0).abs() < 1e-9);
    }

    #[test]
    fn no_single_session_replaces_the_entry_however_far_out_or_long() {
        // 100 ms out and five thousand notes: one figure between the clicks
        // from the first note to the last reads exactly so, once the
        // matcher's calibration has walked onto it.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(140.0, 5_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(entry.as_ref().unwrap().offset_ms, 40.0);
        // The next session on the click forgets it.
        let (entry, did) = absorb(entry.as_ref(), &measured(41.0, 100), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(entry.unwrap().pending, None);
    }

    #[test]
    fn a_second_session_nearer_the_noted_figure_than_the_stored_one_replaces() {
        // 40 stored, 58 noted (and the entry moved to 44.5). A session at 57
        // is within "agrees" of the stored lag as well; it is the noted
        // figure it confirms.
        let (first, _) = absorb(Some(&stored(40.0, 6)), &measured(58.0, 70), 5_000);
        let (second, did) = absorb(first.as_ref(), &measured(57.0, 70), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((second.unwrap().offset_ms - 57.5).abs() < 1e-9);
        // A session at 50, nearer the stored 44.5: that is refined, and the
        // noted figure forgotten.
        let (second, did) = absorb(first.as_ref(), &measured(50.0, 70), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(second.unwrap().pending, None);
    }

    #[test]
    fn disagreements_that_do_not_agree_with_each_other_never_add_up() {
        let mut entry = Some(stored(40.0, 6));
        for (i, offset) in [75.0, 110.0, 5.0, 90.0, 70.0, 130.0].into_iter().enumerate() {
            let (next, did) = absorb(entry.as_ref(), &measured(offset, 100), 5_000 + i as u64);
            assert_eq!(did, Absorbed::Noted, "session {i}");
            entry = next;
        }
        assert_eq!(entry.as_ref().unwrap().offset_ms, 40.0);
        assert_eq!(entry.unwrap().pending.unwrap().sessions, 1);
    }

    #[test]
    fn a_near_estimate_forgets_a_noted_disagreement() {
        let (noted, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 100), 5_000);
        let (confirmed, did) = absorb(noted.as_ref(), &measured(41.0, 60), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(confirmed.as_ref().unwrap().pending, None);
        // So the same disagreement a week later starts from nothing.
        assert_eq!(absorb(confirmed.as_ref(), &measured(75.0, 100), 7_000).1, Absorbed::Noted);
    }

    #[test]
    fn a_figure_no_rig_has_changes_nothing() {
        for offset in [f64::NAN, f64::INFINITY, -30.0, 400.0] {
            let (entry, did) = absorb(Some(&stored(40.0, 3)), &measured(offset, 500), 5_000);
            assert_eq!(did, Absorbed::Refused, "{offset}");
            assert_eq!(entry, Some(stored(40.0, 3)));
            assert_eq!(absorb(None, &measured(offset, 500), 5_000), (None, Absorbed::Refused));
        }
    }

    #[test]
    fn an_entry_from_before_reads_and_a_new_one_reads_back() {
        let old = r#"{"entries":[{"instrument_id":"bass","device_name":"Scarlett","entry":{"offset_ms":31.5,"confidence":1.0,"last_updated_secs":99}}]}"#;
        let cache: CalibrationCache = serde_json::from_str(old).expect("the shape every install has stored");
        assert_eq!(cache.entries[0].entry, CalibrationEntry { offset_ms: 31.5, last_updated_secs: 99, ..stored(0.0, 0) });
        assert!(cache.entries[0].entry.last_updated_secs < now_secs() - CALIBRATION_TTL_SECS, "the fixture is expired, which this test is not about");
        let (noted, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 100), 5_000);
        let mut cache = CalibrationCache::default();
        cache.put("bass", "Scarlett", noted.unwrap());
        cache.put("bass", "default", absorb(None, &from_the_click(130.0, 80), 5_000).0.unwrap());
        let json = serde_json::to_string(&cache).unwrap();
        let parsed: CalibrationCache = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.entries, cache.entries);
        assert!(parsed.entries[1].entry.unconfirmed);
        // A believed entry with nothing noted is stored in the old shape.
        let mut plain = CalibrationCache::default();
        plain.put("bass", "Scarlett", stored(40.0, 0));
        assert_eq!(
            serde_json::to_string(&plain).unwrap(),
            r#"{"entries":[{"instrument_id":"bass","device_name":"Scarlett","entry":{"offset_ms":40.0,"confidence":1.0,"last_updated_secs":1000,"sessions":0}}]}"#
        );
    }

    #[test]
    fn a_session_counts_once_however_often_it_hands_its_estimate_over() {
        let mut cache = CalibrationCache::default();
        cache.put("guitar", "Scarlett", CalibrationEntry { last_updated_secs: now_secs(), ..stored(40.0, 1) });
        let mut writer = SessionWriter::new(&cache, "guitar", "Scarlett");
        for (offset, notes) in [(52.0, 32), (50.0, 96), (50.0, 160), (48.0, 224)] {
            writer.hand_over(&mut cache, Some(&measured(offset, notes)));
        }
        let entry = cache.lookup("guitar", "Scarlett").unwrap();
        assert!((entry.offset_ms - 44.0).abs() < 1e-9, "half-way to the last estimate, once: {entry:?}");
        assert_eq!(entry.sessions, 2);
        // The session loses its estimate: the entry is as it began.
        assert!(writer.hand_over(&mut cache, None));
        let entry = cache.lookup("guitar", "Scarlett").unwrap();
        assert_eq!((entry.offset_ms, entry.sessions), (40.0, 1));
        assert!(!writer.hand_over(&mut cache, None), "nothing to change");
    }

    #[test]
    fn a_session_with_nothing_stored_adopts_and_can_take_it_back() {
        let mut cache = CalibrationCache::default();
        let mut writer = SessionWriter::new(&cache, "guitar", "default");
        assert!(writer.hand_over(&mut cache, Some(&measured(55.0, 40))));
        assert_eq!(cache.lookup("guitar", "default").unwrap().offset_ms, 55.0);
        assert!(writer.hand_over(&mut cache, Some(&measured(57.0, 104))));
        assert_eq!(cache.lookup("guitar", "default").unwrap().offset_ms, 57.0);
        assert!(writer.hand_over(&mut cache, None));
        assert!(cache.lookup("guitar", "default").is_none());
        assert!(cache.entries.is_empty());
    }

    #[test]
    fn recalibrate_in_the_middle_of_a_session_is_not_undone_by_it() {
        let mut cache = CalibrationCache::default();
        cache.put("guitar", "Scarlett", CalibrationEntry { last_updated_secs: now_secs(), ..stored(90.0, 5) });
        let mut writer = SessionWriter::new(&cache, "guitar", "Scarlett");
        assert!(writer.hand_over(&mut cache, Some(&measured(45.0, 60))), "noted against 90");
        assert_eq!(cache.lookup("guitar", "Scarlett").unwrap().offset_ms, 90.0);
        // The player presses Recalibrate.
        cache.clear("guitar", "Scarlett");
        assert!(writer.hand_over(&mut cache, Some(&measured(45.0, 124))));
        let entry = cache.lookup("guitar", "Scarlett").unwrap();
        assert_eq!((entry.offset_ms, entry.sessions, entry.pending.clone()), (45.0, 1, None), "adopted, not the 90 back");
        // Another instrument on the same input is not this session's.
        assert!(cache.lookup("bass", "Scarlett").is_none());
    }

    #[test]
    fn an_entry_past_its_thirty_days_is_nothing_stored() {
        let mut cache = CalibrationCache::default();
        cache.put("guitar", "Scarlett", CalibrationEntry {
            last_updated_secs: now_secs() - CALIBRATION_TTL_SECS - 60,
            ..stored(90.0, 5)
        });
        let mut writer = SessionWriter::new(&cache, "guitar", "Scarlett");
        assert!(writer.hand_over(&mut cache, Some(&measured(45.0, 60))));
        assert_eq!(cache.lookup("guitar", "Scarlett").unwrap().offset_ms, 45.0);
        assert_eq!(cache.entries.len(), 1);
    }
}
