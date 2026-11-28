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
    /// How many sessions' estimates are in `offset_ms` ([`absorb`]). 0 on a
    /// weak entry: one written before estimates were kept (the 16-note
    /// figure), or adopted from a provisional estimate.
    #[serde(default)]
    pub sessions: u32,
    /// A figure that disagrees with `offset_ms`, measured since and not yet
    /// believed; or, after a replacement made from one session, the lag it
    /// replaced, as the figure to come back to ([`absorb`]).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending: Option<PendingLag>,
    /// How far this player's sessions have been landing from the stored lag,
    /// ms (a running root mean square over the sessions that refined it).
    /// What "agrees" and "large" mean is scaled by it ([`bands`]). 0: not
    /// known yet.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub wander_ms: f64,
    /// Nothing is believed for this rig yet: the entry only carries
    /// `pending`, and no reader is given it ([`CalibrationCache::lookup`]).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub unconfirmed: bool,
}

fn is_zero(v: &f64) -> bool {
    *v == 0.0
}

/// A lag that disagrees with the stored one, and how much stands behind it.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct PendingLag {
    pub offset_ms: f64,
    /// Notes behind it, over all the sessions that agreed on it.
    pub notes: u32,
    /// Sessions that agreed on it.
    pub sessions: u32,
    /// Unix epoch seconds of the last of them.
    #[serde(default)]
    pub noted_secs: u64,
    /// How far from the stored lag it was when first noted, ms. If no later
    /// session confirms it, that was the player wandering ([`bands`]).
    #[serde(default)]
    pub apart_ms: f64,
    /// On the lag a one-session replacement replaced (kept as the figure to
    /// come back to): that entry's wander, the replacing session counted in
    /// it as one far day. A session that comes back restores it. 0: none.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub wander_ms: f64,
}

/// A session's estimate this near the stored lag agrees with it, ms, and
/// refines it. It has to hold a player's ordinary day-to-day lean and the
/// estimate's own error, or every other session would be a disagreement.
/// For a steady player; wider for one whose sessions wander ([`bands`]).
pub const AGREES_MS: f64 = 15.0;
/// Up to this far the stored lag still moves a part of the way towards a
/// session that disagrees, ms. Past it the disagreement is large: the stored
/// lag does not move, and is replaced or left. 25 ms is under any step
/// between two rigs that matters to a reader (the grid gives a cache up from
/// 25 ms over the detector's delay; a Take stops trusting it at 40).
pub const NEAR_MS: f64 = 25.0;
/// What a player's sessions are taken to wander by before any have been
/// seen, ms, and the wander at which the bands are as given: half as wide
/// again at 9 ms, twice as wide from 12.
pub const WANDER_MS: f64 = 6.0;
/// How wide the bands get, at the most.
pub const BANDS_WIDEN_TO: f64 = 2.0;

/// `(agrees, near)` for an entry: [`AGREES_MS`] and [`NEAR_MS`], widened for
/// a player whose sessions have been landing further from the stored lag
/// than [`WANDER_MS`]. How much a player's lean moves from one day to the
/// next is not something anybody has measured; it is measured here, per
/// player and rig, and a disagreement is judged against it. A session 30 ms
/// out is another rig for a player who is always within 5, and an ordinary
/// Tuesday for one who is within 15.
pub fn bands(entry: &CalibrationEntry) -> (f64, f64) {
    let wander = if entry.wander_ms > 0.0 { entry.wander_ms } else { WANDER_MS };
    let widen = (wander / WANDER_MS).clamp(1.0, BANDS_WIDEN_TO);
    (AGREES_MS * widen, NEAR_MS * widen)
}

/// The least a session moves the stored lag towards its own estimate once
/// there are several in it: an average over about the last four sessions.
/// The first sessions are a plain mean (1/2, 1/3, 1/4).
pub const SESSION_GAIN_FLOOR: f64 = 0.25;
/// What a session moves a weak entry by: one written from 16 notes (before
/// estimates were kept, or a provisional one). `sessions` 0 marks it.
pub const WEAK_ENTRY_GAIN: f64 = 0.75;
/// How near each other two disagreeing estimates must be to count as the
/// same disagreement, ms.
pub const PENDING_AGREES_MS: f64 = 15.0;
/// How long a noted disagreement waits for a second session to confirm it.
pub const PENDING_TTL_SECS: u64 = 7 * 24 * 60 * 60;
/// How many notes a disagreement needs behind it, over the sessions that
/// agree on it, before it replaces the stored lag.
pub const REPLACE_AFTER_NOTES: u32 = 96;
/// The matcher's window at its widest, ms. A disagreement larger than this
/// did not come from notes the matcher could pair from where it was seeded:
/// its calibration walked there, or the click's reading found it.
pub const MATCHER_WINDOW_MS: f64 = 80.0;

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
    /// It disagrees, by enough and with enough behind it: it is the entry.
    Replaced,
    /// Evidence that can only confirm (the click's reading, fine-grid notes,
    /// a provisional estimate) agrees with the stored lag: the entry is kept
    /// from running out, and not moved.
    Agreed,
    /// Evidence too weak for what it would have to do (a provisional or
    /// fine-grid estimate that disagrees with the stored lag, or one where
    /// only a figure not yet believed is stored): nothing changed.
    Unused,
    /// Not a figure a rig can have: nothing changed.
    Refused,
}

/// The entry after a session that began with `stored` and measured
/// `estimate`. One estimate a session: a session that hands over a growing
/// estimate absorbs each into the entry it BEGAN with ([`SessionWriter`]).
///
/// **Slowly, while they agree.** Within [`AGREES_MS`] the stored lag moves
/// towards the estimate by `1 / (sessions + 1)`, at least
/// [`SESSION_GAIN_FLOOR`]. Up to [`NEAR_MS`] it moves the same and the
/// disagreement is noted. So a session that is merely off (a tired player, a
/// different chair) moves an entry with four sessions in it a quarter of
/// [`NEAR_MS`] at the very most (6.25 ms for a steady player), and the next
/// ones bring it back. Both distances are per player ([`bands`]).
///
/// **At once, when the rig has moved.** A disagreement past [`NEAR_MS`] with
/// [`REPLACE_AFTER_NOTES`] notes behind it replaces the stored lag. An
/// estimate only exists when its notes are tight and steady, so this is a
/// large, consistent disagreement over enough notes: another interface
/// behind the same name, a buffer size, a Bluetooth output. (A whole session
/// played 30 ms behind on the same rig measures exactly the same and is
/// taken the same way; the session after it takes it back.) With fewer
/// notes it is noted, and a later session that agrees with it
/// ([`PENDING_AGREES_MS`], within [`PENDING_TTL_SECS`]) adds to it. Two
/// sessions that say the same replace, also where the first was only a
/// little out (past [`AGREES_MS`]) and had moved the stored lag towards it:
/// a change of 20 ms is followed in two sessions, not five.
///
/// **Weaker evidence does less.**
/// * A disagreement larger than the matcher's window
///   ([`MATCHER_WINDOW_MS`]), and anything read against the click
///   (`LagSource::Click`): one note a beat on one off-beat position, all
///   session, reads as a slower rig by that much. Such a figure can only
///   read LATER than the rig is. So towards an earlier lag it replaces at
///   once as above, and towards a later one only when a second session
///   agrees. The click's reading never moves the stored lag part of the
///   way, and with nothing stored it is only noted (`unconfirmed`) until a
///   second session agrees.
/// * Fine-grid notes (`LagSource::FineGrid`) keep a stored lag they agree
///   with from running out, without moving it, and do nothing otherwise.
/// * A provisional estimate (under `ESTIMATE_MIN_NOTES` notes) is adopted
///   when nothing at all is stored, as a weak entry; where a lag is stored
///   it does what fine-grid notes do.
pub fn absorb(
    stored: Option<&CalibrationEntry>,
    estimate: &crate::lag_evidence::LagEstimate,
    now_secs: u64,
) -> (Option<CalibrationEntry>, Absorbed) {
    use crate::lag_evidence::{LagSource, ESTIMATE_MIN_NOTES, LAG_RANGE_MS};
    let measured = estimate.offset_ms;
    if !measured.is_finite() || !(LAG_RANGE_MS.0..=LAG_RANGE_MS.1).contains(&measured) || estimate.notes == 0 {
        return (stored.cloned(), Absorbed::Refused);
    }
    let unused = || (stored.cloned(), Absorbed::Unused);
    let fresh = |offset_ms: f64, sessions: u32| CalibrationEntry {
        offset_ms,
        confidence: 1.0,
        last_updated_secs: now_secs,
        sessions,
        pending: None,
        wander_ms: 0.0,
        unconfirmed: false,
    };
    let provisional = (estimate.notes as usize) < ESTIMATE_MIN_NOTES;
    let Some(believed) = stored.filter(|e| !e.unconfirmed && e.offset_ms.is_finite()) else {
        return match estimate.source {
            LagSource::Matched if provisional && stored.is_some() => unused(),
            LagSource::Matched => (Some(fresh(measured, if provisional { 0 } else { 1 })), Absorbed::Adopted),
            LagSource::FineGrid => unused(),
            LagSource::Click if provisional => unused(),
            LagSource::Click => {
                let pending = noted(stored, estimate, now_secs, 0.0);
                if pending.sessions >= 2 && pending.notes >= REPLACE_AFTER_NOTES {
                    (Some(fresh(pending.offset_ms, pending.sessions)), Absorbed::Replaced)
                } else {
                    (Some(CalibrationEntry { unconfirmed: true, pending: Some(pending), ..fresh(measured, 0) }), Absorbed::Noted)
                }
            }
        };
    };
    let apart = measured - believed.offset_ms;
    let (agrees_ms, near_ms) = bands(believed);
    // Evidence that can only say "still here": a provisional estimate, and
    // fine-grid notes. Agreeing, it keeps the entry from running out.
    let confirms_only = provisional || estimate.source == LagSource::FineGrid;
    if confirms_only && apart.abs() > agrees_ms {
        return unused();
    }
    let pending = noted(stored, estimate, now_secs, apart);
    // A disagreement noted before that this session does not repeat was not
    // the rig: it was the player, and counts towards their wander (unless it
    // was further out than any wander is taken to be).
    let unrepeated = believed
        .pending
        .as_ref()
        .filter(|_| pending.sessions == 1)
        .map(|p| p.apart_ms)
        .filter(|a| *a != 0.0 && a.abs() <= NEAR_MS * BANDS_WIDEN_TO);
    let wander_with = |also: Option<f64>| {
        let mut squared = if believed.wander_ms > 0.0 { believed.wander_ms } else { WANDER_MS }.powi(2);
        for out in [unrepeated, also].into_iter().flatten() {
            // No one session counts for more than twice the wander so far:
            // a single day far out is not a habit.
            let out = out.abs().min(2.0 * squared.sqrt());
            squared = 0.75 * squared + 0.25 * out * out;
        }
        if unrepeated.is_none() && also.is_none() { believed.wander_ms } else { squared.sqrt() }
    };
    // The stored lag moved towards this session.
    let moved = || {
        let gain = match believed.sessions {
            0 => WEAK_ENTRY_GAIN,
            sessions => (1.0 / (sessions as f64 + 1.0)).max(SESSION_GAIN_FLOOR),
        };
        fresh(believed.offset_ms + gain * apart, believed.sessions.saturating_add(1))
    };
    let matched = estimate.source == LagSource::Matched;
    let repeats = pending.sessions > 1;
    // Inside "agrees" a session still confirms a noted figure when it is
    // nearer that than the stored lag (which the first session moved).
    let nearer_the_noted = believed.pending.as_ref().is_some_and(|p| (p.offset_ms - measured).abs() < apart.abs());
    if confirms_only || (apart.abs() <= agrees_ms && !matched && !(repeats && nearer_the_noted)) {
        // The rig is still where the stored figure says: the entry is kept
        // from running out. It is not moved: the click's reading is the
        // weaker one, fine-grid notes are paired inside a window so narrow
        // that their median leans, and a provisional estimate is a few
        // notes. A noted figure this is nearer to than to the stored one
        // stays noted; any other is forgotten.
        let kept = believed.pending.clone().filter(|_| nearer_the_noted);
        let wander_ms = if kept.is_some() { believed.wander_ms } else { wander_with(None) };
        return (Some(CalibrationEntry { pending: kept, last_updated_secs: now_secs, wander_ms, ..believed.clone() }), Absorbed::Agreed);
    }
    if apart.abs() <= agrees_ms && !(repeats && nearer_the_noted) {
        return (Some(CalibrationEntry { wander_ms: wander_with(Some(apart)), ..moved() }), Absorbed::Refined);
    }
    let large = apart.abs() > near_ms;
    let could_be_a_figure = apart > 0.0 && (!matched || apart > MATCHER_WINDOW_MS);
    if pending.notes >= REPLACE_AFTER_NOTES && (repeats || (large && !could_be_a_figure)) {
        // What is known of how much the player wanders goes with them to
        // the new figure. One session alone may have been the player and
        // not the rig, and counts for what a far day can (12 ms).
        // Coming back to a figure kept from before restores what was known
        // there, that one session counted in it as a far day.
        let wander_ms = match &pending {
            _ if !repeats => believed.wander_ms.max(apart.abs().min(2.0 * WANDER_MS)),
            back if back.wander_ms > 0.0 => back.wander_ms,
            _ => believed.wander_ms,
        };
        // And the lag it replaced stays on record as the figure to come
        // back to: if the next session is there again, that one session was
        // the player, and it is taken back at once however wide their bands.
        let came_from = (!repeats).then(|| PendingLag {
            offset_ms: believed.offset_ms,
            // Short of enough by a session's least: any estimate at all
            // completes it, and the figure gone back to is that session's
            // as much as the old one.
            notes: REPLACE_AFTER_NOTES - crate::lag_evidence::ESTIMATE_MIN_NOTES as u32,
            sessions: 1,
            noted_secs: now_secs,
            apart_ms: 0.0,
            wander_ms: wander_with(Some(apart)),
        });
        return (
            Some(CalibrationEntry { wander_ms, pending: came_from, ..fresh(pending.offset_ms, pending.sessions) }),
            Absorbed::Replaced,
        );
    }
    let entry = if matched && !large {
        CalibrationEntry { pending: Some(pending), wander_ms: wander_with(None), ..moved() }
    } else {
        // The stored lag keeps its own date: a figure nobody has confirmed
        // for thirty days still runs out.
        CalibrationEntry { pending: Some(pending), wander_ms: wander_with(None), ..believed.clone() }
    };
    (Some(entry), Absorbed::Noted)
}

/// The disagreement on record after this estimate, `apart_ms` from the
/// stored lag: added to the one already noted when that is recent and says
/// the same, or in its place.
fn noted(stored: Option<&CalibrationEntry>, estimate: &crate::lag_evidence::LagEstimate, now_secs: u64, apart_ms: f64) -> PendingLag {
    let measured = estimate.offset_ms;
    let earlier = stored.and_then(|e| e.pending.as_ref()).filter(|p| {
        (p.offset_ms - measured).abs() <= PENDING_AGREES_MS && now_secs.saturating_sub(p.noted_secs) <= PENDING_TTL_SECS
    });
    match earlier {
        Some(earlier) => {
            let notes = earlier.notes.saturating_add(estimate.notes);
            PendingLag {
                offset_ms: (earlier.offset_ms * earlier.notes as f64 + measured * estimate.notes as f64) / notes as f64,
                notes,
                sessions: earlier.sessions.saturating_add(1),
                noted_secs: now_secs,
                apart_ms: earlier.apart_ms,
                wander_ms: earlier.wander_ms,
            }
        }
        None => PendingLag { offset_ms: measured, notes: estimate.notes, sessions: 1, noted_secs: now_secs, apart_ms, wander_ms: 0.0 },
    }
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

    /// Every pair with a lag that is believed, for the support listing. An
    /// entry that only carries a figure not yet believed is not a
    /// calibration, and a reader of this list cannot tell it from one.
    pub fn believed(&self) -> Vec<CachedPair> {
        let now = now_secs();
        self.entries
            .iter()
            .filter(|p| !p.entry.unconfirmed && now.saturating_sub(p.entry.last_updated_secs) < CALIBRATION_TTL_SECS)
            .cloned()
            .collect()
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

    fn from_the_click(offset_ms: f64, notes: u32) -> LagEstimate {
        LagEstimate { source: LagSource::Click, ..measured(offset_ms, notes) }
    }

    fn on_a_fine_grid(offset_ms: f64, notes: u32) -> LagEstimate {
        LagEstimate { source: LagSource::FineGrid, ..measured(offset_ms, notes) }
    }

    fn stored(offset_ms: f64, sessions: u32) -> CalibrationEntry {
        CalibrationEntry { offset_ms, confidence: 1.0, last_updated_secs: 1_000, sessions, pending: None, wander_ms: 0.0, unconfirmed: false }
    }

    /// A disagreement noted against the 40 ms most of these tests store.
    fn pending(offset_ms: f64, notes: u32, sessions: u32, noted_secs: u64) -> Option<PendingLag> {
        Some(PendingLag { offset_ms, notes, sessions, noted_secs, apart_ms: offset_ms - 40.0, wander_ms: 0.0 })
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
        // To the very edge of "agrees".
        let (entry, did) = absorb(Some(&stored(40.0, 9)), &measured(55.0, 60), 5_000);
        assert_eq!(did, Absorbed::Refined);
        assert!((entry.unwrap().offset_ms - 43.75).abs() < 1e-9);
    }

    #[test]
    fn a_weak_entry_gives_way_to_the_first_real_estimate() {
        // An entry from before estimates were kept: the 16-note figure.
        let (entry, did) = absorb(Some(&stored(40.0, 0)), &measured(48.0, 60), 5_000);
        assert_eq!(did, Absorbed::Refined);
        let entry = entry.unwrap();
        assert!((entry.offset_ms - 46.0).abs() < 1e-9, "three quarters of the way");
        assert_eq!(entry.sessions, 1);
    }

    #[test]
    fn a_provisional_estimate_only_fills_an_empty_entry() {
        // 20 notes: under the 32 an estimate takes.
        let (entry, did) = absorb(None, &measured(42.0, 20), 5_000);
        assert_eq!(did, Absorbed::Adopted);
        assert_eq!(entry, Some(CalibrationEntry { last_updated_secs: 5_000, ..stored(42.0, 0) }), "a weak entry");
        // Where anything is stored it does nothing: not refine, not note.
        assert_eq!(absorb(Some(&stored(90.0, 3)), &measured(42.0, 20), 5_000), (Some(stored(90.0, 3)), Absorbed::Unused));
        // Agreeing with what is stored, it says "still here" and no more.
        for there in [stored(40.0, 3), stored(40.0, 0)] {
            let kept = CalibrationEntry { last_updated_secs: 5_000, ..there.clone() };
            assert_eq!(absorb(Some(&there), &measured(42.0, 20), 5_000), (Some(kept), Absorbed::Agreed));
        }
        let (noted, _) = absorb(None, &from_the_click(130.0, 80), 5_000);
        assert_eq!(absorb(noted.as_ref(), &measured(42.0, 20), 6_000), (noted.clone(), Absorbed::Unused));
        assert_eq!(absorb(None, &from_the_click(130.0, 20), 5_000), (None, Absorbed::Unused));
    }

    #[test]
    fn one_session_that_is_merely_off_cannot_move_a_settled_entry_far() {
        // The worst a session short of a large disagreement can do to an
        // entry several sessions old: the edge of "near", a quarter of the
        // way. And it is noted as a disagreement.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(65.0, 2_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let entry = entry.unwrap();
        assert!((entry.offset_ms - 46.25).abs() < 1e-9);
        assert_eq!(entry.pending, pending(65.0, 2_000, 1, 5_000));
        // The session after it, back where the player usually is, undoes
        // most of it and forgets the disagreement.
        let (back, did) = absorb(Some(&entry), &measured(40.0, 200), 6_000);
        assert_eq!(did, Absorbed::Refined);
        let back = back.unwrap();
        assert!((back.offset_ms - 40.0).abs() < 5.0, "{back:?}");
        assert_eq!(back.pending, None);
    }

    #[test]
    fn a_change_of_twenty_milliseconds_is_followed_in_two_sessions() {
        // The buffer size went up. Blending alone would take four sessions
        // to come within 8 ms.
        let (first, did) = absorb(Some(&stored(40.0, 6)), &measured(60.0, 70), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert!((first.as_ref().unwrap().offset_ms - 45.0).abs() < 1e-9);
        let (second, did) = absorb(first.as_ref(), &measured(61.0, 70), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        let second = second.unwrap();
        assert!((second.offset_ms - 60.5).abs() < 1e-9);
        assert_eq!((second.sessions, second.pending.clone()), (2, None));
        // A second session that agrees with the stored lag after all (it
        // moved to 45): that is refined, and the noted figure forgotten.
        let (second, did) = absorb(first.as_ref(), &measured(52.0, 70), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(second.unwrap().pending, None);
    }

    #[test]
    fn a_large_consistent_disagreement_over_enough_notes_replaces_at_once() {
        // Another interface behind the same name: 35 ms slower.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 96), 5_000);
        assert_eq!(did, Absorbed::Replaced);
        let entry = entry.unwrap();
        assert_eq!((entry.offset_ms, entry.sessions, entry.last_updated_secs), (75.0, 1, 5_000));
        // It was the player after all: the next session is back at 40, and
        // so is the entry, at once, though 35 ms is no longer "large" for a
        // player who has just been 35 ms out.
        assert_eq!(bands(&entry).1, 50.0);
        let (back, did) = absorb(Some(&entry), &measured(41.0, 40), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        let back = back.unwrap();
        assert!((back.offset_ms - 40.0).abs() < 1.0);
        // And the bands with it: the far day counts once in the wander, as a
        // far day that is not repeated does (6 ms and one day 12 out: 7.9),
        // not as the 12 ms that doubles them.
        assert!((back.wander_ms - 63f64.sqrt()).abs() < 0.05, "{back:?}");
        assert!(bands(&back).1 < 35.0, "{:?}", bands(&back));
        // Back to where the session is, more than to where the entry was.
        // (The kept lag weighs 64 notes against the session's 200: 49.1.
        // Weighing a whole 96 it would be 48.1.)
        let (back, _) = absorb(Some(&entry), &measured(52.0, 200), 6_000);
        assert!((back.unwrap().offset_ms - (40.0 * 64.0 + 52.0 * 200.0) / 264.0).abs() < 0.01);
        // The click's reading of the old figure is a return too, not
        // agreement with the new one (30 ms is "agrees" at these bands).
        assert_eq!(absorb(Some(&entry), &from_the_click(45.0, 100), 6_000).1, Absorbed::Replaced);
        // It was the rig: the next session agrees, and the old lag is
        // forgotten without counting as the player's wander.
        let (stays, did) = absorb(Some(&entry), &measured(76.0, 40), 6_000);
        assert_eq!(did, Absorbed::Refined);
        let stays = stays.unwrap();
        assert_eq!(stays.pending, None);
        // 12 from the replacement, and this session 1 ms out: the old lag,
        // never repeated, is not a day of wander (it was not a session).
        assert!((stays.wander_ms - (0.75f64 * 144.0 + 0.25).sqrt()).abs() < 0.01, "{stays:?}");
        // And 35 ms faster.
        assert_eq!(absorb(Some(&stored(75.0, 6)), &measured(40.0, 96), 5_000).1, Absorbed::Replaced);
        // Not over fewer notes: noted, the stored lag where it was.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 95), 5_000);
        assert_eq!(did, Absorbed::Noted);
        let entry = entry.unwrap();
        assert_eq!((entry.offset_ms, entry.sessions, entry.last_updated_secs), (40.0, 6, 1_000));
        // The next session, short as well, agrees: together they are enough.
        let (entry, did) = absorb(Some(&entry), &measured(79.0, 95), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        let entry = entry.unwrap();
        assert!((entry.offset_ms - 77.0).abs() < 1e-9);
        assert_eq!(entry.sessions, 2);
        // Not when it is not large: 25 ms is still "near".
        assert_eq!(absorb(Some(&stored(40.0, 6)), &measured(65.0, 5_000), 5_000).1, Absorbed::Noted);
    }

    #[test]
    fn a_disagreement_repeated_is_not_the_players_wander() {
        // 20 ms out, then 21: the second says the same as the first, short
        // of enough notes to replace. That is a rig in question, not a day
        // the player wandered: the wander is not touched.
        let entry = CalibrationEntry { pending: pending(60.0, 40, 1, 5_000), ..stored(40.0, 6) };
        let (entry, did) = absorb(Some(&entry), &measured(61.0, 40), 6_000);
        assert_eq!(did, Absorbed::Noted);
        let entry = entry.unwrap();
        assert_eq!(entry.pending.as_ref().map(|p| p.sessions), Some(2));
        assert_eq!(entry.wander_ms, 0.0, "{entry:?}");
    }

    #[test]
    fn a_disagreement_past_the_matchers_window_replaces_at_once_only_towards_earlier() {
        // 100 ms later than stored, from the matcher's own notes: it was
        // seeded at 40 and its window is 80, so its calibration walked
        // there. One note a beat on the "e" at 150 BPM does that.
        let (entry, did) = absorb(Some(&stored(40.0, 6)), &measured(140.0, 5_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(entry.as_ref().unwrap().offset_ms, 40.0);
        // The next session on the click forgets it.
        let (back, did) = absorb(entry.as_ref(), &measured(41.0, 100), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(back.unwrap().pending, None);
        // A second session that says 140 again: believed.
        let (again, did) = absorb(entry.as_ref(), &measured(138.0, 100), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((again.unwrap().offset_ms - 140.0).abs() < 1.0);
        // 100 ms EARLIER than stored: no figure reads early. At once.
        assert_eq!(absorb(Some(&stored(140.0, 6)), &measured(40.0, 96), 5_000).1, Absorbed::Replaced);
        // 70 ms later is inside the window: the matcher paired those notes
        // from where it was. At once.
        assert_eq!(absorb(Some(&stored(40.0, 6)), &measured(110.0, 96), 5_000).1, Absorbed::Replaced);
    }

    #[test]
    fn disagreements_that_do_not_agree_with_each_other_never_add_up() {
        let mut entry = Some(stored(40.0, 6));
        for (i, offset) in [75.0, 110.0, 5.0, 90.0, 70.0, 130.0].into_iter().enumerate() {
            let (next, did) = absorb(entry.as_ref(), &measured(offset, 60), 5_000 + i as u64);
            assert_eq!(did, Absorbed::Noted, "session {i}");
            entry = next;
        }
        // Never replaced. (By the fifth the player has shown how much they
        // wander, 70 counts as near, and the entry moves a quarter of the
        // way to it.)
        let entry = entry.unwrap();
        assert!((40.0..48.0).contains(&entry.offset_ms), "{entry:?}");
        assert_eq!(entry.pending.unwrap().sessions, 1);
    }

    #[test]
    fn a_noted_disagreement_does_not_wait_for_ever() {
        let (first, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 60), 5_000);
        // Six days on, a session agrees with it: the two add up.
        assert_eq!(absorb(first.as_ref(), &measured(75.0, 60), 5_000 + 6 * 86_400).1, Absorbed::Replaced);
        // Eight days on: it starts again from this session alone.
        let (late, did) = absorb(first.as_ref(), &measured(75.0, 60), 5_000 + 8 * 86_400);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(late.unwrap().pending, pending(75.0, 60, 1, 5_000 + 8 * 86_400));
    }

    #[test]
    fn an_estimate_that_agrees_forgets_a_noted_disagreement() {
        let (noted, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 60), 5_000);
        let (confirmed, did) = absorb(noted.as_ref(), &measured(41.0, 60), 6_000);
        assert_eq!(did, Absorbed::Refined);
        assert_eq!(confirmed.as_ref().unwrap().pending, None);
        // So the same disagreement a day later starts from nothing.
        assert_eq!(absorb(confirmed.as_ref(), &measured(75.0, 60), 7_000).1, Absorbed::Noted);
        // The click's reading agreeing forgets it too, and moves nothing.
        let (confirmed, did) = absorb(noted.as_ref(), &from_the_click(45.0, 500), 6_000);
        assert_eq!(did, Absorbed::Agreed);
        let confirmed = confirmed.unwrap();
        assert_eq!((confirmed.offset_ms, confirmed.sessions, confirmed.last_updated_secs, confirmed.pending.clone()), (40.0, 6, 6_000, None));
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
        assert_eq!(second, Some(CalibrationEntry { last_updated_secs: 6_000, ..stored(132.0, 2) }));
        // The next session says something else: the first is forgotten.
        let (other, did) = absorb(Some(&first), &from_the_click(60.0, 80), 6_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(other.unwrap().pending, Some(PendingLag { offset_ms: 60.0, notes: 80, sessions: 1, noted_secs: 6_000, apart_ms: 0.0, wander_ms: 0.0 }));
        // The matcher's own notes, when it can follow, are adopted at once.
        let (adopted, did) = absorb(Some(&first), &measured(45.0, 40), 6_000);
        assert_eq!(did, Absorbed::Adopted);
        assert_eq!(adopted, Some(CalibrationEntry { last_updated_secs: 6_000, ..stored(45.0, 1) }));
    }

    #[test]
    fn the_clicks_reading_replaces_at_once_only_towards_earlier() {
        // A stored lag far too high (the Bluetooth speaker is gone): the
        // matcher pairs nothing, the click says 40. At once.
        let (entry, did) = absorb(Some(&stored(180.0, 6)), &from_the_click(40.0, 96), 5_000);
        assert_eq!(did, Absorbed::Replaced);
        assert_eq!(entry.unwrap().offset_ms, 40.0);
        // 100 ms later than stored and a thousand notes: one figure played
        // between the clicks all session reads exactly so. Noted.
        let (first, did) = absorb(Some(&stored(40.0, 6)), &from_the_click(140.0, 1_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(first.as_ref().unwrap().offset_ms, 40.0);
        let (second, did) = absorb(first.as_ref(), &from_the_click(138.0, 200), 6_000);
        assert_eq!(did, Absorbed::Replaced);
        assert!((second.unwrap().offset_ms - 139.0).abs() < 1.0);
        // It never moves the stored lag part of the way.
        let (near, did) = absorb(Some(&stored(40.0, 6)), &from_the_click(60.0, 1_000), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(near.unwrap().offset_ms, 40.0);
    }

    #[test]
    fn fine_grid_notes_keep_a_lag_they_agree_with_and_do_nothing_else() {
        // Agreeing: the entry is kept from running out, and not moved.
        let (entry, did) = absorb(Some(&stored(40.0, 9)), &on_a_fine_grid(48.0, 300), 5_000);
        assert_eq!(did, Absorbed::Agreed);
        assert_eq!(entry, Some(CalibrationEntry { last_updated_secs: 5_000, ..stored(40.0, 9) }));
        // A grid step out (sixteenths at 120 BPM paired with the tick next
        // door) is tight, consistent and 125 ms away. So is anything else
        // that disagrees.
        for offset in [165.0, 60.0, 20.0] {
            assert_eq!(absorb(Some(&stored(40.0, 9)), &on_a_fine_grid(offset, 5_000), 5_000), (Some(stored(40.0, 9)), Absorbed::Unused));
        }
        assert_eq!(absorb(None, &on_a_fine_grid(40.0, 5_000), 5_000), (None, Absorbed::Unused));
    }

    #[test]
    fn what_agrees_and_what_is_large_follow_how_much_the_player_wanders() {
        // Every session that refines the entry says how far out it was.
        let (entry, _) = absorb(Some(&stored(40.0, 6)), &measured(52.0, 200), 5_000);
        let entry = entry.unwrap();
        assert!((entry.wander_ms - (0.75f64 * 36.0 + 0.25 * 144.0).sqrt()).abs() < 1e-9, "{entry:?}");
        assert_eq!(bands(&stored(40.0, 6)), (15.0, 25.0), "not known yet: a steady player's");
        // A player whose sessions land 14 ms from the stored lag as a rule:
        // 35 ms out is near, moves the entry a quarter of the way, and is
        // noted. For a steady player it is another rig.
        let wanderer = CalibrationEntry { wander_ms: 14.0, ..stored(40.0, 6) };
        assert_eq!(bands(&wanderer), (30.0, 50.0));
        let (entry, did) = absorb(Some(&wanderer), &measured(75.0, 500), 5_000);
        assert_eq!(did, Absorbed::Noted);
        assert!((entry.unwrap().offset_ms - 48.75).abs() < 1e-9);
        assert_eq!(absorb(Some(&stored(40.0, 6)), &measured(75.0, 500), 5_000).1, Absorbed::Replaced);
        // A disagreement the next session does not repeat was the player:
        // the steady player's 20 ms out, then back, widens their bands.
        let (out, _) = absorb(Some(&stored(40.0, 6)), &measured(60.0, 200), 5_000);
        assert_eq!(out.as_ref().unwrap().wander_ms, 0.0, "not yet: it may be the rig");
        let (back, did) = absorb(out.as_ref(), &measured(41.0, 200), 6_000);
        assert_eq!(did, Absorbed::Refined);
        let back = back.unwrap();
        assert!(back.wander_ms > 7.0 && bands(&back).0 > 17.0, "{back:?}");
        // One that the next session repeats was the rig, and is not.
        let (rig, did) = absorb(out.as_ref(), &measured(61.0, 200), 6_000);
        assert_eq!((did, rig.unwrap().wander_ms), (Absorbed::Replaced, 0.0));
        // Short sessions that repeat it add up, and are not taken for
        // agreement with the stored lag the first of them moved.
        let (first, _) = absorb(Some(&stored(40.0, 6)), &measured(58.0, 40), 5_000);
        let (second, did) = absorb(first.as_ref(), &measured(57.0, 40), 6_000);
        assert_eq!(did, Absorbed::Noted);
        assert_eq!(second.as_ref().unwrap().pending.as_ref().map(|p| (p.notes, p.sessions)), Some((80, 2)));
        assert_eq!(absorb(second.as_ref(), &measured(57.0, 40), 7_000).1, Absorbed::Replaced);
        // Fine-grid notes nearer the noted figure do not erase it either.
        let (kept, did) = absorb(first.as_ref(), &on_a_fine_grid(57.0, 400), 6_000);
        assert_eq!(did, Absorbed::Agreed);
        assert_eq!(kept.unwrap().pending, first.as_ref().unwrap().pending);
        // 28 ms out agrees, for the one, and is refined.
        assert_eq!(absorb(Some(&wanderer), &measured(68.0, 500), 5_000).1, Absorbed::Refined);
        // Past 50 it is a rig for anybody; the player is the same player on
        // it, and their bands go with them.
        let (entry, did) = absorb(Some(&wanderer), &measured(95.0, 500), 5_000);
        assert_eq!(did, Absorbed::Replaced);
        assert_eq!(entry.unwrap().wander_ms, 14.0);
        // A steady player replaced from one session is not taken for quite
        // so steady after it: that session may have been them.
        let (entry, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 500), 5_000);
        assert_eq!(bands(&entry.unwrap()), (30.0, 50.0));
        // However wild, the bands stop at twice their width.
        assert_eq!(bands(&CalibrationEntry { wander_ms: 40.0, ..stored(40.0, 6) }), (30.0, 50.0));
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
        let (noted, _) = absorb(Some(&stored(40.0, 6)), &measured(75.0, 60), 5_000);
        let mut cache = CalibrationCache::default();
        cache.put("bass", "Scarlett", noted.unwrap());
        cache.put("bass", "default", absorb(None, &from_the_click(130.0, 80), 5_000).0.unwrap());
        let json = serde_json::to_string(&cache).unwrap();
        let parsed: CalibrationCache = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.entries, cache.entries);
        assert!(parsed.entries[0].entry.pending.is_some() && parsed.entries[1].entry.unconfirmed);
        // A believed entry with nothing noted is stored in the old shape,
        // with the one field added.
        let mut plain = CalibrationCache::default();
        plain.put("bass", "Scarlett", stored(40.0, 3));
        assert_eq!(
            serde_json::to_string(&plain).unwrap(),
            r#"{"entries":[{"instrument_id":"bass","device_name":"Scarlett","entry":{"offset_ms":40.0,"confidence":1.0,"last_updated_secs":1000,"sessions":3}}]}"#
        );
    }

    #[test]
    fn the_listing_shows_what_a_session_would_be_seeded_with() {
        let mut cache = CalibrationCache::default();
        cache.put("guitar", "Scarlett", CalibrationEntry { last_updated_secs: now_secs(), ..stored(40.0, 3) });
        cache.put("guitar", "old", CalibrationEntry { last_updated_secs: now_secs() - CALIBRATION_TTL_SECS - 60, ..stored(40.0, 3) });
        cache.put("guitar", "default", absorb(None, &from_the_click(130.0, 80), now_secs()).0.unwrap());
        let listed: Vec<String> = cache.believed().into_iter().map(|p| p.device_name).collect();
        assert_eq!(listed, vec!["Scarlett".to_string()]);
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
