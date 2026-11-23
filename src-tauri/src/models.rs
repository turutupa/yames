use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};

/// Play mode derived from `onset_efficiency`. ≥ 0.65 → Structured
/// (the player is locking in to the beat grid); < 0.65 → Noodling
/// (free improvisation against the metronome).
#[derive(Clone, Copy, Debug, Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlayMode {
    Structured,
    Noodling,
}

/// Status of model components on disk.
#[derive(Debug, Clone, Serialize)]
pub struct ModelStatus {
    /// Whether the brain model is downloaded
    #[serde(rename = "brainReady")]
    pub brain_ready: bool,
    /// Which tier is downloaded (null if none)
    #[serde(rename = "brainTier")]
    pub brain_tier: Option<String>,
    /// Size on disk in bytes
    #[serde(rename = "brainSizeBytes")]
    pub brain_size_bytes: u64,
    /// Which model family the downloaded brain belongs to.
    ///
    /// `"qwen3"` when the downloader left a `model.json` marker saying so,
    /// `"legacy"` for anything installed before T04 (Qwen2.5-1.5B /
    /// Phi-3.5-mini — no marker on disk), and `null` when no brain is
    /// downloaded at all. Drives the Settings "Update brain" affordance;
    /// the old file is never deleted automatically.
    #[serde(rename = "brainFamily")]
    pub brain_family: Option<String>,
    /// Whether voice models are downloaded
    #[serde(rename = "voiceReady")]
    pub voice_ready: bool,
    /// Size on disk in bytes
    #[serde(rename = "voiceSizeBytes")]
    pub voice_size_bytes: u64,
    /// Whether the Studio tier may be offered on this machine.
    #[serde(rename = "studioRecommended")]
    pub studio_recommended: bool,
    /// Whether the Standard tier may be offered on this machine.
    #[serde(rename = "standardRecommended")]
    pub standard_recommended: bool,
    /// Whether the installed brain belongs to a superseded family and
    /// should be replaced ("Update brain").
    #[serde(rename = "brainUpdateRecommended")]
    pub brain_update_recommended: bool,
    /// Each local tier on its own: both can be on disk side by side
    /// (`models/brain/<tier>/model.bin`). Always one entry per tier in
    /// `BRAIN_TIERS`, in that order. The single-brain fields above stay for
    /// older callers: `brain_ready` is "any tier", `brain_tier` / `brain_family`
    /// the first tier on disk, `brain_size_bytes` all brains together, and
    /// `brain_update_recommended` "any tier wants updating".
    pub tiers: Vec<TierStatus>,
    /// Bytes free on the volume that holds the models, for the selector's
    /// low-storage check. `null` when the platform cannot say.
    #[serde(rename = "freeBytes")]
    pub free_bytes: Option<u64>,
    /// The router's row (leg c3d3b): `null` while this build does not offer
    /// the router (`router_offered()`), and then nothing of it is listed.
    pub router: Option<RouterStatus>,
}

/// One tier's brain on disk (`ModelStatus::tiers`).
#[derive(Debug, Clone, Serialize)]
pub struct TierStatus {
    pub tier: String,
    #[serde(rename = "onDisk")]
    pub on_disk: bool,
    /// The brain's directory on disk (weights + marker); 0 when absent.
    #[serde(rename = "sizeBytes")]
    pub size_bytes: u64,
    /// `"qwen3"`, `"legacy"`, or null when the tier is not on disk.
    pub family: Option<String>,
    /// This tier's weights are a superseded family ("Update brain").
    #[serde(rename = "updateRecommended")]
    pub update_recommended: bool,
    /// Bytes of a paused download of this tier's pinned file, kept for the
    /// next start to resume from; 0 when there is none.
    #[serde(rename = "partialBytes")]
    pub partial_bytes: u64,
    /// What the pinned download weighs, when the tier has a pinned file.
    #[serde(rename = "downloadBytes")]
    pub download_bytes: Option<u64>,
    /// Whether a SHA-256 is pinned for this tier's file (the check runs
    /// after the transfer, before the file is adopted).
    #[serde(rename = "checksumPinned")]
    pub checksum_pinned: bool,
    /// Bytes in the old single place that are this tier's and not in use:
    /// an older copy of its brain that the copy in the tier's own folder
    /// shadows, and a paused download of its file that could not be moved
    /// beside the tier's own. 0 when none. Settings shows them with their
    /// own Remove; nothing removes them unasked.
    #[serde(rename = "olderCopyBytes")]
    pub older_copy_bytes: u64,
}

/// RAM floor for the Studio tier (Qwen3-8B Q4_K_M, ~8 GB resident).
///
/// ROADMAP §3 says "16 GB", but *installed* and *reported* RAM are not
/// the same number: Windows and Linux subtract firmware and integrated-GPU
/// reservations before `GlobalMemoryStatusEx` / `MemTotal` ever sees them,
/// so a real 16 GB laptop answers ~15.7–15.9 GiB and a literal 16 GiB
/// comparison locked those machines out of a tier they run fine. The gate
/// is the honest floor with the reservation slack taken off.
pub const STUDIO_MIN_MEMORY_MB: u64 = 15 * 1024;

/// RAM floor for the Standard tier (Qwen3-4B Q4_K_M, ~4 GB resident plus
/// the app). Same reservation slack off a nominal 8 GB machine.
pub const STANDARD_MIN_MEMORY_MB: u64 = 7 * 1024 + 512;

/// Tier gates and the migration prompt, decided in one place.
///
/// These used to be TS constants (`brainTiers.ts`, `coachRecommendation.ts`)
/// duplicating `CURRENT_BRAIN_FAMILY` and a 16 GiB threshold that the
/// frontend could not see was wrong. Rust owns the numbers; the frontend
/// consumes the booleans.
///
/// `memory_mb == 0` means the platform query failed. That reads as
/// "unknown", never as "too small": a false "your machine is too small"
/// is a worse failure than letting someone with 16 GB fetch 4.7 GiB.
fn recommendations(memory_mb: u64, brain_ready: bool, brain_family: Option<&str>) -> (bool, bool, bool) {
    let studio = memory_mb == 0 || memory_mb >= STUDIO_MIN_MEMORY_MB;
    let standard = memory_mb == 0 || memory_mb >= STANDARD_MIN_MEMORY_MB;
    // A ready brain with no classifiable family is treated like a legacy
    // install rather than silently left on unknown weights.
    let update = brain_ready && brain_family != Some(CURRENT_BRAIN_FAMILY);
    (studio, standard, update)
}

/// Minimum plausible sizes for everything the installer downloads, in one
/// table.
///
/// Same defence in every case: HuggingFace behind a corporate proxy, a VPN
/// with TLS interception, or a CDN having a bad day will happily serve a
/// few KB of HTML with a 200, and curl saves it as a completed download.
/// The asset then fails at *use* time with an opaque error instead of at
/// install time with a useful one. Floors sit well under the real assets
/// so a future re-quantisation or minor release does not trip them.
pub mod floors {
    /// Piper release archive (macOS ~19 MB, Windows ~23 MB, Linux ~26 MB).
    pub const PIPER_ARCHIVE: u64 = 15 * 1024 * 1024;
    /// A Piper medium voice `.onnx` (~60 MB).
    pub const VOICE_ONNX: u64 = 30 * 1024 * 1024;
    /// Its `.onnx.json` sidecar (~5 KB).
    pub const VOICE_ONNX_JSON: u64 = 1024;
    /// Brain weights, per tier (Standard 2.50 GB / Studio 5.03 GB as of
    /// 2026-09-02).
    pub const BRAIN_STANDARD: u64 = 2 * 1024 * 1024 * 1024;
    pub const BRAIN_STUDIO: u64 = 4 * 1024 * 1024 * 1024;
}

/// The current brain family. Bump this (and `family_for_url`) when the
/// tiers move to another model generation — every user on an older family
/// is then offered "Update brain".
pub const CURRENT_BRAIN_FAMILY: &str = "qwen3";

/// Name of the per-download marker written next to `model.bin`.
pub const BRAIN_MARKER: &str = "model.json";

/// The local tiers, in the order the selector lists them. The ids are
/// frozen: `full` is persisted in the settings store and on disk.
pub const BRAIN_TIERS: [&str; 2] = ["standard", "full"];

pub fn is_brain_tier(tier: &str) -> bool {
    BRAIN_TIERS.contains(&tier)
}

/// One pinned brain download: where it comes from, what it weighs, and its
/// SHA-256 when one is known.
#[derive(Debug, Clone, Copy)]
pub struct BrainArtifact {
    pub tier: &'static str,
    pub url: &'static str,
    pub bytes: u64,
    /// Lowercase hex. `None` ships the mechanism without a hash: the size is
    /// still checked exactly, the content is not.
    pub sha256: Option<&'static str>,
}

/// The brain files, one per tier, pinned beside their URLs.
///
/// `useCoachDownload.ts` `MODEL_URLS` sends these URLs (a vitest test,
/// `brainArtifacts.test.ts`, holds the two lists equal). Sizes and hashes
/// are the ones Hugging Face publishes for these files: the repository
/// tree API (`/api/models/Qwen/Qwen3-4B-GGUF/tree/main` and
/// `/api/models/Qwen/Qwen3-8B-GGUF/tree/main`) lists each LFS file's
/// `lfs.oid`, which is the SHA-256 of its content, and `lfs.size`; read
/// 2026-11-20. If Qwen re-uploads a file under the same name the check
/// fails and says so; the pin is then updated here, deliberately.
pub const BRAIN_ARTIFACTS: [BrainArtifact; 2] = [
    BrainArtifact {
        tier: "standard",
        url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
        bytes: 2_497_280_256,
        sha256: Some("7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5"),
    },
    BrainArtifact {
        tier: "full",
        url: "https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf",
        bytes: 5_027_783_488,
        sha256: Some("d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785"),
    },
];

/// The pinned artifact for this exact request, if the URL is the pinned
/// one for the tier. Any other URL downloads as before, unchecked.
pub fn artifact_for(tier: &str, url: &str) -> Option<&'static BrainArtifact> {
    BRAIN_ARTIFACTS.iter().find(|a| a.tier == tier && a.url == url)
}

fn pinned_for_tier(tier: &str) -> Option<&'static BrainArtifact> {
    BRAIN_ARTIFACTS.iter().find(|a| a.tier == tier)
}

// ---------------------------------------------------------------------------
// The router (leg c3d3a): a third local option, offered by `ROUTER_OFFERED`
// ---------------------------------------------------------------------------

/// The router's tier id, for `load_coach_model`. Not a brain tier: it is not
/// in `BRAIN_TIERS`, and its file lives in `models/router/`, outside the
/// brain store, so the store's adoption, its size classification and its
/// Remove never see it.
pub const ROUTER_TIER: &str = "router";

/// Whether this build offers the router at all. Off is the dark build:
/// nothing lists it, downloads it or loads it from the models folder, and
/// only a debug build's development override (`dev_router`) loads one. On
/// (the owner's word of 2026-11-22 23:45: the file is published at
/// `ROUTER_URL`; the frontend offers it in English only, `ROUTER_LANGS`)
/// only together with a complete `ROUTER_ARTIFACT` whose URL is
/// `ROUTER_URL` (tests hold them together). The switch is its own commit.
pub const ROUTER_OFFERED: bool = true;

/// Whether the router's file has its SHA-256 checked against
/// `ROUTER_ARTIFACT` before it can be loaded (review L2): through the
/// existing download path's check, as the stock tiers'. **`true`** since leg
/// c3d3b: `fetch_router_in` fetches into a part, `finish_brain_part` checks
/// its size and SHA-256 and only then renames it over `model.bin` with a
/// marker recording the hash; `router_on_disk_in` loads only a file whose
/// marker records the pinned hash and whose size is the pinned size.
/// `ROUTER_OFFERED` cannot be true while this is false (a test).
pub const ROUTER_SHA256_CHECKED_BEFORE_LOAD: bool = true;

/// The download component of the router's file (`start_model_download`,
/// the `component` of its `model-download-progress` events).
pub const ROUTER_COMPONENT: &str = "router";

/// The name the router's file is published under (the Release asset). The
/// URL ends with it (a test); nothing else reads it, the file on disk is
/// `models/router/model.bin` as a stock tier's.
#[allow(dead_code)]
pub const ROUTER_FILE_NAME: &str = "yames-router-1.7b-q8_0.gguf";

/// The router's URL until the owner has said where the file lives: a host
/// under `.invalid` (RFC 2606), which no resolver answers, so even a build
/// that sent it would fetch nothing. The relay replaces it with the real
/// URL; `ROUTER_OFFERED` cannot be true while the pin's URL is this one
/// (a test, and `router_offered()`).
pub const ROUTER_URL_PLACEHOLDER: &str = "https://router-url-not-set.invalid/yames-router-1.7b-q8_0.gguf";

/// Where the router's file is published (the owner's word of 2026-11-22
/// 23:45): the pre-release `router-1.7b-cv1` on the app's repository. GitHub
/// answers it with a redirect to its download host; the downloader follows it.
/// The pin carries it only while the router is offered (the switch commit).
#[allow(dead_code)]
pub const ROUTER_URL: &str =
    "https://github.com/turutupa/yames/releases/download/router-1.7b-cv1/yames-router-1.7b-q8_0.gguf";

/// The router's download pin, as the stock tiers' (`BRAIN_ARTIFACTS`), plus
/// the tool catalogue version it learnt. Kept beside that array, not in it:
/// every iterator over the array classifies stock weights by their size,
/// adopts older brains and pins the stock downloads.
#[derive(Debug, Clone, Copy)]
pub struct RouterArtifact {
    pub artifact: BrainArtifact,
    /// `routerCatalogueVersion()` (`src/coach/ask/router.ts`) of the prompt
    /// and grammar it was trained on. A router whose version is not the
    /// app's is never asked (`coach::model_may`).
    pub catalogue_version: &'static str,
}

/// The trained router (leg c3d3b's pin): Qwen3 1.7B with the b2d LoRA
/// merged, Q8_0 (`runs/b2d-17b-lora-d01b3b8c/gguf/final-q8_0.gguf`, trained on
/// the snapshot d01b3b8c). Its size and SHA-256 are the file's own; the
/// version is `routerCatalogueVersion()` of that snapshot, equal to this
/// branch's (`src/coach/ask/routerPin.test.ts` pins the same value). The URL
/// is where the owner published the file (`ROUTER_URL`) while the router is
/// offered, and the unusable placeholder while it is not.
pub const ROUTER_ARTIFACT: RouterArtifact = RouterArtifact {
    artifact: BrainArtifact {
        tier: ROUTER_TIER,
        url: ROUTER_URL,
        bytes: 1_834_426_208,
        sha256: Some("ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d"),
    },
    catalogue_version: "cv1-f62e7d931c557043",
};

/// The router's download pin as a `'static` value, for `pinned_download`.
static ROUTER_DOWNLOAD: BrainArtifact = ROUTER_ARTIFACT.artifact;

/// Whether this build offers the router: the switch, the checksum check
/// before a load, and a complete pin with a real URL.
pub fn router_offered() -> bool {
    router_offered_with(ROUTER_OFFERED, &ROUTER_ARTIFACT)
}

/// `router_offered`, pure: the switch and the pin as parameters.
pub fn router_offered_with(switch: bool, pin: &RouterArtifact) -> bool {
    switch
        && ROUTER_SHA256_CHECKED_BEFORE_LOAD
        && pin.artifact.url != ROUTER_URL_PLACEHOLDER
        && pin.artifact.bytes > 0
        && pin.artifact.sha256.is_some()
        && !pin.catalogue_version.is_empty()
}

/// The router's row in `ModelStatus` (`router`), present only when the
/// router is offered.
#[derive(Debug, Clone, Serialize)]
pub struct RouterStatus {
    /// The pinned file is in `models/router/model.bin`, whole: the pinned
    /// size, and a marker that records the pinned SHA-256 (written only by
    /// the download, after the check). What `load_coach_model("router")`
    /// loads.
    #[serde(rename = "onDisk")]
    pub on_disk: bool,
    /// What the router's folder takes on disk, a paused part included
    /// (what Remove frees); 0 when there is none.
    #[serde(rename = "sizeBytes")]
    pub size_bytes: u64,
    /// Bytes of a paused download, kept for the next start; 0 when none.
    #[serde(rename = "partialBytes")]
    pub partial_bytes: u64,
    /// What the pinned file weighs.
    #[serde(rename = "downloadBytes")]
    pub download_bytes: u64,
    /// Always true when offered: the SHA-256 is checked before adoption.
    #[serde(rename = "checksumPinned")]
    pub checksum_pinned: bool,
    /// The pinned URL: the one `start_model_download` accepts for the router.
    pub url: String,
    /// The tool catalogue version the router learnt.
    #[serde(rename = "catalogueVersion")]
    pub catalogue_version: String,
}

/// The router's status in `dir` (`models/router/`), or `None` when it is not
/// offered: then nothing is read from disk at all.
pub fn router_status_in(dir: &Path, offered: bool, pin: &RouterArtifact) -> Option<RouterStatus> {
    if !offered {
        return None;
    }
    let a = &pin.artifact;
    // A download stopped between its two renames is finished first.
    settle_router_marker(dir, a);
    Some(RouterStatus {
        on_disk: router_whole_in(dir, a),
        size_bytes: dir_size(&dir.to_path_buf()),
        partial_bytes: file_len(&part_path_for(&dir.join("model.bin"), a.url)),
        download_bytes: a.bytes,
        checksum_pinned: a.sha256.is_some(),
        url: a.url.to_string(),
        catalogue_version: pin.catalogue_version.to_string(),
    })
}

/// Whether `dir/model.bin` is the pinned router file, whole: the pinned
/// size, and a marker (written by `finish_brain_part` only after the
/// SHA-256 matched) that records the router tier, that size and the pinned
/// hash. A part, a file of another size, a file put there by hand (no
/// marker) or one checked against another hash is not.
pub fn router_whole_in(dir: &Path, pin: &BrainArtifact) -> bool {
    let Some(expected) = pin.sha256 else {
        return false;
    };
    let model = dir.join("model.bin");
    if std::fs::metadata(&model).map(|m| !m.is_file() || m.len() != pin.bytes).unwrap_or(true) {
        return false;
    }
    let Some(marker) = read_brain_marker(dir) else {
        return false;
    };
    marker.get("tier").and_then(serde_json::Value::as_str) == Some(ROUTER_TIER)
        && marker.get("bytes").and_then(serde_json::Value::as_u64) == Some(pin.bytes)
        && marker
            .get("sha256")
            .and_then(serde_json::Value::as_str)
            .is_some_and(|h| h.eq_ignore_ascii_case(expected))
}

/// The router file to load from `dir`, pure: only when offered and whole.
pub fn router_on_disk_in(dir: &Path, offered: bool, pin: &RouterArtifact) -> Option<RouterOnDisk> {
    if !offered || !router_whole_in(dir, &pin.artifact) {
        return None;
    }
    Some(RouterOnDisk {
        dir: dir.to_path_buf(),
        model: dir.join("model.bin"),
        catalogue: pin.catalogue_version.to_string(),
    })
}

/// Remove the router's folder: its file, its marker and any paused part.
/// The player's Remove (`delete_models` with the router's tier).
pub fn delete_router(app: &AppHandle) -> Result<(), String> {
    delete_router_when(router_offered(), &models_dir(app)?.join(ROUTER_TIER))
}

/// Refused while the router is not offered (review finding 3), as the stock
/// path refuses a tier it does not know: Remove (`delete_models` tier
/// "router") and Discard (`discard_partial` "router") then do nothing and
/// say so. "Remove models" with no tier removes the whole models folder, the
/// router's included, as before.
pub fn refuse_router_unless_offered(offered: bool) -> Result<(), String> {
    if offered {
        Ok(())
    } else {
        Err("the router is not offered by this build".to_string())
    }
}

/// `delete_router`, pure: whether the router is offered is a parameter.
fn delete_router_when(offered: bool, dir: &Path) -> Result<(), String> {
    refuse_router_unless_offered(offered)?;
    delete_router_in(dir)
}

fn delete_router_in(dir: &Path) -> Result<(), String> {
    if dir.exists() {
        std::fs::remove_dir_all(dir).map_err(|e| format!("Failed to delete the router: {e}"))?;
    }
    Ok(())
}

/// A router file to load, and the catalogue version it learnt.
pub struct RouterOnDisk {
    pub dir: PathBuf,
    pub model: PathBuf,
    pub catalogue: String,
}

/// The development override's two variables. Read only by a debug build.
pub const DEV_ROUTER_GGUF: &str = "YAMES_DEV_ROUTER_GGUF";
pub const DEV_ROUTER_CATALOGUE: &str = "YAMES_DEV_ROUTER_CATALOGUE";
/// The version a development file has when nobody stated one: no app
/// request carries it, so it loads but Ask never asks it.
pub const DEV_ROUTER_UNSTATED: &str = "dev";

/// The development override, pure: a debug build given a GGUF path (and,
/// optionally, the version it learnt) loads that file as the router. A
/// release build ignores both, whatever they say.
pub fn dev_router_from(
    debug_build: bool,
    gguf: Option<String>,
    catalogue: Option<String>,
) -> Option<RouterOnDisk> {
    if !debug_build {
        return None;
    }
    let gguf = gguf.filter(|g| !g.trim().is_empty())?;
    let model = PathBuf::from(gguf.trim());
    let dir = model.parent().map(Path::to_path_buf).unwrap_or_default();
    let catalogue = catalogue
        .map(|c| c.trim().to_string())
        .filter(|c| !c.is_empty())
        .unwrap_or_else(|| DEV_ROUTER_UNSTATED.to_string());
    Some(RouterOnDisk { dir, model, catalogue })
}

/// The router to load, if any: the debug build's override, else (only once
/// `ROUTER_OFFERED`) the downloaded file in `models/router/`.
pub fn locate_router(app: &AppHandle) -> Result<Option<RouterOnDisk>, String> {
    let dev = dev_router_from(
        cfg!(debug_assertions),
        std::env::var(DEV_ROUTER_GGUF).ok(),
        std::env::var(DEV_ROUTER_CATALOGUE).ok(),
    );
    if dev.is_some() {
        return Ok(dev);
    }
    // Not offered (or offered with no checksum check before a load, review
    // L2): nothing is loaded from the models folder, nothing is even read.
    let offered = router_offered();
    if !offered {
        return Ok(None);
    }
    // Only the pinned file, whole and checked: a part, a stray, a file put
    // there by hand or another build's file is not the router this build
    // learnt to trust.
    Ok(router_on_disk_in(&models_dir(app)?.join(ROUTER_TIER), offered, &ROUTER_ARTIFACT))
}

/// Classify a download URL into a brain family.
///
/// The URL is the only thing the backend knows about *what* it is being
/// asked to fetch — `useCoachDownload.ts` owns `MODEL_URLS` — so the
/// family is derived from it at download time and frozen into the marker.
/// Reading it back later from the GGUF metadata would be more principled
/// but needs the model loaded, which is exactly what the Settings screen
/// cannot do on a build without `coach-llm`.
pub fn family_for_url(url: &str) -> &'static str {
    if url.to_ascii_lowercase().contains("qwen3") {
        CURRENT_BRAIN_FAMILY
    } else {
        "legacy"
    }
}

/// Minimum plausible size for a downloaded brain, per tier. Unknown tiers
/// fall back to the lower floor rather than blocking a download outright.
pub fn min_brain_bytes(tier: &str) -> u64 {
    match tier {
        "full" => floors::BRAIN_STUDIO,
        // "standard" and anything unrecognised
        _ => floors::BRAIN_STANDARD,
    }
}

/// Human-readable name for a brain that has not been loaded (or whose
/// GGUF carries no `general.name`), built from the download marker.
///
/// The tier ids are frozen — `full` is persisted in the settings store and
/// in `models/brain/tier`, so only the *label* moved to "Studio" — which
/// is why the mapping lives here rather than being re-derived at every
/// display site.
pub fn brain_display_name(family: Option<&str>, tier: Option<&str>) -> String {
    let model = match (family, tier) {
        (Some(CURRENT_BRAIN_FAMILY), Some("full")) => "Qwen3 8B",
        (Some(CURRENT_BRAIN_FAMILY), _) => "Qwen3 4B",
        _ => "brain",
    };
    model.to_string()
}

// ---------------------------------------------------------------------------
// Where the brains live: one directory per tier
// ---------------------------------------------------------------------------
//
//   models/brain/standard/{model.bin, model.json, tier, model.<url-key>.part}
//   models/brain/full/{…the same…}
//
// Until leg ms2 both tiers wrote `models/brain/model.bin`, so only one could
// be on disk. That single brain is adopted in place as its tier by
// `adopt_legacy_brain`, with a rename inside the same directory tree (never a
// copy that needs the space twice, never a re-download), and a crash at any
// point of it is finished by the next call. Every entry point that touches
// the brains (status, load, download, delete) runs it first.

/// The brain on disk the loader should load: `tier`'s, or (no tier asked
/// for, an older caller) the first tier on disk. Returns the directory
/// holding `model.bin` with the family and tier its marker records.
pub struct BrainOnDisk {
    pub dir: PathBuf,
    pub model: PathBuf,
    pub family: Option<String>,
    pub tier: String,
}

pub fn locate_brain(app: &AppHandle, tier: Option<&str>) -> Result<BrainOnDisk, String> {
    let brain_root = models_dir(app)?.join("brain");
    if let Err(e) = adopt_legacy_brain(&brain_root) {
        eprintln!("[yames] could not adopt the single brain as its tier: {e}");
    }
    locate_brain_in(&brain_root, tier)
}

fn locate_brain_in(brain_root: &Path, tier: Option<&str>) -> Result<BrainOnDisk, String> {
    let wanted: Vec<&str> = match tier {
        Some(t) if is_brain_tier(t) => vec![t],
        Some(t) => return Err(format!("unknown brain tier {t:?}")),
        None => BRAIN_TIERS.to_vec(),
    };
    for t in wanted {
        if let Some(dir) = tier_brain_dir(brain_root, t) {
            return Ok(BrainOnDisk {
                model: dir.join("model.bin"),
                family: read_brain_family(&dir),
                dir,
                tier: t.to_string(),
            });
        }
    }
    // Nothing on disk: the path the tier would have, so the loader's own
    // "no model downloaded" error names it.
    let t = tier.unwrap_or(BRAIN_TIERS[0]);
    let dir = brain_root.join(t);
    Ok(BrainOnDisk {
        model: dir.join("model.bin"),
        family: None,
        dir,
        tier: t.to_string(),
    })
}

/// The directory holding `tier`'s `model.bin`, if it is on disk: its own
/// directory, or, when an adoption could not run (see `adopt_legacy_brain`),
/// the old single place if that brain is this tier.
fn tier_brain_dir(brain_root: &Path, tier: &str) -> Option<PathBuf> {
    let own = brain_root.join(tier);
    if own.join("model.bin").is_file() {
        return Some(own);
    }
    if brain_root.join("model.bin").is_file() && legacy_tier(brain_root) == tier {
        return Some(brain_root.to_path_buf());
    }
    None
}

/// Which tier the single brain of an older install is. Never fails: an
/// unreadable tier still has to go somewhere.
///
/// The weights themselves decide first (`weights_tier`: a marker whose
/// `bytes` match them, else their size), and the `tier` file only after.
/// The order matters because the downloader before ms2 renamed the part
/// over `model.bin`, THEN wrote the marker, THEN the `tier` file: a quit
/// between the last two left 8B weights, a marker saying `full` and a
/// `tier` file still saying `standard`, and reading the `tier` file first
/// filed the 8B file under Standard, where a later Standard download would
/// have been renamed over it.
///
/// A pre-T04 brain (no marker) is decided by its size where its size can
/// decide (only the Studio file reaches the Studio floor; a pinned file's
/// exact size is that file), and by its `tier` file otherwise: the pre-T04
/// files (Qwen2.5-1.5B for Standard, Phi-3.5-mini for Studio) are both
/// under the floor and neither is pinned, so for them the `tier` file is
/// the only record there is. The same crash window existed for them, and
/// there a stale `tier` file can still misfile a small legacy file; that
/// file is legacy whichever tier holds it (it is offered an update, never
/// loaded), and nothing is ever renamed over it from the other tier's
/// download (`finish_brain_part`).
fn legacy_tier(brain_root: &Path) -> String {
    if let Some(t) = weights_tier(brain_root) {
        return t;
    }
    let from_file = std::fs::read_to_string(brain_root.join("tier"))
        .ok()
        .map(|t| t.trim().to_string())
        .filter(|t| is_brain_tier(t));
    if let Some(t) = from_file {
        return t;
    }
    // A marker with no `bytes` (none was ever written so, but a hand-made
    // one can be) is the last record left before the default.
    read_brain_marker(brain_root)
        .and_then(|m| m.get("tier").and_then(serde_json::Value::as_str).map(str::to_string))
        .filter(|t| is_brain_tier(t))
        .unwrap_or_else(|| "standard".to_string())
}

/// The tier the `model.bin` in `dir` belongs to, as far as the file itself
/// can say; `None` when there is no file or nothing about it decides.
///
///   1. A marker whose `bytes` match the file records its tier.
///   2. A size equal to a pinned file's is that tier's file.
///   3. At or past the Studio floor it is the Studio file: nothing a
///      Standard download ever fetched is that large.
fn weights_tier(dir: &Path) -> Option<String> {
    let bytes = std::fs::metadata(dir.join("model.bin")).ok()?.len();
    let described = read_brain_marker(dir)
        .filter(|m| m.get("bytes").and_then(serde_json::Value::as_u64) == Some(bytes))
        .and_then(|m| m.get("tier").and_then(serde_json::Value::as_str).map(str::to_string))
        .filter(|t| is_brain_tier(t));
    if described.is_some() {
        return described;
    }
    if let Some(a) = BRAIN_ARTIFACTS.iter().find(|a| a.bytes == bytes) {
        return Some(a.tier.to_string());
    }
    (bytes >= floors::BRAIN_STUDIO).then(|| "full".to_string())
}

/// What `adopt_legacy_brain` found and did.
#[derive(Debug, PartialEq, Eq)]
pub enum Adoption {
    /// No single brain in the old place: nothing to do (the usual case).
    Nothing,
    /// The single brain now lives in its tier's directory.
    Adopted(String),
    /// The tier's directory already holds a brain. Neither file was
    /// touched; the old one stays where it is (and is not loaded).
    Conflict(String),
}

/// One lock for every adoption: status, load and download may all call it
/// at once, and two renames of the same file must not race.
static ADOPTION: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Adopt the single brain of an older install as its tier, in place.
///
/// The order is what makes it crash-safe; each step is either idempotent
/// or atomic, so a run stopped anywhere is finished by the next one:
///
///   1. `brain/<tier>/` is created and its small files written there (a
///      `tier` file, a copy of the `model.json` marker) and synced.
///   2. `brain/model.bin` is renamed to `brain/<tier>/model.bin`: one
///      rename inside the same directory tree, atomic, no second copy of
///      the weights. Before it, the old place still holds the brain and
///      step 1 is simply redone; after it, the new place does.
///   3. The old `tier` and `model.json` are removed, but only once the
///      weights are in the tier's directory with their own copies.
///
/// Paused downloads (`model.<url-key>.part`) of the pinned files move with
/// their tier the same way, when the tier's directory has none of its own.
///
/// Nothing here deletes or truncates a brain: the only removals are the two
/// small metadata files of step 3. If the tier's directory already holds a
/// brain (an older build run after this one writes into the old place
/// again), nothing moves and `Conflict` says so: the tier's own file is
/// the one used, and the status reports the other as an older copy
/// (`TierStatus::older_copy_bytes`) for the player to remove.
///
/// A download stopped between its two renames (`finish_brain_part`) is
/// finished here too: its marker follows the weights it describes.
pub fn adopt_legacy_brain(brain_root: &Path) -> Result<Adoption, String> {
    let _guard = ADOPTION.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    for tier in BRAIN_TIERS {
        settle_verified_marker(&brain_root.join(tier), tier);
    }
    adopt_partials(brain_root);
    let legacy_model = brain_root.join("model.bin");
    if !legacy_model.is_file() {
        tidy_legacy_metadata(brain_root);
        return Ok(Adoption::Nothing);
    }
    let tier = legacy_tier(brain_root);
    let dir = brain_root.join(&tier);
    if dir.join("model.bin").exists() {
        return Ok(Adoption::Conflict(tier));
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("create {}: {e}", dir.display()))?;
    // Step 1. A marker left in the tier's directory by an earlier, stopped
    // run is rewritten from the old place's, or removed when the old place
    // has none (a pre-T04 brain: no marker, read as legacy).
    write_synced(&dir.join("tier"), tier.as_bytes())?;
    let old_marker = brain_root.join(BRAIN_MARKER);
    let new_marker = dir.join(BRAIN_MARKER);
    match std::fs::read(&old_marker) {
        Ok(bytes) => write_synced(&new_marker, &bytes)?,
        Err(_) => {
            let _ = std::fs::remove_file(&new_marker);
        }
    }
    // Step 2.
    std::fs::rename(&legacy_model, dir.join("model.bin")).map_err(|e| {
        format!(
            "move {} to {}: {e}",
            legacy_model.display(),
            dir.join("model.bin").display()
        )
    })?;
    sync_dir(&dir);
    sync_dir(brain_root);
    // A model loaded from the old place is the same file, now here.
    retarget_resident(brain_root, &dir);
    // Step 3.
    tidy_legacy_metadata(brain_root);
    Ok(Adoption::Adopted(tier))
}

/// The copy of `tier`'s brain in the old single place that the tier's own
/// folder shadows (both on disk: `Adoption::Conflict`), if there is one.
fn shadowed_copy(brain_root: &Path, tier: &str) -> Option<PathBuf> {
    let old = brain_root.join("model.bin");
    (old.is_file() && brain_root.join(tier).join("model.bin").is_file() && legacy_tier(brain_root) == tier)
        .then_some(old)
}

/// A paused download of `tier`'s pinned file left in the old single place
/// (`adopt_partials` never moves one over the tier's own part).
fn stranded_part(brain_root: &Path, tier: &str) -> Option<PathBuf> {
    let a = pinned_for_tier(tier)?;
    let old = part_path_for(&brain_root.join("model.bin"), a.url);
    old.is_file().then_some(old)
}

/// Remove what the old single place holds of `tier` that is not in use: the
/// older copy of its brain shadowed by the tier's own (only while that one
/// is on disk: the only copy is never removed here), and a paused download
/// of its file left there. The player's press beside "An older copy of this
/// model is also on disk"; nothing else calls it.
fn delete_older_copy_in(brain_root: &Path, tier: &str) -> Result<(), String> {
    let _guard = ADOPTION.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if let Some(old) = shadowed_copy(brain_root, tier) {
        std::fs::remove_file(&old).map_err(|e| format!("could not remove {}: {e}", old.display()))?;
        tidy_legacy_metadata(brain_root);
    }
    if let Some(part) = stranded_part(brain_root, tier) {
        remove_if_present(&part)?;
    }
    Ok(())
}

fn remove_if_present(path: &Path) -> Result<(), String> {
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("could not remove {}: {e}", path.display())),
    }
}

/// The old place's `tier` and `model.json`, once no brain is left there and
/// some tier directory holds weights with its own copies. Anything else is
/// left alone: these two files describe nothing once the weights are gone,
/// but they are only removed when that is certain.
fn tidy_legacy_metadata(brain_root: &Path) {
    if brain_root.join("model.bin").exists() {
        return;
    }
    let old_tier = brain_root.join("tier");
    let old_marker = brain_root.join(BRAIN_MARKER);
    if !old_tier.exists() && !old_marker.exists() {
        return;
    }
    let adopted = BRAIN_TIERS.iter().any(|t| {
        let d = brain_root.join(t);
        d.join("model.bin").is_file() && d.join("tier").is_file()
    });
    if adopted {
        let _ = std::fs::remove_file(old_tier);
        let _ = std::fs::remove_file(old_marker);
    }
}

/// Paused downloads of the pinned files in the old place move to their
/// tier's directory (a rename; never over a part already there).
fn adopt_partials(brain_root: &Path) {
    for a in &BRAIN_ARTIFACTS {
        let old = part_path_for(&brain_root.join("model.bin"), a.url);
        if !old.is_file() {
            continue;
        }
        let dir = brain_root.join(a.tier);
        let new = part_path_for(&dir.join("model.bin"), a.url);
        if new.exists() || std::fs::create_dir_all(&dir).is_err() {
            continue;
        }
        if let Err(e) = std::fs::rename(&old, &new) {
            eprintln!("[yames] could not move {}: {e}", old.display());
        }
    }
}

fn write_synced(path: &Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let mut f = std::fs::File::create(path).map_err(|e| format!("write {}: {e}", path.display()))?;
    f.write_all(bytes)
        .and_then(|()| f.sync_all())
        .map_err(|e| format!("write {}: {e}", path.display()))
}

/// Make a rename durable where the platform allows syncing a directory
/// (unix). Best effort: the rename itself is already atomic.
fn sync_dir(dir: &Path) {
    #[cfg(unix)]
    if let Ok(d) = std::fs::File::open(dir) {
        let _ = d.sync_all();
    }
    #[cfg(not(unix))]
    let _ = dir;
}

/// Bytes free on the volume holding `path` (or its nearest existing
/// ancestor), as the current user may use them. `None` when the platform
/// cannot say.
///
/// unix (Linux, macOS, Android): `statvfs`, `f_bavail × f_frsize`.
/// Windows: `GetDiskFreeSpaceExW` (windows-sys `Win32_Storage_FileSystem`),
/// the bytes available to the caller, which honours quotas.
pub fn free_space_bytes(path: &Path) -> Option<u64> {
    let mut at = path;
    while !at.exists() {
        at = at.parent()?;
    }
    free_space_at(at)
}

#[cfg(unix)]
#[allow(clippy::unnecessary_cast)]
fn free_space_at(path: &Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt;
    let c = std::ffi::CString::new(path.as_os_str().as_bytes()).ok()?;
    // SAFETY: `statvfs` fills a caller-owned struct from a NUL-terminated
    // path that outlives the call.
    let mut st: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(c.as_ptr(), &mut st) } != 0 {
        return None;
    }
    Some((st.f_bavail as u64).saturating_mul(st.f_frsize as u64))
}

#[cfg(windows)]
fn free_space_at(path: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let wide: Vec<u16> = path.as_os_str().encode_wide().chain(std::iter::once(0)).collect();
    let mut available: u64 = 0;
    // SAFETY: a NUL-terminated wide path that outlives the call, and one
    // caller-owned u64 out-parameter; the other two may be null.
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut available,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    (ok != 0).then_some(available)
}

#[cfg(not(any(unix, windows)))]
fn free_space_at(_path: &Path) -> Option<u64> {
    None
}

/// The brain the coach loaded last, so deleting a tier unloads the model
/// only when it is that tier's (Windows will not unlink a mapped file).
/// `None` after an unload, or when nothing has been loaded.
static RESIDENT_BRAIN: std::sync::Mutex<Option<PathBuf>> = std::sync::Mutex::new(None);

/// Held for a whole load, unload or per-tier removal, so a record is only
/// ever written for a load that happened: `coach::load_model` answers
/// `Ok(true)` without loading anything when another load is already in
/// progress, and with every load behind this lock that answer can never be
/// the one recorded.
static RESIDENCY: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn residency_lock() -> std::sync::MutexGuard<'static, ()> {
    RESIDENCY.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

pub fn note_resident_brain(dir: Option<PathBuf>) {
    *RESIDENT_BRAIN.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = dir;
}

fn resident_brain() -> Option<PathBuf> {
    RESIDENT_BRAIN
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
}

/// Run one load under the residency lock and record `dir` as resident only
/// when it answered `Ok(true)`. An error leaves the record alone (a failed
/// reload keeps the old model answering), and so does `Ok(false)` (nothing
/// was loaded or unloaded).
pub fn load_and_record(
    dir: PathBuf,
    load: impl FnOnce() -> Result<bool, String>,
) -> Result<bool, String> {
    let _held = residency_lock();
    let loaded = load();
    if matches!(loaded, Ok(true)) {
        note_resident_brain(Some(dir));
    }
    loaded
}

/// An adoption moved the brain loaded from the old single place into its
/// tier's folder: the same file, so the record follows it.
fn retarget_resident(brain_root: &Path, dir: &Path) {
    let mut recorded = RESIDENT_BRAIN.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if recorded.as_deref() == Some(brain_root) {
        *recorded = Some(dir.to_path_buf());
    }
}

/// Whether the resident model may be `tier`'s: true when it is, and when
/// it is not known (an unknown is unloaded rather than unlinked under it).
pub fn resident_may_be(app: &AppHandle, tier: &str) -> bool {
    let Ok(models) = models_dir(app) else {
        return true;
    };
    resident_may_be_in(resident_brain().as_deref(), &models.join("brain"), tier)
}

fn resident_may_be_in(recorded: Option<&Path>, root: &Path, tier: &str) -> bool {
    let Some(recorded) = recorded else {
        return true;
    };
    if recorded == root {
        // Loaded from the old single place. If that file has gone since
        // (moved by an adoption this record missed), what is mapped is not
        // known any more: unload.
        return !root.join("model.bin").is_file() || legacy_tier(root) == tier;
    }
    recorded == root.join(tier)
}

/// Whether the resident model may be the older copy in the old single place.
pub fn resident_may_be_older_copy(app: &AppHandle) -> bool {
    let Ok(models) = models_dir(app) else {
        return true;
    };
    let root = models.join("brain");
    resident_brain().is_none_or(|r| r == root)
}

/// Total physical RAM in MB, or 0 when the platform query fails.
///
/// ROADMAP §3 offers the Studio tier only at ≥ 16 GB. Implemented against
/// the OS directly rather than pulling in `sysinfo`: all three platforms
/// are two lines, and the crate would add ~15 transitive dependencies to
/// answer one question asked once per Settings render.
pub fn system_memory_mb() -> u64 {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::SystemInformation::{
            GlobalMemoryStatusEx, MEMORYSTATUSEX,
        };
        // SAFETY: `GlobalMemoryStatusEx` fills a caller-owned struct whose
        // `dwLength` we set to its own size, as the API requires.
        let mut status: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
        status.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        if unsafe { GlobalMemoryStatusEx(&mut status) } != 0 {
            return status.ullTotalPhys / (1024 * 1024);
        }
        0
    }

    #[cfg(target_os = "macos")]
    {
        let mut bytes: u64 = 0;
        let mut len = std::mem::size_of::<u64>();
        let name = c"hw.memsize";
        // SAFETY: `sysctlbyname` writes at most `len` bytes into `bytes`.
        let rc = unsafe {
            libc::sysctlbyname(
                name.as_ptr(),
                std::ptr::addr_of_mut!(bytes).cast(),
                &mut len,
                std::ptr::null_mut(),
                0,
            )
        };
        if rc == 0 {
            return bytes / (1024 * 1024);
        }
        0
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        // /proc/meminfo rather than `libc::sysinfo` — no unsafe, and the
        // `MemTotal:` line is stable across every kernel Yames supports.
        std::fs::read_to_string("/proc/meminfo")
            .ok()
            .and_then(|text| parse_meminfo_total_kb(&text))
            .map(|kb| kb / 1024)
            .unwrap_or(0)
    }

    #[cfg(not(any(windows, unix)))]
    {
        0
    }
}

/// Pull `MemTotal:` (in kB) out of /proc/meminfo. Split out so it is
/// testable on any host, not just Linux.
#[cfg_attr(not(all(unix, not(target_os = "macos"))), allow(dead_code))]
fn parse_meminfo_total_kb(text: &str) -> Option<u64> {
    text.lines()
        .find(|l| l.starts_with("MemTotal:"))?
        .split_whitespace()
        .nth(1)?
        .parse::<u64>()
        .ok()
}

/// Get the models directory inside the app data dir.
fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {e}"))?;
    Ok(data_dir.join("models"))
}

/// Check which models are available on disk.
pub fn check_model_status(app: &AppHandle) -> Result<ModelStatus, String> {
    let dir = models_dir(app)?;
    let brain_root = dir.join("brain");
    if let Err(e) = adopt_legacy_brain(&brain_root) {
        eprintln!("[yames] could not adopt the single brain as its tier: {e}");
    }
    let voice_dir = dir.join("voice");

    let memory_mb = system_memory_mb();
    let tiers = tier_statuses(&brain_root, memory_mb);
    let first = tiers.iter().find(|t| t.on_disk);
    let brain_ready = first.is_some();
    let brain_tier = first.map(|t| t.tier.clone());
    let brain_family = first.and_then(|t| t.family.clone());
    // Older copies are on disk too: "Remove models" frees them with the rest.
    let brain_size_bytes = tiers.iter().map(|t| t.size_bytes + t.older_copy_bytes).sum();

    // `voice_ready` powers the UI banner + the "Download voices" button.
    // For the user to ACTUALLY hear a Piper voice, BOTH the Piper
    // engine binary AND at least the default (lessac) ONNX model must
    // be on disk — otherwise `tts::speak` silently falls back to macOS
    // `say`.
    //
    // We use the fast filesystem-only `piper_runnable` here (called on
    // every UI render of the coach card) — spawning a `piper --help`
    // subprocess every refresh would be wasteful. The deeper "binary
    // actually launches on this machine" probe is `piper_smoke_test`,
    // run once by the download pipeline; if that passed at install
    // time we trust the on-disk state.
    //
    // The ONNX is ALSO size-gated against `MIN_ONNX_BYTES` so a 1 KB
    // HTML error page that curl saved during a flaky download can't
    // pass for a working voice — the user's "fix corrupted voices"
    // case from 2026-05-18.
    let piper_ready = crate::tts::piper_runnable(&dir);
    let lessac_onnx = voice_dir.join("en_US-lessac-medium.onnx");
    let onnx_ready = lessac_onnx
        .metadata()
        .map(|m| m.len() >= crate::tts::MIN_ONNX_BYTES)
        .unwrap_or(false);
    let voice_ready = piper_ready && onnx_ready;
    let voice_size_bytes = if voice_dir.exists() {
        dir_size(&voice_dir)
    } else {
        0
    };

    let (studio_recommended, standard_recommended, _) = recommendations(memory_mb, false, None);
    let brain_update_recommended = tiers.iter().any(|t| t.update_recommended);

    Ok(ModelStatus {
        brain_ready,
        brain_tier,
        brain_family,
        brain_size_bytes,
        voice_ready,
        voice_size_bytes,
        studio_recommended,
        standard_recommended,
        brain_update_recommended,
        free_bytes: free_space_bytes(&dir),
        tiers,
        router: router_status_in(&dir.join(ROUTER_TIER), router_offered(), &ROUTER_ARTIFACT),
    })
}

/// Each tier's brain, as `check_model_status` reports it.
fn tier_statuses(brain_root: &Path, memory_mb: u64) -> Vec<TierStatus> {
    BRAIN_TIERS
        .iter()
        .map(|&tier| {
            let found = tier_brain_dir(brain_root, tier);
            // Family marker. Absent marker = installed before T04 = legacy,
            // which is the whole migration signal: the Phi-3-style prompt
            // those models want is gone, so their output would be full of
            // template artifacts.
            let family = found
                .as_ref()
                .map(|d| read_brain_family(d).unwrap_or_else(|| "legacy".to_string()));
            let size_bytes = match &found {
                // The old single place also holds other things (parts of
                // other downloads): only the brain's own files count there.
                Some(d) if d == brain_root => file_len(&d.join("model.bin")),
                Some(d) => dir_size(d).saturating_sub(partial_bytes(d, tier)),
                None => 0,
            };
            let (_, _, update_recommended) =
                recommendations(memory_mb, found.is_some(), family.as_deref());
            let pinned = pinned_for_tier(tier);
            TierStatus {
                tier: tier.to_string(),
                on_disk: found.is_some(),
                size_bytes,
                family,
                update_recommended,
                partial_bytes: partial_bytes(&brain_root.join(tier), tier),
                download_bytes: pinned.map(|a| a.bytes),
                checksum_pinned: pinned.is_some_and(|a| a.sha256.is_some()),
                older_copy_bytes: shadowed_copy(brain_root, tier).map_or(0, |p| file_len(&p))
                    + stranded_part(brain_root, tier).map_or(0, |p| file_len(&p)),
            }
        })
        .collect()
}

/// Bytes of the paused download of `tier`'s pinned file in `dir`.
fn partial_bytes(dir: &Path, tier: &str) -> u64 {
    pinned_for_tier(tier)
        .map(|a| file_len(&part_path_for(&dir.join("model.bin"), a.url)))
        .unwrap_or(0)
}

fn file_len(path: &Path) -> u64 {
    std::fs::metadata(path).map(|m| m.len()).unwrap_or(0)
}

/// Read the `family` field out of the brain marker, if there is one.
/// A marker that exists but cannot be parsed is treated as no marker at
/// all — a corrupt marker should offer the user an update, not crash the
/// Settings screen.
fn read_brain_family(brain_dir: &std::path::Path) -> Option<String> {
    read_brain_marker(brain_dir)?
        .get("family")?
        .as_str()
        .map(std::string::ToString::to_string)
}

/// The marker, if it describes the weights beside it. A download writes its
/// marker just before it renames the new weights into place, so a crash
/// between the two can leave a new marker beside old weights: a marker
/// whose `bytes` disagree with `model.bin` is read as no marker (the
/// weights then read as legacy, which offers an update, never a load).
fn read_brain_marker(brain_dir: &std::path::Path) -> Option<serde_json::Value> {
    let raw = std::fs::read_to_string(brain_dir.join(BRAIN_MARKER)).ok()?;
    let marker: serde_json::Value = serde_json::from_str(&raw).ok()?;
    let recorded = marker.get("bytes").and_then(serde_json::Value::as_u64);
    let model = brain_dir.join("model.bin");
    if let (Some(recorded), Ok(meta)) = (recorded, std::fs::metadata(&model)) {
        if meta.len() != recorded {
            return None;
        }
    }
    Some(marker)
}

/// True when the brain already on disk is the exact thing this download
/// was asked for — same family AND same tier — so the multi-gigabyte
/// fetch can be skipped.
///
/// The tier half matters as much as the family half: before T04 this
/// check was just `model.bin exists`, so a user on Standard who picked
/// Studio got the tier file rewritten to `full` and no new weights. The
/// UI then advertised Studio while the Standard model stayed resident.
fn brain_matches_request(brain_dir: &std::path::Path, url: &str, tier: &str) -> bool {
    let Some(marker) = read_brain_marker(brain_dir) else {
        return false;
    };
    marker.get("family").and_then(serde_json::Value::as_str) == Some(family_for_url(url))
        && marker.get("tier").and_then(serde_json::Value::as_str) == Some(tier)
}

/// Write the marker that records what was just installed. Best-effort:
/// a failure here only costs the user a spurious "Update brain" prompt,
/// so it is logged rather than failing an otherwise-good download.
#[cfg(test)]
fn write_brain_marker(dir: &std::path::Path, url: &str, tier: &str, bytes: u64) {
    let marker = brain_marker_json(url, tier, bytes, None, None);
    write_synced(&dir.join(BRAIN_MARKER), marker.to_string().as_bytes()).unwrap();
}

/// The marker, with the SHA-256 the file was checked against when it was,
/// and the part's modification time it was checked at (`sidecar_vouches`).
fn brain_marker_json(
    url: &str,
    tier: &str,
    bytes: u64,
    sha256: Option<&str>,
    part_modified: Option<&str>,
) -> serde_json::Value {
    let mut marker = serde_json::json!({
        "family": family_for_url(url),
        "tier": tier,
        "url": url,
        "bytes": bytes,
    });
    if let Some(sha) = sha256 {
        marker["sha256"] = serde_json::Value::from(sha);
    }
    if let Some(stamp) = part_modified {
        marker["partModified"] = serde_json::Value::from(stamp);
    }
    marker
}

/// Write model data from the frontend to disk.
pub fn write_model_file(
    app: &AppHandle,
    component: &str,
    filename: &str,
    data: &[u8],
) -> Result<String, String> {
    let dir = models_dir(app)?;
    let component_dir = dir.join(component);
    std::fs::create_dir_all(&component_dir)
        .map_err(|e| format!("Failed to create directory: {e}"))?;
    let path = component_dir.join(filename);
    std::fs::write(&path, data).map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

/// Delete all downloaded models.
pub fn delete_models(app: &AppHandle) -> Result<(), String> {
    let dir = models_dir(app)?;
    if dir.exists() {
        std::fs::remove_dir_all(&dir).map_err(|e| format!("Failed to delete models: {e}"))?;
    }
    Ok(())
}

/// Delete one tier's brain: its weights, marker and any paused download of
/// it. The player's own press in Settings → Coach; nothing else calls it.
/// The other tier, the voices and the speech engine are not touched.
pub fn delete_brain_tier(app: &AppHandle, tier: &str) -> Result<(), String> {
    if !is_brain_tier(tier) {
        return Err(format!("unknown brain tier {tier:?}"));
    }
    let brain_root = models_dir(app)?.join("brain");
    delete_brain_tier_in(&brain_root, tier)
}

/// Remove the older copy of `tier`'s brain (and a paused download of it)
/// left in the old single place: Settings → Coach, beside "An older copy of
/// this model is also on disk". The copy in use is not touched.
pub fn delete_older_copy(app: &AppHandle, tier: &str) -> Result<(), String> {
    if !is_brain_tier(tier) {
        return Err(format!("unknown brain tier {tier:?}"));
    }
    delete_older_copy_in(&models_dir(app)?.join("brain"), tier)
}

fn delete_brain_tier_in(brain_root: &Path, tier: &str) -> Result<(), String> {
    // A brain still in the old single place is adopted first, so what is
    // removed is exactly the tier the player named. With two copies of the
    // tier on disk (`Conflict`) the one in use, the folder's, is removed;
    // the older copy is left for its own Remove (and, being the tier's
    // only copy from then on, is adopted by the next call).
    match adopt_legacy_brain(brain_root) {
        Err(e) if legacy_tier(brain_root) == tier => {
            // It could not be moved, and it is the one the player asked to
            // delete: remove it where it is.
            eprintln!("[yames] deleting the {tier} brain in the old place: {e}");
            std::fs::remove_file(brain_root.join("model.bin"))
                .map_err(|e| format!("Failed to delete {tier} brain: {e}"))?;
            let _ = std::fs::remove_file(brain_root.join("tier"));
            let _ = std::fs::remove_file(brain_root.join(BRAIN_MARKER));
        }
        _ => {}
    }
    let dir = brain_root.join(tier);
    if dir.exists() {
        std::fs::remove_dir_all(&dir).map_err(|e| format!("Failed to delete {tier} brain: {e}"))?;
    }
    // A paused download of this tier left in the old place goes with it.
    if let Some(part) = stranded_part(brain_root, tier) {
        remove_if_present(&part)?;
    }
    Ok(())
}

/// Stop keeping a paused download: remove the `.part` of `url` for `tier`
/// (in the tier's directory, and in the old single place if one is left
/// there). Never touches `model.bin`.
pub fn discard_partial(app: &AppHandle, tier: &str, url: &str, asked_at: u64) -> Result<bool, String> {
    if tier == ROUTER_TIER {
        // The router's part lives in `models/router/`: `discard_partial_in`
        // with the models folder as the root removes it there (and looks for
        // none in the models folder itself, where none is ever written).
        return discard_router_when(router_offered(), &models_dir(app)?, url, asked_at);
    }
    if !is_brain_tier(tier) {
        return Err(format!("unknown brain tier {tier:?}"));
    }
    discard_if_current(&models_dir(app)?.join("brain"), tier, url, asked_at)
}

/// The router's Discard, pure in whether it is offered: refused while it
/// is not (`refuse_router_unless_offered`), nothing touched.
fn discard_router_when(offered: bool, models: &Path, url: &str, asked_at: u64) -> Result<bool, String> {
    refuse_router_unless_offered(offered)?;
    discard_if_current(models, ROUTER_TIER, url, asked_at)
}

fn discard_partial_in(brain_root: &Path, tier: &str, url: &str) -> Result<(), String> {
    for dir in [brain_root.join(tier), brain_root.to_path_buf()] {
        let part = part_path_for(&dir.join("model.bin"), url);
        remove_if_present(&part)?;
        // A record of a check that part had passed goes with it.
        remove_if_present(&verified_marker_path(&part))?;
    }
    Ok(())
}

/// Get the models directory path (for frontend to know where files go).
pub fn get_models_path(app: &AppHandle) -> Result<String, String> {
    let dir = models_dir(app)?;
    Ok(dir.to_string_lossy().to_string())
}

/// Recursively compute directory size in bytes.
fn dir_size(path: &PathBuf) -> u64 {
    if !path.exists() {
        return 0;
    }
    let mut total = 0u64;
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                total += dir_size(&p);
            } else if let Ok(meta) = p.metadata() {
                total += meta.len();
            }
        }
    }
    total
}

// ---------------------------------------------------------------------------
// Backend model download (survives frontend hot-reloads)
// ---------------------------------------------------------------------------

/// Shared cancel flag for the active download.
pub type DownloadCancelFlag = Arc<AtomicBool>;

/// The running download's controls. `cancel` stops it and keeps what was
/// fetched (a pause: the next start resumes); `discard` set with it also
/// removes the partial file once the transfer has stopped (a cancel).
#[derive(Clone)]
pub struct DownloadControl {
    pub cancel: DownloadCancelFlag,
    pub discard: Arc<AtomicBool>,
    /// The brain tier and URL it fetches; `None` for a voice repair.
    pub tier: Option<String>,
    pub url: Option<String>,
    /// This download's number. Every event it emits carries it, and once a
    /// newer download has started its events are not sent at all: a
    /// stopped download's late "cancelled" must not clear the state of the
    /// one that replaced it.
    pub generation: u64,
    life: Arc<TransferLife>,
    /// Transfers still running when this one was made. Its thread waits for
    /// all of them to have exited before it touches a file.
    previous: Vec<Arc<TransferLife>>,
}

impl DownloadControl {
    /// A new download, numbered after every earlier one. Make it only for a
    /// thread that will run (`start_download`, `start_voice_repair`): until
    /// that thread ends, the next download waits for it.
    pub fn new(tier: Option<String>, url: Option<String>) -> Self {
        let life = Arc::new(TransferLife {
            tier: tier.clone(),
            url: url.clone(),
            ended: std::sync::Mutex::new(false),
            changed: std::sync::Condvar::new(),
        });
        // Numbered under the same lock `discard_if_current` holds, so a
        // discard and a new start never interleave.
        let (generation, previous) = {
            let mut live = LIVE_TRANSFERS.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
            let generation = DOWNLOAD_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
            if tier.as_deref() == Some(ROUTER_TIER) {
                ROUTER_GENERATION.store(generation, Ordering::SeqCst);
            }
            live.retain(|t| !t.has_ended());
            let previous = live.clone();
            live.push(life.clone());
            (generation, previous)
        };
        DownloadControl {
            cancel: Arc::new(AtomicBool::new(false)),
            discard: Arc::new(AtomicBool::new(false)),
            tier,
            url,
            generation,
            life,
            previous,
        }
    }
}

// ---------------------------------------------------------------------------
// One transfer at a time
// ---------------------------------------------------------------------------
//
// Starting a download used to set the old one's cancel flag and start the
// new thread at once, but the old curl only notices the flag at its next
// progress line: two curls could append to one `.part`, and after a Cancel
// and a quick restart the old thread's discard could unlink the new
// transfer's part. Now a new download's thread first waits for every
// earlier one to have exited (they have all been told to stop by then; a
// stop is seen within about a second, at curl's next progress line or the
// checksum's next 8 MiB chunk), and gives up with a message rather than
// overlap if one has not exited within `PREVIOUS_STOP_WAIT`. Waiting rather
// than refusing outright because Pause then Resume, or Cancel then
// Download, is two quick presses the player expects to simply work.

/// The newest download's number (`DownloadControl::generation`).
static DOWNLOAD_GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// The newest ROUTER download's number (0: none yet). A router download's
/// events are sent until a newer router download starts, not merely any
/// newer download (`download_event_current`).
static ROUTER_GENERATION: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Download threads that have not exited yet.
static LIVE_TRANSFERS: std::sync::Mutex<Vec<Arc<TransferLife>>> = std::sync::Mutex::new(Vec::new());

/// How long a new download waits for the one it replaces to exit.
const PREVIOUS_STOP_WAIT: std::time::Duration = std::time::Duration::from_secs(90);

/// One download thread's lifetime, waited on by the next.
pub struct TransferLife {
    tier: Option<String>,
    url: Option<String>,
    ended: std::sync::Mutex<bool>,
    changed: std::sync::Condvar,
}

impl TransferLife {
    fn has_ended(&self) -> bool {
        *self.ended.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Wait until the thread has exited, or `deadline`. True when it has.
    fn wait_until(&self, deadline: std::time::Instant) -> bool {
        let mut ended = self.ended.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        while !*ended {
            let now = std::time::Instant::now();
            if now >= deadline {
                return false;
            }
            ended = self
                .changed
                .wait_timeout(ended, deadline - now)
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .0;
        }
        true
    }
}

/// Held by a download thread for its whole life; dropping it (a return, a
/// panic) is the thread's exit as far as the next download is concerned.
struct TransferEnd(Arc<TransferLife>);

impl Drop for TransferEnd {
    fn drop(&mut self) {
        *self.0.ended.lock().unwrap_or_else(std::sync::PoisonError::into_inner) = true;
        self.0.changed.notify_all();
    }
}

/// Wait for every earlier transfer in `previous` to have exited.
fn wait_for_previous(previous: &[Arc<TransferLife>], timeout: std::time::Duration) -> bool {
    let deadline = std::time::Instant::now() + timeout;
    previous.iter().all(|t| t.wait_until(deadline))
}

/// Wait for the transfers of `tier`'s `url` that are still exiting (a
/// paused one whose curl has not stopped yet), so a discard does not race
/// them. True when none is left.
pub fn wait_for_transfers_of(tier: &str, url: &str, timeout: std::time::Duration) -> bool {
    let matching: Vec<Arc<TransferLife>> = LIVE_TRANSFERS
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .iter()
        .filter(|t| t.tier.as_deref() == Some(tier) && t.url.as_deref() == Some(url))
        .cloned()
        .collect();
    wait_for_previous(&matching, timeout)
}

/// The newest download's number, for a discard to be tied to
/// (`discard_if_current`).
pub fn current_generation() -> u64 {
    DOWNLOAD_GENERATION.load(Ordering::SeqCst)
}

/// Discard a paused download's part, unless a download has started since
/// the Cancel was pressed (`asked_at`, `current_generation()` then). That
/// newer download is the player's later press (a Resume), and the part may
/// already be its own: the discard is dropped rather than remove bytes
/// under a running curl. Holds the lock `DownloadControl::new` numbers
/// under, so no start can slip between the check and the removal. True when
/// the part was discarded.
pub fn discard_if_current(brain_root: &Path, tier: &str, url: &str, asked_at: u64) -> Result<bool, String> {
    let _live = LIVE_TRANSFERS.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if DOWNLOAD_GENERATION.load(Ordering::SeqCst) != asked_at {
        return Ok(false);
    }
    discard_partial_in(brain_root, tier, url).map(|()| true)
}

/// The app, as a download thread emits through it: every
/// `model-download-progress` / `model-download-complete` payload carries the
/// download's `generation` and its `component` (`"brain"`, `"router"`,
/// `"voice"` for a repair; a progress event's own component, a voice's say,
/// is kept), and nothing is sent once a newer download has started
/// (`download_event_current`). Derefs to the `AppHandle` for everything else.
pub struct DownloadEvents {
    app: AppHandle,
    generation: u64,
    component: String,
}

impl std::ops::Deref for DownloadEvents {
    type Target = AppHandle;
    fn deref(&self) -> &AppHandle {
        &self.app
    }
}

impl DownloadEvents {
    fn emit<S: Serialize + Clone>(&self, event: &str, payload: S) -> tauri::Result<()> {
        match tag_download_event(payload, self.generation, &self.component) {
            Some(tagged) => self.app.emit(event, tagged),
            None => Ok(()),
        }
    }
}

/// The payload with its download's `generation` and `component` (added
/// when the payload has none), or `None` when the event is no longer
/// current (`download_event_current`: it is then not sent).
fn tag_download_event<S: Serialize>(payload: S, generation: u64, component: &str) -> Option<serde_json::Value> {
    let current = download_event_current(
        generation,
        component,
        DOWNLOAD_GENERATION.load(Ordering::SeqCst),
        ROUTER_GENERATION.load(Ordering::SeqCst),
    );
    if !current {
        return None;
    }
    let mut value = serde_json::to_value(payload).ok()?;
    if let Some(map) = value.as_object_mut() {
        map.insert("generation".to_string(), serde_json::Value::from(generation));
        map.entry("component").or_insert_with(|| serde_json::Value::from(component));
    }
    Some(value)
}

/// Whether a download's event is still worth sending, pure. A stock or voice
/// download's events stop once any newer download has started (unchanged).
/// The router's stop only once a newer ROUTER download has started (review
/// finding 1): a router transfer displaced by a stock download (Settings,
/// the wizard, "Update brain", a voice repair) still says it was paused, so
/// its row reads "paused" with its kept bytes instead of "running" for good.
/// Its events carry `component: "router"` and the frontend files them under
/// the router's row alone.
fn download_event_current(generation: u64, component: &str, newest: u64, newest_router: u64) -> bool {
    if component == ROUTER_COMPONENT {
        generation == newest_router
    } else {
        generation == newest
    }
}

/// The URLs `start_model_download` will fetch: the pinned brain file of the
/// tier asked for, and nothing else. The frontend's `MODEL_URLS` sends
/// exactly these (`brainArtifacts.test.ts`), the voices and the speech
/// engine come from Rust's own tables (`tts`), and no dev override or test
/// passes anything else through this command; so a `file://` URL, another
/// host or another tier's file is refused rather than handed to curl.
pub fn pinned_download(component: &str, tier: &str, url: &str) -> Result<&'static BrainArtifact, String> {
    pinned_download_when(router_offered(), component, tier, url)
}

/// `pinned_download`, pure: whether the router is offered is a parameter,
/// so its offered behaviour is tested while `ROUTER_OFFERED` is false. The
/// router's pin answers only component `"router"`, tier `"router"` and its
/// pinned URL, and only when offered; the stock tiers' answers do not depend
/// on it.
pub fn pinned_download_when(
    router_offered: bool,
    component: &str,
    tier: &str,
    url: &str,
) -> Result<&'static BrainArtifact, String> {
    match component {
        "brain" => artifact_for(tier, url)
            .ok_or_else(|| format!("not a download this app offers for the {tier:?} tier: {url}")),
        ROUTER_COMPONENT if !router_offered => Err("the router is not offered by this build".to_string()),
        ROUTER_COMPONENT if tier == ROUTER_TIER && url == ROUTER_DOWNLOAD.url => Ok(&ROUTER_DOWNLOAD),
        ROUTER_COMPONENT => Err(format!("not a download this app offers for the router: {tier:?} {url}")),
        _ => Err(format!("unknown download component {component:?}")),
    }
}

/// Progress event emitted to the frontend during download.
#[derive(Debug, Clone, Serialize)]
pub struct DownloadProgress {
    pub component: String,
    #[serde(rename = "downloadedBytes")]
    pub downloaded_bytes: u64,
    #[serde(rename = "totalBytes")]
    pub total_bytes: u64,
    pub fraction: f64,
    pub done: bool,
    /// `"transfer"` while bytes arrive; `"checking"` while the brain's
    /// SHA-256 is computed, `fraction` and the bytes then counting the
    /// bytes hashed.
    pub stage: &'static str,
}

impl DownloadProgress {
    fn transfer(component: String, downloaded: u64, total: u64, fraction: f64, done: bool) -> Self {
        DownloadProgress {
            component,
            downloaded_bytes: downloaded,
            total_bytes: total,
            fraction,
            done,
            stage: "transfer",
        }
    }
}

/// Why a brain download stopped short.
#[derive(Debug, PartialEq, Eq)]
pub enum BrainFetchError {
    /// The player paused or cancelled.
    Cancelled,
    /// Not enough room on the models' volume for what is left to fetch.
    Space { need: u64, free: u64 },
    /// The file arrived whole and its SHA-256 is not the pinned one. The
    /// file was removed; nothing the player had was touched.
    Checksum,
    Failed(String),
}

impl From<String> for BrainFetchError {
    fn from(e: String) -> Self {
        if e == "cancelled" {
            BrainFetchError::Cancelled
        } else {
            BrainFetchError::Failed(e)
        }
    }
}

/// The `model-download-complete` payload for a brain download that stopped.
fn brain_failure_event(e: &BrainFetchError, discarded: bool) -> serde_json::Value {
    match e {
        BrainFetchError::Cancelled => {
            serde_json::json!({ "success": false, "cancelled": true, "discarded": discarded })
        }
        BrainFetchError::Space { need, free } => serde_json::json!({
            "success": false,
            "code": "space",
            "needBytes": need,
            "freeBytes": free,
            "error": format!("not enough free space: {need} bytes needed, {free} free"),
        }),
        BrainFetchError::Checksum => serde_json::json!({
            "success": false,
            "code": "checksum",
            "error": "the downloaded file did not match its published checksum and was removed",
        }),
        BrainFetchError::Failed(msg) => serde_json::json!({ "success": false, "error": msg }),
    }
}

/// What a brain download leaves behind when it stopped: on a Cancel (the
/// discard flag set with the stop) its part is removed, now that curl has
/// been killed and waited for (or never ran) and the part is closed on
/// every platform; on a Pause it is kept. True when the part was removed.
fn after_brain_stop(brain_root: &Path, tier: &str, url: &str, e: &BrainFetchError, discard: &AtomicBool) -> bool {
    *e == BrainFetchError::Cancelled
        && discard.load(Ordering::Relaxed)
        && discard_partial_in(brain_root, tier, url).is_ok()
}

/// The first thing a download thread does: wait for every earlier transfer
/// to have exited. False (and the event sent) when one did not exit in
/// time.
fn begin_after_previous(app: &DownloadEvents, control: &DownloadControl) -> bool {
    if !wait_for_previous(&control.previous, PREVIOUS_STOP_WAIT) {
        let _ = app.emit(
            "model-download-complete",
            serde_json::json!({
                "success": false,
                "error": "the previous download is still stopping; try again in a moment",
            }),
        );
        return false;
    }
    // Stopped while it waited: the transfer below sees the flag before it
    // fetches a byte, and a Cancel's discard still runs as usual.
    true
}

/// Download a model file from `url` to the models directory.
/// Runs on a background thread. Emits "model-download-progress" events.
/// After the brain model, automatically downloads Piper binary + voice models.
/// Returns immediately. `control.cancel` can be set to abort (keeping the
/// partial file), with `control.discard` to also remove it.
///
/// The brain goes to its tier's own directory (`models/brain/<tier>/`), so
/// downloading one tier never touches the other's weights.
pub fn start_download(
    app: AppHandle,
    url: String,
    component: String,
    filename: String,
    tier: String,
    control: DownloadControl,
) {
    let cancel = control.cancel.clone();
    std::thread::spawn(move || {
        let _end = TransferEnd(control.life.clone());
        // Every event this thread sends carries `component` (review finding
        // 1): the two early failures below too, so a router's lands on the
        // router's row and not on the stock tiers'.
        let app = DownloadEvents { app, generation: control.generation, component: component.clone() };
        if !begin_after_previous(&app, &control) {
            return;
        }
        let models_dir = match app.path().app_data_dir() {
            Ok(d) => d.join("models"),
            Err(e) => {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({ "success": false, "error": format!("{e}") }),
                );
                return;
            }
        };

        // The router (leg c3d3b): its one file, through the brain's check,
        // into `models/router/`; no speech engine and no voices after it.
        // `start_model_download` lets it through only when the router is
        // offered (`pinned_download`); the pin is looked up again here.
        if component == ROUTER_COMPONENT {
            let outcome = match pinned_download(&component, &tier, &url) {
                Ok(pin) => fetch_router_in(&models_dir.join(ROUTER_TIER), &url, pin, &cancel, &mut |d, t, f, stage| {
                    let _ = app.emit(
                        "model-download-progress",
                        DownloadProgress {
                            component: ROUTER_COMPONENT.to_string(),
                            downloaded_bytes: d,
                            total_bytes: t,
                            fraction: f,
                            done: false,
                            stage,
                        },
                    );
                }),
                Err(e) => Err(BrainFetchError::Failed(e)),
            };
            let event = match outcome {
                Ok(()) => {
                    let bytes = file_len(&models_dir.join(ROUTER_TIER).join("model.bin"));
                    let _ = app.emit(
                        "model-download-progress",
                        DownloadProgress::transfer(ROUTER_COMPONENT.to_string(), bytes, bytes, 1.0, true),
                    );
                    serde_json::json!({ "success": true, "tier": ROUTER_TIER })
                }
                Err(e) => {
                    let discarded = after_brain_stop(&models_dir, ROUTER_TIER, &url, &e, &control.discard);
                    brain_failure_event(&e, discarded)
                }
            };
            let mut event = event;
            event["component"] = serde_json::Value::from(ROUTER_COMPONENT);
            let _ = app.emit("model-download-complete", event);
            return;
        }

        // Step 1: Download the brain model.
        //
        // Skipped only when what is on disk is exactly what was asked for
        // — right family, right tier, per the `model.json` marker. That
        // covers both T04 migrations (a legacy Qwen2.5/Phi-3.5 install has
        // no marker, so it re-downloads and "Update brain" actually
        // updates) and the tier switch that used to silently no-op.
        if component == "brain" {
            if let Err(e) = fetch_brain(&app, &models_dir, &url, &tier, &cancel) {
                let discarded = after_brain_stop(&models_dir.join("brain"), &tier, &url, &e, &control.discard);
                let _ = app.emit("model-download-complete", brain_failure_event(&e, discarded));
                return;
            }
        } else {
            // Not a brain: the one-file path as it always was.
            if let Err(e) = do_download(&app, &url, &component, &filename, &tier, &cancel, &component) {
                let event = if e == "cancelled" {
                    serde_json::json!({ "success": false, "cancelled": true })
                } else {
                    serde_json::json!({ "success": false, "error": e })
                };
                let _ = app.emit("model-download-complete", event);
                return;
            }
        }

        // Step 2: Download Piper binary + voices (if not already present)

        // Download Piper binary. The completeness check has to gate on
        // the dylibs too, not just the `piper` executable — an earlier
        // build shipped with a check that only verified `piper/piper`
        // existed. When a previous tarball extraction had dropped the
        // shared libraries (`libespeak-ng.1.dylib`,
        // `libonnxruntime.1.14.1.dylib`, `libpiper_phonemize.1.dylib`)
        // the executable was on disk but crashed at launch with
        // `dyld: Library not loaded`. The old check then skipped the
        // re-download because the binary "existed", leaving the user
        // permanently stuck. We now require all four files (binary +
        // three dylibs) and wipe the piper/ dir before re-extracting
        // so a partial leftover can't shadow the fresh tarball.
        // Capture engine/voice failures as we go so the final
        // `model-download-complete` event can report ACCURATE success
        // instead of falsely claiming the install is done. Before this
        // tracking was added, the function unconditionally emitted
        // `{ success: true }` at the end even when curl had failed on
        // every URL (e.g. behind a VPN that blocks HuggingFace), so
        // the UI showed "Practice coach available!" with no voices on
        // disk — silently broken. See the per-failure assignments
        // below and the final-state check at the end of this thread.
        let mut piper_error: Option<String> = None;
        let mut voice_errors: Vec<(String, String)> = Vec::new();

        let piper_dir = models_dir.join("piper");
        // Skip the engine install only if it already PASSES the smoke
        // test (binary launches, libraries resolve). Filesystem
        // presence isn't enough — a half-extracted or corrupted prior
        // install would silently pass a `.exists()` check and then
        // crash at speak time.
        if crate::tts::piper_smoke_test(&piper_dir).is_err() {
            // One shared installer for both entry points — download,
            // size-check, wipe, extract (tar.gz or zip depending on the
            // platform), per-OS fixups, smoke test, verified marker.
            if let Err(e) = install_piper_engine(&app, &models_dir, &cancel) {
                if e == "cancelled" {
                    let _ = app.emit(
                        "model-download-complete",
                        serde_json::json!({ "success": false, "cancelled": true }),
                    );
                    return;
                }
                eprintln!("[yames] Piper engine install failed: {e}");
                piper_error = Some(e.clone());
                let _ = app.emit(
                    "model-download-progress",
                    DownloadProgress {
                        component: format!("Piper TTS engine (failed: {e})"),
                        downloaded_bytes: 0,
                        total_bytes: 0,
                        fraction: 0.0,
                        done: true,
                        stage: "transfer",
                    },
                );
            }
        }

        // Download voice models
        let voice_dir = models_dir.join("voice");
        let _ = std::fs::create_dir_all(&voice_dir);
        for (voice_id, onnx_url, json_url) in crate::tts::voice_model_urls() {
            let onnx_name = format!("en_US-{voice_id}-medium.onnx");
            let json_name = format!("en_US-{voice_id}-medium.onnx.json");
            let onnx_path = voice_dir.join(&onnx_name);
            let json_path = voice_dir.join(&json_name);
            // Skip only if BOTH files are present AND big enough to be
            // real. Previously this was a `.exists()` check, which let
            // a 1 KB HTML error page (saved by a flaky earlier
            // download) shadow a real redownload — the user got stuck
            // with a "voice present but corrupted" state and no way
            // out except manually deleting the file. Size-gating
            // matches what `tts::list_voices` already does at runtime.
            if voice_already_valid(&onnx_path, &json_path) {
                continue;
            }
            // Wipe any partial/corrupt leftovers so the redownload
            // can't be poisoned by stale bytes mixed with new ones.
            let _ = std::fs::remove_file(&onnx_path);
            let _ = std::fs::remove_file(&json_path);
            if cancel.load(Ordering::Relaxed) {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({ "success": false, "cancelled": true }),
                );
                return;
            }
            let label = format!("Voice: {voice_id}");
            let _ = app.emit(
                "model-download-progress",
                DownloadProgress {
                    component: label.clone(),
                    downloaded_bytes: 0,
                    total_bytes: 0,
                    fraction: 0.0,
                    done: false,
                    stage: "transfer",
                },
            );
            // Download .onnx + validate. The size check after curl
            // catches the case where the server returned a 200 + tiny
            // HTML body (CDN error, captive portal, proxy block) which
            // curl happily saves as the "completed" download. Without
            // this, the corrupt file would slip through and the user
            // would hit silence-then-`say`-fallback at first speak.
            if let Err(e) = curl_download(&app, onnx_url, &onnx_path, &cancel, &label) {
                if e == "cancelled" {
                    let _ = app.emit(
                        "model-download-complete",
                        serde_json::json!({ "success": false, "cancelled": true }),
                    );
                    return;
                }
                eprintln!("[yames] Failed to download voice {voice_id}: {e}");
                let _ = app.emit(
                    "model-download-progress",
                    DownloadProgress {
                        component: format!("Voice: {voice_id} (failed: {e})"),
                        downloaded_bytes: 0,
                        total_bytes: 0,
                        fraction: 0.0,
                        done: true,
                        stage: "transfer",
                    },
                );
                voice_errors.push((voice_id.to_string(), e.clone()));
                continue;
            }
            if let Err(e) = verify_voice_onnx(&onnx_path) {
                eprintln!("[yames] Voice {voice_id} .onnx failed validation: {e}");
                let _ = std::fs::remove_file(&onnx_path);
                let _ = app.emit(
                    "model-download-progress",
                    DownloadProgress {
                        component: format!("Voice: {voice_id} (invalid: {e})"),
                        downloaded_bytes: 0,
                        total_bytes: 0,
                        fraction: 0.0,
                        done: true,
                        stage: "transfer",
                    },
                );
                voice_errors.push((voice_id.to_string(), e));
                continue;
            }
            // Download .onnx.json sidecar + validate. The sidecar is
            // small (~5 KB) so a truncated 0-byte or 1-byte file is
            // the most common failure; size check still catches it.
            if let Err(e) = curl_download(&app, json_url, &json_path, &cancel, &label) {
                if e == "cancelled" {
                    let _ = app.emit(
                        "model-download-complete",
                        serde_json::json!({ "success": false, "cancelled": true }),
                    );
                    return;
                }
                eprintln!("[yames] Failed to download voice {voice_id} sidecar: {e}");
                // Remove the orphaned .onnx so the next attempt
                // re-downloads both together — otherwise the next run
                // sees a valid .onnx and a missing .json and considers
                // the voice "valid".
                let _ = std::fs::remove_file(&onnx_path);
                voice_errors.push((voice_id.to_string(), format!("sidecar: {e}")));
                continue;
            }
            if let Err(e) = verify_voice_json(&json_path) {
                eprintln!("[yames] Voice {voice_id} .onnx.json failed validation: {e}");
                let _ = std::fs::remove_file(&onnx_path);
                let _ = std::fs::remove_file(&json_path);
                voice_errors.push((voice_id.to_string(), format!("sidecar: {e}")));
                continue;
            }
        }

        // Final state check. Before this was added the function emitted
        // `{ success: true }` unconditionally, which is how the "Practice
        // coach available!" banner showed up even when every curl call
        // had failed (e.g. behind a VPN that blocks HuggingFace) and
        // there were no voice files on disk. Now we surface the real
        // state: if Piper didn't install, that's the headline error; if
        // Piper is fine but one or more voices failed, report the
        // voices. Only when the engine is installed AND at least one
        // voice download succeeded do we emit success.
        // Final engine check — smoke test the binary so the success
        // signal matches reality (binary actually launches, libraries
        // resolve). If an upstream step recorded a specific error
        // already, prefer that; otherwise re-run the smoke test so
        // the error string we emit matches whatever's actually broken.
        let engine_check = crate::tts::piper_smoke_test(&piper_dir);
        if engine_check.is_err() || piper_error.is_some() {
            let err = piper_error
                .or_else(|| engine_check.err())
                .unwrap_or_else(|| "Speech engine install incomplete".to_string());
            // Append the OS-specific remediation sentence: on Windows
            // and Linux the failure modes (AV quarantine, a zip that no
            // extractor could open, missing espeak-ng-data) are nothing
            // like macOS's Gatekeeper story, and the raw error alone
            // gives the user nothing to act on.
            let hint = crate::tts::engine_missing_hint(&models_dir);
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({
                    "success": false,
                    "error": format!("Speech engine couldn't be installed: {err}. {hint}"),
                }),
            );
            return;
        }
        // Engine smoke test passed. Write the verified marker so hot-path
        // callers (`tts::piper_runnable`, used on every Settings render and
        // every voice-preview click) can trust the install without paying
        // a subprocess on each check. This is the cheap proxy for "we
        // ran `piper --help` and it didn't dyld-crash on this machine".
        let marker = piper_dir.join(crate::tts::PIPER_VERIFIED_MARKER);
        if let Err(e) = std::fs::write(&marker, b"") {
            eprintln!(
                "[yames] Failed to write piper verified marker at {}: {e}",
                marker.display(),
            );
        }
        if !voice_errors.is_empty() {
            let names = voice_errors
                .iter()
                .map(|(v, _)| v.as_str())
                .collect::<Vec<_>>()
                .join(", ");
            let first_err = &voice_errors[0].1;
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({
                    "success": false,
                    "error": format!("Voice download failed ({names}): {first_err}"),
                }),
            );
            return;
        }
        let _ = app.emit(
            "model-download-complete",
            serde_json::json!({ "success": true, "tier": tier }),
        );
    });
}

/// Command line for one download.
///
/// Split out from `curl_download` so the flags are assertable in a unit
/// test — the Studio brain is 4.7 GiB and the previous line could not
/// fetch it on ordinary broadband:
///
///   * `--max-time 600` is a *wall-clock* cap on the whole transfer, so a
///     4.7 GiB download failed after ten minutes no matter how healthy
///     the connection was, and `--retry 3` then restarted it from zero
///     three more times. Replaced by `--speed-time`/`--speed-limit`,
///     which abort only when the transfer has actually stalled
///     (< 10 KB/s sustained for 60 s).
///   * `-C -` is passed unconditionally rather than only when a `.part`
///     already exists. curl resumes from the local file's length, which
///     is 0 when it is absent — so the flag is a no-op on a fresh
///     download and the thing that saves the first 3 GiB on a retry.
/// Where the in-progress bytes for `url` live.
///
/// Keyed by the URL, not just by the destination: both brain tiers used
/// to land on `models/brain/model.bin` (each has its own directory since
/// leg ms2, and the key still guards a URL change), so a single `model.part` plus the
/// unconditional `-C -` below would let an abandoned 2.3 GiB Standard
/// download be resumed *into* a Studio request — producing a
/// Frankenstein file large enough to clear the size floor. A per-URL name
/// makes that impossible. Parts are renamed away on success; an abandoned
/// one is cleaned up by "Remove models".
fn part_path_for(dest: &std::path::Path, url: &str) -> PathBuf {
    // FNV-1a — a stable, dependency-free file-name key. Not a security
    // hash; collisions here would only mean sharing a resume buffer.
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for byte in url.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x1000_0000_01b3);
    }
    dest.with_extension(format!("{hash:016x}.part"))
}

fn curl_args(url: &str, part_path: &std::path::Path) -> Vec<std::ffi::OsString> {
    use std::ffi::OsString;
    let mut args: Vec<OsString> = [
        "-L",
        "--retry",
        "3",
        "--retry-delay",
        "2",
        "--connect-timeout",
        "15",
        // Abort a stalled transfer, never a slow-but-moving one.
        "--speed-time",
        "60",
        "--speed-limit",
        "10240",
        // Resume whatever is already in the .part file.
        "-C",
        "-",
        "--progress-bar",
        "-o",
    ]
    .iter()
    .map(OsString::from)
    .collect();
    args.push(part_path.as_os_str().to_os_string());
    // Everything after `--` is a URL, never an option.
    args.push(OsString::from("--"));
    args.push(OsString::from(url));
    args
}

/// Download a file with curl, then rename it into place. Returns Ok(()) on
/// success.
fn curl_download(
    app: &DownloadEvents,
    url: &str,
    dest: &std::path::Path,
    cancel: &AtomicBool,
    label: &str,
) -> Result<(), String> {
    let part_path = part_path_for(dest, url);
    eprintln!("[yames] curl_download: url={url} dest={}", dest.display());
    curl_fetch(url, &part_path, cancel, None, &mut |downloaded, total, fraction| {
        let _ = app.emit(
            "model-download-progress",
            DownloadProgress::transfer(label.to_string(), downloaded, total, fraction, false),
        );
    })?;
    std::fs::rename(&part_path, dest).map_err(|e| format!("Failed to rename file: {e}"))?;
    Ok(())
}

/// Fetch `url` into `part_path` with curl, resuming what is already there.
/// Leaves the part where it is (on success, failure and cancel alike):
/// the caller decides what becomes of it.
///
/// `on_progress(downloaded, total, fraction)` at most every 200 ms. The
/// bytes are the part file's length, so they count what an earlier run
/// fetched too; with `expected` known the fraction is of the whole file
/// (curl's own percentage counts only what this run transfers, which on a
/// resume is not the whole).
fn curl_fetch(
    url: &str,
    part_path: &Path,
    cancel: &AtomicBool,
    expected: Option<u64>,
    on_progress: &mut dyn FnMut(u64, u64, f64),
) -> Result<(), String> {
    use std::process::{Command, Stdio};

    if cancel.load(Ordering::Relaxed) {
        return Err("cancelled".to_string());
    }

    let mut cmd = Command::new("curl");
    cmd.args(curl_args(url, &part_path))
        .stderr(Stdio::piped())
        .stdout(Stdio::null());

    // Log proxy env for debugging
    for var in &["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy"] {
        if let Ok(val) = std::env::var(var) {
            eprintln!("[yames]   {var}={val}");
        }
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start curl: {e}"))?;
    let stderr = child.stderr.take().unwrap();

    // curl --progress-bar uses \r (carriage return) not \n, so read byte-by-byte
    let mut last_emit = std::time::Instant::now();
    let mut line_buf = String::new();
    let mut reader = std::io::BufReader::new(stderr);
    loop {
        use std::io::Read;
        let mut byte = [0u8; 1];
        match reader.read(&mut byte) {
            Ok(0) => break, // EOF
            Ok(_) => {
                if byte[0] == b'\r' || byte[0] == b'\n' {
                    if !line_buf.is_empty() {
                        if cancel.load(Ordering::Relaxed) {
                            let _ = child.kill();
                            let _ = child.wait();
                            return Err("cancelled".to_string());
                        }
                        if let Some(pct) = parse_curl_progress(&line_buf) {
                            if last_emit.elapsed().as_millis() > 200 {
                                let downloaded = file_len(part_path);
                                let (total, fraction) = match expected {
                                    Some(total) if total > 0 => {
                                        (total, (downloaded as f64 / total as f64).min(1.0))
                                    }
                                    _ => (0, pct / 100.0),
                                };
                                on_progress(downloaded, total, fraction);
                                last_emit = std::time::Instant::now();
                            }
                        }
                        line_buf.clear();
                    }
                } else {
                    line_buf.push(byte[0] as char);
                }
            }
            Err(_) => break,
        }
    }

    let status = child.wait().map_err(|e| format!("curl failed: {e}"))?;
    if !status.success() {
        // The `.part` file is deliberately LEFT on disk. Deleting it threw
        // away every byte already fetched, so a Studio download that died
        // at 4 GiB started again from zero on the next attempt; keeping it
        // is what makes the unconditional `-C -` above worth having. The
        // size floors (`min_brain_bytes`, `verify_voice_onnx`) are what
        // stop a junk `.part` from ever being promoted to the real name.
        return Err(format!("curl exited with status {status}"));
    }

    if !part_path.exists() {
        return Err("curl completed but no file was written".to_string());
    }
    Ok(())
}

/// Fetch, check and adopt one tier's brain, in its own directory.
///
///   1. A paused download of this file in the old single place moves to
///      the tier's directory (`adopt_legacy_brain` also adopts an older
///      install's brain first, so nothing is ever fetched over it).
///   2. Free space: with the file's size pinned, the bytes still to fetch
///      must fit on the volume, or nothing starts.
///   3. The transfer resumes the tier's `.part` (skipped when the part is
///      already the pinned size: a pause during the check).
///   4. `finish_brain_part` checks size and SHA-256 and renames the part
///      over `model.bin`; until that rename the weights on disk are
///      whatever they were.
fn fetch_brain(
    app: &DownloadEvents,
    models_dir: &Path,
    url: &str,
    tier: &str,
    cancel: &AtomicBool,
) -> Result<(), BrainFetchError> {
    if !is_brain_tier(tier) {
        return Err(BrainFetchError::Failed(format!("unknown brain tier {tier:?}")));
    }
    // Stopped while it waited for the previous transfer
    // (`begin_after_previous`): nothing is touched, and a Cancel's discard
    // runs as for any stop.
    if cancel.load(Ordering::Relaxed) {
        return Err(BrainFetchError::Cancelled);
    }
    let brain_root = models_dir.join("brain");
    // A `Conflict` (an older copy of this tier in the old place) is no
    // reason to stop: the download goes to the tier's own folder, and the
    // older copy is left exactly where it is.
    if let Err(e) = adopt_legacy_brain(&brain_root) {
        // A brain that could not be moved must not be fetched over.
        if brain_root.join("model.bin").is_file() {
            return Err(BrainFetchError::Failed(format!(
                "the brain already on disk could not be moved to its own folder: {e}"
            )));
        }
    }
    let dir = brain_root.join(tier);
    let dest = dir.join("model.bin");
    if dest.is_file() && brain_matches_request(&dir, url, tier) {
        // Already exactly this file: only the voices may be missing.
        return Ok(());
    }
    // Before fetching gigabytes, not only before the rename.
    refuse_foreign_weights(&dir, tier)?;
    std::fs::create_dir_all(&dir).map_err(|e| BrainFetchError::Failed(format!("Failed to create dir: {e}")))?;
    let artifact = artifact_for(tier, url);
    let part = part_path_for(&dest, url);
    let expected = artifact.map(|a| a.bytes);

    if let (Some(total), Some(free)) = (expected, free_space_bytes(&dir)) {
        let need = total.saturating_sub(file_len(&part));
        if free < need {
            return Err(BrainFetchError::Space { need, free });
        }
    }

    let emit = |downloaded: u64, total: u64, fraction: f64, stage: &'static str| {
        let _ = app.emit(
            "model-download-progress",
            DownloadProgress {
                component: "brain".to_string(),
                downloaded_bytes: downloaded,
                total_bytes: total,
                fraction,
                done: false,
                stage,
            },
        );
    };
    if expected.is_none() || expected != Some(file_len(&part)) {
        eprintln!("[yames] brain download: tier={tier} url={url} part={}", part.display());
        curl_fetch(url, &part, cancel, expected, &mut |d, t, f| emit(d, t, f, "transfer"))?;
    }
    finish_brain_part(&dir, &part, url, tier, artifact, min_brain_bytes(tier), cancel, &mut |d, t| {
        emit(d, t, if t > 0 { d as f64 / t as f64 } else { 0.0 }, "checking")
    })?;
    let bytes = file_len(&dest);
    let _ = app.emit(
        "model-download-progress",
        DownloadProgress::transfer("brain".to_string(), bytes, bytes, 1.0, true),
    );
    Ok(())
}

/// Fetch, check and adopt the router's file in `dir` (`models/router/`),
/// through the stock tiers' own steps: the transfer resumes the URL's part
/// (skipped when the part already has the pinned size), then
/// `finish_brain_part` checks the exact size and the SHA-256 and only then
/// renames the part over `model.bin`, with a marker that records the hash
/// (`router_whole_in` reads it before any load). `on_progress(done, total,
/// fraction, stage)`, stage `"transfer"` or `"checking"`.
fn fetch_router_in(
    dir: &Path,
    url: &str,
    pin: &BrainArtifact,
    cancel: &AtomicBool,
    on_progress: &mut dyn FnMut(u64, u64, f64, &'static str),
) -> Result<(), BrainFetchError> {
    if cancel.load(Ordering::Relaxed) {
        return Err(BrainFetchError::Cancelled);
    }
    if pin.sha256.is_none() || pin.bytes == 0 {
        // Never a router without its hash and size: nothing is fetched.
        return Err(BrainFetchError::Failed("the router's pin has no checksum".to_string()));
    }
    // A download stopped between its two renames is finished, not fetched
    // again (review finding 4).
    settle_router_marker(dir, pin);
    if router_whole_in(dir, pin) {
        // Already exactly this file.
        return Ok(());
    }
    // Never over a stock tier's weights put here by an older build or a hand.
    refuse_foreign_weights(dir, ROUTER_TIER)?;
    std::fs::create_dir_all(dir).map_err(|e| BrainFetchError::Failed(format!("Failed to create dir: {e}")))?;
    // Anything at `model.bin` that is not a regular file (a folder, a link)
    // would fail the rename at the end of every retry (review finding 6).
    clear_non_file(&dir.join("model.bin")).map_err(BrainFetchError::Failed)?;
    let part = part_path_for(&dir.join("model.bin"), url);
    if let Some(free) = free_space_bytes(dir) {
        let need = pin.bytes.saturating_sub(file_len(&part));
        if free < need {
            return Err(BrainFetchError::Space { need, free });
        }
    }
    if file_len(&part) != pin.bytes {
        eprintln!("[yames] router download: url={url} part={}", part.display());
        curl_fetch(url, &part, cancel, Some(pin.bytes), &mut |d, t, f| on_progress(d, t, f, "transfer"))?;
    }
    finish_brain_part(dir, &part, url, ROUTER_TIER, Some(pin), pin.bytes, cancel, &mut |d, t| {
        on_progress(d, t, if t > 0 { d as f64 / t as f64 } else { 0.0 }, "checking")
    })
}

/// Remove `path` itself when it is there and not a regular file: a folder
/// with whatever is in it, or a link (the link, never what it points at).
/// A regular file, or nothing, is left alone. Only the router's fetch calls
/// it, on `models/router/model.bin`.
fn clear_non_file(path: &Path) -> Result<(), String> {
    let Ok(meta) = std::fs::symlink_metadata(path) else {
        return Ok(());
    };
    let kind = meta.file_type();
    if kind.is_file() {
        return Ok(());
    }
    let removed = if kind.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        // A link (to a file or a folder), or something stranger. Windows
        // removes a directory link with `remove_dir`.
        std::fs::remove_file(path).or_else(|_| std::fs::remove_dir(path))
    };
    removed.map_err(|e| format!("{} is not a file and could not be removed: {e}", path.display()))
}

/// Check a fetched part and adopt it as the tier's `model.bin`.
///
/// With a pinned artifact the size must be exact: shorter is kept (curl
/// said it was done, but the next start can still resume it), longer is
/// removed (no resume can fix it). Without one, the tier's size floor
/// stands in, as before. Then the SHA-256, when one is pinned: hashed in
/// 8 MiB chunks on this (the download's) thread, `on_hash(done, total)`
/// after each, the cancel flag read between chunks (a pause here keeps the
/// whole part; the next start skips the transfer and checks again). A
/// mismatch removes the part: it is whole, so resuming it fetches nothing.
///
/// Only then are the marker and tier file written and the part renamed
/// over `model.bin`, the one atomic step that changes what is on disk.
#[allow(clippy::too_many_arguments)]
fn finish_brain_part(
    dir: &Path,
    part: &Path,
    url: &str,
    tier: &str,
    artifact: Option<&BrainArtifact>,
    floor: u64,
    cancel: &AtomicBool,
    on_hash: &mut dyn FnMut(u64, u64),
) -> Result<(), BrainFetchError> {
    // A stopped download renames nothing. The flag is read here, after the
    // check (hashed or vouched for) and once more just before the rename:
    // with a full-size part curl is skipped, and with a vouched-for part no
    // hash runs, so nothing else on this path would read it.
    let stopped = || cancel.load(Ordering::Relaxed);
    if stopped() {
        return Err(BrainFetchError::Cancelled);
    }
    let bytes = file_len(part);
    match artifact {
        Some(a) if bytes < a.bytes => {
            return Err(BrainFetchError::Failed(format!(
                "the download stopped at {bytes} of {} bytes; try again to resume it",
                a.bytes
            )));
        }
        Some(a) if bytes > a.bytes => {
            let _ = std::fs::remove_file(part);
            let _ = std::fs::remove_file(verified_marker_path(part));
            return Err(BrainFetchError::Failed(format!(
                "the download is {bytes} bytes, larger than the {} published; it was removed",
                a.bytes
            )));
        }
        Some(_) => {}
        None if bytes < floor => {
            // A truncated or proxy-substituted file is removed so the next
            // attempt starts clean.
            let _ = std::fs::remove_file(part);
            return Err(BrainFetchError::Failed(format!(
                "downloaded model is only {bytes} bytes (expected at least {} GB) — the file may be corrupted or intercepted by a proxy",
                floor / (1024 * 1024 * 1024),
            )));
        }
        None => {}
    }
    // Never over another tier's file (a brain misfiled by an older build):
    // the verified part stays for when that is sorted out.
    refuse_foreign_weights(dir, tier)?;
    let sidecar = verified_marker_path(part);
    let part_stamp = modified_stamp(part);
    let mut verified: Option<&str> = None;
    if let Some(expected) = artifact.and_then(|a| a.sha256) {
        if sidecar_vouches(&sidecar, bytes, expected, part_stamp.as_deref()) {
            // Checked already, by a run whose rename then failed: the part
            // has the same length and modification time it had when it
            // matched, so it is not read again.
            on_hash(bytes, bytes);
        } else {
            let actual = sha256_file(part, cancel, on_hash)?;
            if !actual.eq_ignore_ascii_case(expected) {
                eprintln!(
                    "[yames] brain checksum mismatch for {tier}: expected {expected}, got {actual}"
                );
                let _ = std::fs::remove_file(part);
                let _ = std::fs::remove_file(&sidecar);
                return Err(BrainFetchError::Checksum);
            }
        }
        verified = Some(expected);
    }
    if stopped() {
        return Err(BrainFetchError::Cancelled);
    }
    // The order is what keeps the marker and the weights describing each
    // other at every point:
    //   1. the new marker goes beside the PART (`<part>.verified.json`),
    //   2. the part is renamed over `model.bin`, the one step that changes
    //      the weights; if it fails (Windows, over a mapped file) the old
    //      marker and the old weights are both still in place, and the
    //      part and its record are kept for the retry,
    //   3. the record is renamed over `model.json`; a stop between 2 and 3
    //      is finished by the next `adopt_legacy_brain`
    //      (`settle_verified_marker`), and until then the old marker's
    //      `bytes` do not match the new weights, so it is not believed.
    let marker = brain_marker_json(url, tier, bytes, verified, part_stamp.as_deref());
    write_synced(&sidecar, marker.to_string().as_bytes()).map_err(BrainFetchError::Failed)?;
    write_synced(&dir.join("tier"), tier.as_bytes())
        .map_err(|e| BrainFetchError::Failed(format!("Failed to write tier: {e}")))?;
    // The two renames under the adoption lock: a status poll's
    // `settle_verified_marker` (which runs under it) can then never move the
    // record between them. Nothing else is held here, so the lock order
    // (residency, coach engine, ADOPTION, RESIDENT_BRAIN) is kept.
    let _adoption = ADOPTION.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    if stopped() {
        return Err(BrainFetchError::Cancelled);
    }
    std::fs::rename(part, dir.join("model.bin"))
        .map_err(|e| BrainFetchError::Failed(format!("Failed to rename file: {e}")))?;
    sync_dir(dir);
    std::fs::rename(&sidecar, dir.join(BRAIN_MARKER))
        .map_err(|e| BrainFetchError::Failed(format!("Failed to record the new model: {e}")))?;
    sync_dir(dir);
    Ok(())
}

/// Refuse to put a download in `dir` while its `model.bin` is, by its own
/// record or its size, another tier's file (`weights_tier`). Reported,
/// never done: the file stays exactly as it is.
fn refuse_foreign_weights(dir: &Path, tier: &str) -> Result<(), BrainFetchError> {
    match weights_tier(dir) {
        Some(found) if found != tier => Err(BrainFetchError::Failed(format!(
            "the {tier} folder ({}) holds the {found} model's file; it was left as it is and nothing was downloaded over it",
            dir.display()
        ))),
        _ => Ok(()),
    }
}

/// Where a verified download's marker waits for its weights' rename.
fn verified_marker_path(part: &Path) -> PathBuf {
    part.with_extension("verified.json")
}

/// A file's modification time, as a string precise to the nanosecond the
/// platform keeps.
fn modified_stamp(path: &Path) -> Option<String> {
    let t = std::fs::metadata(path).ok()?.modified().ok()?;
    let d = t.duration_since(std::time::UNIX_EPOCH).ok()?;
    Some(format!("{}.{:09}", d.as_secs(), d.subsec_nanos()))
}

/// Whether the record beside a part says this very part (same length, same
/// modification time) already matched `sha256`.
fn sidecar_vouches(sidecar: &Path, bytes: u64, sha256: &str, stamp: Option<&str>) -> bool {
    let Some(stamp) = stamp else {
        return false;
    };
    let Ok(raw) = std::fs::read_to_string(sidecar) else {
        return false;
    };
    let Ok(m) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return false;
    };
    m.get("bytes").and_then(serde_json::Value::as_u64) == Some(bytes)
        && m.get("sha256").and_then(serde_json::Value::as_str) == Some(sha256)
        && m.get("partModified").and_then(serde_json::Value::as_str) == Some(stamp)
}

/// Finish a download stopped between its two renames: the part is gone
/// (renamed over `model.bin`) and its record is still beside where it was.
/// The record becomes the marker when the weights are the size it records
/// and carry the part's modification time it records; otherwise it
/// describes nothing on disk and is removed (a small file of ours, never
/// weights).
fn settle_verified_marker(dir: &Path, tier: &str) {
    let Some(a) = pinned_for_tier(tier) else {
        return;
    };
    settle_verified_marker_for(dir, a.url);
}

/// The router's `settle_verified_marker` (review finding 4), under the
/// adoption lock `finish_brain_part` renames under. Run at the next status
/// read (only when offered) and the next download start. No hash: the
/// record beside the part was written only after the SHA-256 matched, and
/// it is believed only for weights of the size and time it records; `router_whole_in`
/// still wants the pinned size, tier and hash from it before any load.
fn settle_router_marker(dir: &Path, pin: &BrainArtifact) {
    let _adoption = ADOPTION.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    settle_verified_marker_for(dir, pin.url);
}

/// `settle_verified_marker` for the part of `url` in `dir`.
fn settle_verified_marker_for(dir: &Path, url: &str) {
    let part = part_path_for(&dir.join("model.bin"), url);
    let sidecar = verified_marker_path(&part);
    if part.exists() || !sidecar.is_file() {
        return;
    }
    let record = std::fs::read_to_string(&sidecar)
        .ok()
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok());
    let recorded = record.as_ref().and_then(|m| m.get("bytes").and_then(serde_json::Value::as_u64));
    // The size AND the part's modification time it recorded (c3d3g review,
    // L2): the rename keeps the time, so the renamed part matches both, and
    // weights of the same size that are not that part (an older copy left
    // when the part vanished without its record) do not. Every record has
    // had `partModified` since records were first written (35aa5fd0).
    let recorded_stamp = record
        .as_ref()
        .and_then(|m| m.get("partModified").and_then(serde_json::Value::as_str).map(str::to_string));
    let weights = dir.join("model.bin");
    if recorded.is_some()
        && recorded == std::fs::metadata(&weights).ok().map(|m| m.len())
        && recorded_stamp.is_some()
        && recorded_stamp == modified_stamp(&weights)
    {
        if std::fs::rename(&sidecar, dir.join(BRAIN_MARKER)).is_ok() {
            sync_dir(dir);
        }
    } else {
        let _ = std::fs::remove_file(&sidecar);
    }
}

/// SHA-256 of a file, lowercase hex, read in 8 MiB chunks. Returns
/// `Err("cancelled")` (as a `BrainFetchError::Cancelled`) when the cancel
/// flag is set between chunks.
fn sha256_file(
    path: &Path,
    cancel: &AtomicBool,
    on_progress: &mut dyn FnMut(u64, u64),
) -> Result<String, BrainFetchError> {
    use sha2::{Digest, Sha256};
    use std::io::Read;
    let mut file = std::fs::File::open(path)
        .map_err(|e| BrainFetchError::Failed(format!("open {}: {e}", path.display())))?;
    let total = file.metadata().map(|m| m.len()).unwrap_or(0);
    let mut hasher = Sha256::new();
    let mut buf = vec![0u8; 8 * 1024 * 1024];
    let mut done: u64 = 0;
    let mut last = std::time::Instant::now();
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(BrainFetchError::Cancelled);
        }
        let n = file
            .read(&mut buf)
            .map_err(|e| BrainFetchError::Failed(format!("read {}: {e}", path.display())))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        done += n as u64;
        if last.elapsed().as_millis() > 200 {
            on_progress(done, total);
            last = std::time::Instant::now();
        }
    }
    on_progress(done, total);
    Ok(hasher
        .finalize()
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}

fn do_download(
    app: &DownloadEvents,
    url: &str,
    component: &str,
    filename: &str,
    tier: &str,
    cancel: &AtomicBool,
    label: &str,
) -> Result<(), String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {e}"))?
        .join("models")
        .join(component);
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create dir: {e}"))?;

    // The brain no longer comes this way (`fetch_brain` owns it, per tier);
    // this is the plain one-file path for any other component.
    let path = dir.join(filename);
    curl_download(app, url, &path, cancel, label)?;

    // Write the tier marker file
    let tier_path = dir.join("tier");
    std::fs::write(&tier_path, tier).map_err(|e| format!("Failed to write tier: {e}"))?;

    // Final progress event
    let _ = app.emit(
        "model-download-progress",
        DownloadProgress::transfer(label.to_string(), 0, 0, 1.0, true),
    );

    Ok(())
}

// `piper_install_complete` used to live here as a hard-coded list of
// required files (`piper` binary + three dylibs). That schema went
// stale when upstream Piper changed its macOS tarball layout
// (the dylibs are now either statically linked or shipped as helper
// binaries), permanently false-flagging working installs as
// "engine missing — required dylibs missing". The completeness check
// is now `crate::tts::piper_smoke_test`, which probes the engine by
// actually running `piper --help` and looking for dyld errors in
// stderr. Forward-compatible with any future tarball reorg as long
// as the binary still exists and runs.

/// Re-download (or repair) a single voice. Drives the Piper engine
/// install first if it's missing / partial — the engine and the voice
/// files share a directory so a corrupted Piper extraction is what
/// usually masquerades as "voice broken" from the user's POV.
/// Then downloads the voice's `.onnx` + `.onnx.json` sidecar,
/// overwriting any partial/corrupted file already on disk.
///
/// Emits the same `model-download-progress` / `model-download-complete`
/// events as the full `start_download` so the existing UI works
/// unchanged. The complete event omits `tier` so the frontend's
/// "tier completed" branch doesn't false-fire — a repair leaves the
/// active brain tier untouched.
pub fn start_voice_repair(app: AppHandle, voice_id: String, control: DownloadControl) {
    let cancel = control.cancel.clone();
    std::thread::spawn(move || {
        let _end = TransferEnd(control.life.clone());
        let app = DownloadEvents { app, generation: control.generation, component: "voice".to_string() };
        if !begin_after_previous(&app, &control) {
            return;
        }
        let models_dir = match app.path().app_data_dir() {
            Ok(d) => d.join("models"),
            Err(e) => {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({ "success": false, "error": format!("{e}") }),
                );
                return;
            }
        };

        // Step 1: Piper engine. The "robotic voice / no audio" bug
        // user reports almost always trace back to a partial tarball
        // extraction, not a missing voice file — so the repair path
        // re-extracts the engine first, then the voice. The wipe-before-
        // extract is what fixed the user's case on 2026-05-18 (orphan
        // `piper` binary on disk, all three dylibs missing).
        let piper_dir = models_dir.join("piper");
        if crate::tts::piper_smoke_test(&piper_dir).is_err() {
            // Same shared installer `start_download` uses. This block
            // used to be a near-verbatim copy that had already drifted
            // (it wiped `piper/` BEFORE downloading, destroying a
            // working install whenever the network was down) — one
            // implementation now covers both entry points and all three
            // OSes.
            if let Err(e) = install_piper_engine(&app, &models_dir, &cancel) {
                if e == "cancelled" {
                    let _ = app.emit(
                        "model-download-complete",
                        serde_json::json!({ "success": false, "cancelled": true }),
                    );
                    return;
                }
                let hint = crate::tts::engine_missing_hint(&models_dir);
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({
                        "success": false,
                        "error": format!("Piper engine: {e}. {hint}"),
                    }),
                );
                return;
            }
        }

        // Step 2: the named voice. Look up its URLs against the
        // catalog; an unknown id is a programmer error from the
        // frontend, surface it as a complete-event with `success:false`
        // rather than silently no-op so the UI banner reads correctly.
        let voice_entry = crate::tts::voice_model_urls()
            .into_iter()
            .find(|(id, _, _)| *id == voice_id);
        let (id_str, onnx_url, json_url) = match voice_entry {
            Some(v) => (v.0.to_string(), v.1.to_string(), v.2.to_string()),
            None => {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({
                        "success": false,
                        "error": format!("Unknown voice id: {voice_id}"),
                    }),
                );
                return;
            }
        };

        let voice_dir = models_dir.join("voice");
        let _ = std::fs::create_dir_all(&voice_dir);
        let onnx_path = voice_dir.join(format!("en_US-{id_str}-medium.onnx"));
        let json_path = voice_dir.join(format!("en_US-{id_str}-medium.onnx.json"));

        // ALWAYS remove any existing file first. The repair path is the
        // user's "this voice is corrupted" escape hatch — silently
        // skipping because a too-small file already exists would defeat
        // the whole point.
        let _ = std::fs::remove_file(&onnx_path);
        let _ = std::fs::remove_file(&json_path);

        let label = format!("Voice: {id_str}");
        let _ = app.emit(
            "model-download-progress",
            DownloadProgress::transfer(label.clone(), 0, 0, 0.0, false),
        );
        if let Err(e) = curl_download(&app, &onnx_url, &onnx_path, &cancel, &label) {
            if e == "cancelled" {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({ "success": false, "cancelled": true }),
                );
                return;
            }
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({ "success": false, "error": format!("Voice {id_str}: {e}") }),
            );
            return;
        }
        // Size-validate the .onnx. Same rationale as the bulk
        // pipeline: catches CDN error pages saved as 200 OK, partial
        // truncations, and proxy-stripped bodies.
        if let Err(e) = verify_voice_onnx(&onnx_path) {
            let _ = std::fs::remove_file(&onnx_path);
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({
                    "success": false,
                    "error": format!("Voice {id_str} appears corrupt: {e}"),
                }),
            );
            return;
        }
        if let Err(e) = curl_download(&app, &json_url, &json_path, &cancel, &label) {
            if e == "cancelled" {
                let _ = app.emit(
                    "model-download-complete",
                    serde_json::json!({ "success": false, "cancelled": true }),
                );
                return;
            }
            // Sidecar failure is unusual — the file is ~5 KB — but
            // surface it as an error rather than partial success so the
            // UI can prompt a retry. Also wipe the orphaned .onnx so a
            // subsequent run doesn't see a half-installed voice.
            let _ = std::fs::remove_file(&onnx_path);
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({ "success": false, "error": format!("Voice {id_str} sidecar: {e}") }),
            );
            return;
        }
        if let Err(e) = verify_voice_json(&json_path) {
            let _ = std::fs::remove_file(&onnx_path);
            let _ = std::fs::remove_file(&json_path);
            let _ = app.emit(
                "model-download-complete",
                serde_json::json!({
                    "success": false,
                    "error": format!("Voice {id_str} sidecar appears corrupt: {e}"),
                }),
            );
            return;
        }

        // Done. Omit `tier` so the JS layer's "tier completed" branch
        // doesn't fire and clobber the active brain selection.
        let _ = app.emit(
            "model-download-complete",
            serde_json::json!({ "success": true }),
        );
    });
}

/// True when both files of a Piper voice pair (`.onnx` model + JSON
/// sidecar) exist on disk AND are big enough to be the real assets.
/// Matches the same thresholds the runtime diagnostics path uses, so
/// the installer and `tts::list_voices` agree on what "voice present"
/// means.
///
/// Falls back to "not valid" on any metadata error so callers can
/// trigger a clean redownload — the safer side to err on when the
/// alternative is letting a 1 KB error page masquerade as a 60 MB
/// neural voice model.
fn voice_already_valid(onnx: &std::path::Path, json: &std::path::Path) -> bool {
    let onnx_ok = std::fs::metadata(onnx)
        .map(|m| m.len() >= crate::tts::MIN_ONNX_BYTES)
        .unwrap_or(false);
    let json_ok = std::fs::metadata(json)
        .map(|m| m.len() >= crate::tts::MIN_ONNX_JSON_BYTES)
        .unwrap_or(false);
    onnx_ok && json_ok
}

/// Validate a freshly-downloaded Piper voice `.onnx` file. Real Piper
/// medium models weigh ~60 MB on disk; we floor at `MIN_ONNX_BYTES`
/// (30 MB) so the check is tolerant to future minor size shifts but
/// still catches the common failure modes:
///
///   * Server returned 200 + an HTML error / captive portal page
///     (typically a few KB)
///   * Connection dropped midway through and curl saved the partial
///   * A corporate proxy stripped the body entirely
///
/// Returns Ok if the file looks big enough to be the real model;
/// otherwise an error string suitable for the user-facing banner.
fn verify_voice_onnx(path: &std::path::Path) -> Result<(), String> {
    let bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    if bytes < crate::tts::MIN_ONNX_BYTES {
        Err(format!(
            "downloaded .onnx is only {bytes} bytes (expected at least {} MB)",
            crate::tts::MIN_ONNX_BYTES / (1024 * 1024),
        ))
    } else {
        Ok(())
    }
}

/// Validate a freshly-downloaded Piper voice `.onnx.json` sidecar.
/// Real sidecars are ~5 KB of JSON; the 1 KB floor (`MIN_ONNX_JSON_BYTES`)
/// catches truncated or empty-body failures without false-flagging
/// legitimate future config slimming.
fn verify_voice_json(path: &std::path::Path) -> Result<(), String> {
    let bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    if bytes < crate::tts::MIN_ONNX_JSON_BYTES {
        Err(format!(
            "downloaded sidecar is only {bytes} bytes (expected at least {})",
            crate::tts::MIN_ONNX_JSON_BYTES,
        ))
    } else {
        Ok(())
    }
}

/// Minimum size the Piper release archive should have on disk before we
/// hand it to an extractor. HuggingFace / GitHub (or a corporate proxy
/// with TLS interception) can serve a redirect page or maintenance HTML
/// in place of the real asset — those are KB, not MB.
///
/// Real 2023.11.14-2 asset sizes: macOS ~19.1 MB, Windows zip ~22.5 MB,
/// Linux ~25.4–26.5 MB. A 15 MB floor clears every platform with room
/// for future minor release-size shifts while still catching the
/// "served a wrong/truncated payload" mode.
///
/// The number itself lives in `floors`, the single table for every
/// downloaded asset's size floor.
const MIN_PIPER_ARCHIVE_BYTES: u64 = floors::PIPER_ARCHIVE;

/// Extract the Piper release archive into `dest`.
///
/// macOS and Linux ship `.tar.gz`, which `tar xzf` handles everywhere.
/// Windows ships a `.zip`, which GNU tar refuses ("This does not look
/// like a tar archive") — and `tar` on a Windows box with Git for
/// Windows installed frequently resolves to GNU tar, not the bsdtar in
/// System32. So the zip path calls `%SystemRoot%\System32\tar.exe` by
/// ABSOLUTE path (bsdtar/libarchive, present since Windows 10 1803, and
/// verified to read this exact archive), and falls back to PowerShell's
/// `Expand-Archive` if that binary is absent. Two independent extractors
/// beats one new crate dependency for a path that only runs once per
/// install.
fn extract_piper_archive(
    archive: &std::path::Path,
    format: crate::tts::ArchiveFormat,
    dest: &std::path::Path,
) -> Result<(), String> {
    use crate::tts::ArchiveFormat;
    match format {
        ArchiveFormat::TarGz => {
            let out = std::process::Command::new("tar")
                .arg("xzf")
                .arg(archive)
                .arg("-C")
                .arg(dest)
                .output()
                .map_err(|e| format!("failed to run tar: {e}"))?;
            if !out.status.success() {
                return Err(format!(
                    "tar failed extracting Piper: {}",
                    String::from_utf8_lossy(&out.stderr).trim(),
                ));
            }
            Ok(())
        }
        ArchiveFormat::Zip => {
            let system_root = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
            let bsdtar = std::path::Path::new(&system_root)
                .join("System32")
                .join("tar.exe");
            if bsdtar.exists() {
                let out = std::process::Command::new(&bsdtar)
                    // `-xf` (not `xzf`): libarchive sniffs the format,
                    // and forcing gzip would reject the zip.
                    .arg("-xf")
                    .arg(archive)
                    .arg("-C")
                    .arg(dest)
                    .output()
                    .map_err(|e| format!("failed to run {}: {e}", bsdtar.display()))?;
                if out.status.success() {
                    return Ok(());
                }
                eprintln!(
                    "[yames] {} failed extracting Piper zip: {} \u{2014} trying Expand-Archive",
                    bsdtar.display(),
                    String::from_utf8_lossy(&out.stderr).trim(),
                );
            }
            let out = std::process::Command::new("powershell")
                .arg("-NoProfile")
                .arg("-NonInteractive")
                .arg("-Command")
                .arg(format!(
                    "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
                    archive.display(),
                    dest.display(),
                ))
                .output()
                .map_err(|e| format!("failed to run PowerShell Expand-Archive: {e}"))?;
            if !out.status.success() {
                return Err(format!(
                    "could not extract the Piper zip: {}",
                    String::from_utf8_lossy(&out.stderr).trim(),
                ));
            }
            Ok(())
        }
    }
}

/// Per-OS repair of the freshly unpacked Piper tree, run between
/// extraction and the smoke test.
///
/// The macOS half was previously duplicated inline in `start_download`
/// and `start_voice_repair` and ran unconditionally — spawning `xattr`
/// and `install_name_tool` on Windows and Linux, where neither command
/// exists, on every install. It is now `cfg`-gated:
///
///   * macOS — `xattr -dr com.apple.quarantine` (curl-downloaded files
///     carry the quarantine xattr; after a security update macOS can
///     refuse to load unsigned dylibs that have it, producing "Library
///     not loaded: @rpath/…" with every file visibly present,
///     2026-05-18) plus `install_name_tool -add_rpath` (the shipped
///     binaries reference `@rpath/lib*.dylib` but carry no LC_RPATH
///     entry, so dyld can never find the bundled libraries otherwise).
///   * Linux — restore the executable bit and warn on a missing
///     `espeak-ng-data`.
///   * Windows — nothing to repair (the DLLs sit beside `piper.exe` and
///     the loader finds them there); warn on a missing `espeak-ng-data`.
///
/// Errors are swallowed: `xattr` exits non-zero when the attribute
/// isn't set, which is the success case for us, and the `piper_smoke_test`
/// that follows is the real verdict either way.
fn post_extract_fixups(piper_dir: &std::path::Path) {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("xattr")
            .arg("-dr")
            .arg("com.apple.quarantine")
            .arg(piper_dir)
            .output();
        for bin in ["piper", "piper_phonemize"] {
            let bin_path = piper_dir.join(bin);
            if bin_path.exists() {
                let _ = std::process::Command::new("install_name_tool")
                    .arg("-add_rpath")
                    .arg(piper_dir)
                    .arg(&bin_path)
                    .output();
            }
        }
        // Log any still-missing dylibs after extraction for future debugging.
        for dylib in [
            "libespeak-ng.1.dylib",
            "libpiper_phonemize.1.dylib",
            "libonnxruntime.1.14.1.dylib",
        ] {
            if !piper_dir.join(dylib).exists() {
                eprintln!("[yames] WARNING: piper dylib missing after extract: {dylib}");
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        // Piper's Linux tarball carries the executable bit, but a few
        // extraction paths (and some filesystems) drop it. Restore it
        // rather than failing the smoke test with "Permission denied".
        use std::os::unix::fs::PermissionsExt;
        for bin in ["piper", "piper_phonemize"] {
            let p = piper_dir.join(bin);
            if let Ok(meta) = std::fs::metadata(&p) {
                let mut perms = meta.permissions();
                perms.set_mode(perms.mode() | 0o111);
                let _ = std::fs::set_permissions(&p, perms);
            }
        }
        // espeak-ng-data ships inside the archive; without it Piper
        // cannot phonemise and every synthesis fails.
        if !piper_dir.join("espeak-ng-data").exists() {
            eprintln!(
                "[yames] WARNING: espeak-ng-data missing after extract \u{2014} speech will fail"
            );
        }
    }
    #[cfg(target_os = "windows")]
    {
        // The DLLs sit beside piper.exe and the loader finds them
        // there; nothing to repair. Warn on a layout surprise so a
        // future upstream reorg shows up in the logs rather than as a
        // silent smoke-test failure.
        if !piper_dir.join("espeak-ng-data").exists() {
            eprintln!(
                "[yames] WARNING: espeak-ng-data missing after extract \u{2014} speech will fail"
            );
        }
    }
    // Every branch above is cfg-gated; on an OS we don't special-case
    // the parameter would otherwise read as unused.
    let _ = piper_dir;
}

/// Download + extract + verify the Piper engine into `models_dir/piper`.
/// Shared by `start_download` and `start_voice_repair`, which previously
/// carried two near-identical ~60-line copies of this logic that had
/// already drifted apart (only one of them wiped a stale `piper/` before
/// extracting).
///
/// Returns `Err("cancelled")` verbatim when the user aborted, so callers
/// can emit the cancelled event rather than an error banner.
fn install_piper_engine(
    app: &DownloadEvents,
    models_dir: &std::path::Path,
    cancel: &DownloadCancelFlag,
) -> Result<(), String> {
    let piper_dir = models_dir.join("piper");
    let _ = app.emit(
        "model-download-progress",
        DownloadProgress::transfer("Piper TTS engine".to_string(), 0, 0, 0.0, false),
    );

    let archive = crate::tts::piper_archive()?;
    let archive_path = models_dir.join(archive.file_name);
    curl_download(app, archive.url, &archive_path, cancel, "Piper TTS engine")?;

    let size = std::fs::metadata(&archive_path)
        .map(|m| m.len())
        .unwrap_or(0);
    if size < MIN_PIPER_ARCHIVE_BYTES {
        let _ = std::fs::remove_file(&archive_path);
        return Err(format!(
            "downloaded archive is only {size} bytes (expected at least {} MB) \u{2014} the file may be corrupted or intercepted by a proxy",
            MIN_PIPER_ARCHIVE_BYTES / (1024 * 1024),
        ));
    }

    // Wipe a stale piper/ only after the download succeeded and its size
    // is verified — so a failed download never destroys a working
    // install. Extractors unpack side-by-side and won't remove orphan
    // files, so clearing first is still required.
    if piper_dir.exists() {
        if let Err(e) = std::fs::remove_dir_all(&piper_dir) {
            eprintln!("[yames] Failed to remove stale piper/: {e}");
        }
    }
    let _ = std::fs::create_dir_all(models_dir);
    let extract_result = extract_piper_archive(&archive_path, archive.format, models_dir);
    let _ = std::fs::remove_file(&archive_path);
    extract_result?;

    post_extract_fixups(&piper_dir);
    crate::tts::piper_smoke_test(&piper_dir)?;

    // Smoke test passed — write the verified marker so hot-path callers
    // (`tts::piper_runnable`, used on every Settings render and every
    // voice-preview click) can trust the install without paying a
    // subprocess on each check.
    let marker = piper_dir.join(crate::tts::PIPER_VERIFIED_MARKER);
    if let Err(e) = std::fs::write(&marker, b"") {
        eprintln!(
            "[yames] Failed to write piper verified marker at {}: {e}",
            marker.display(),
        );
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Brain family / marker tests (T04)
// ---------------------------------------------------------------------------

#[cfg(test)]
mod router_tests {
    use super::*;

    #[test]
    fn the_router_is_offered_only_with_a_complete_pin() {
        let a = &ROUTER_ARTIFACT;
        if ROUTER_OFFERED {
            assert!(a.artifact.bytes > 0, "an offered router needs its size");
            assert!(
                a.artifact.sha256.is_some_and(|h| h.len() == 64),
                "an offered router needs its SHA-256"
            );
            assert!(!a.catalogue_version.is_empty(), "an offered router needs the version it learnt");
            assert!(
                ROUTER_SHA256_CHECKED_BEFORE_LOAD,
                "an offered router needs its SHA-256 checked before any load (review L2)"
            );
        }
        // The placeholder pin can never be offered.
        let placeholder = a.artifact.bytes == 0 || a.artifact.sha256.is_none() || a.catalogue_version.is_empty();
        assert!(!(ROUTER_OFFERED && placeholder));
        assert!(!ROUTER_OFFERED || ROUTER_SHA256_CHECKED_BEFORE_LOAD);
        assert_eq!(a.artifact.tier, ROUTER_TIER);
        // The URL is the placeholder until the owner's word, and the router
        // cannot be offered while it is.
        assert!(!(ROUTER_OFFERED && a.artifact.url == ROUTER_URL_PLACEHOLDER));
        assert!(a.artifact.url.starts_with("https://"));
        assert!(a.artifact.url.ends_with(ROUTER_FILE_NAME));
        // What the build says is what the switch and the pin say.
        assert_eq!(router_offered(), router_offered_with(ROUTER_OFFERED, a));
    }

    /// The placeholder is unusable: a host no resolver answers, and no switch
    /// offers a pin that carries it.
    #[test]
    fn the_placeholder_url_is_unusable_and_never_offered() {
        let host = ROUTER_URL_PLACEHOLDER.trim_start_matches("https://").split('/').next().unwrap();
        assert!(host.ends_with(".invalid"), "{host}");
        let placeholder = RouterArtifact {
            artifact: BrainArtifact { url: ROUTER_URL_PLACEHOLDER, ..ROUTER_ARTIFACT.artifact },
            ..ROUTER_ARTIFACT
        };
        assert!(!router_offered_with(true, &placeholder));
        assert!(!router_offered_with(false, &placeholder));
        // The pin's switch off is the dark build again: not offered.
        assert!(!router_offered_with(false, &ROUTER_ARTIFACT));
        // A real URL with the switch on is offered; off is not.
        let real = RouterArtifact {
            artifact: BrainArtifact { url: "https://example.org/yames-router-1.7b-q8_0.gguf", ..ROUTER_ARTIFACT.artifact },
            catalogue_version: "cv1-0123456789abcdef",
        };
        assert!(router_offered_with(true, &real));
        assert!(!router_offered_with(false, &real));
        // An incomplete pin is never offered.
        let no_version = RouterArtifact { catalogue_version: "", ..real };
        assert!(!router_offered_with(true, &no_version));
        let no_hash = RouterArtifact { artifact: BrainArtifact { sha256: None, ..real.artifact }, ..real };
        assert!(!router_offered_with(true, &no_hash));
    }

    /// The pin as the brief gives it: the file's own size and SHA-256.
    #[test]
    fn the_router_pin_is_the_trained_file() {
        assert_eq!(ROUTER_ARTIFACT.artifact.bytes, 1_834_426_208);
        assert_eq!(
            ROUTER_ARTIFACT.artifact.sha256,
            Some("ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d")
        );
        assert_eq!(ROUTER_FILE_NAME, "yames-router-1.7b-q8_0.gguf");
        // Where the owner published it (2026-11-22 23:45); whether the pin
        // carries it is the switch's own test (`the_switch_offers_the_published_file`).
        assert_eq!(
            ROUTER_URL,
            "https://github.com/turutupa/yames/releases/download/router-1.7b-cv1/yames-router-1.7b-q8_0.gguf"
        );
        assert!(ROUTER_URL.ends_with(ROUTER_FILE_NAME));
        // `routerCatalogueVersion()` of the snapshot d01b3b8c and of this
        // branch, equal; `src/coach/ask/routerPin.test.ts` pins the same.
        assert_eq!(ROUTER_ARTIFACT.catalogue_version, "cv1-f62e7d931c557043");
        assert!(ROUTER_SHA256_CHECKED_BEFORE_LOAD);
    }

    /// The switch (the owner's word of 2026-11-22 23:45): offered, with the
    /// published URL. `git revert` of the switch commit takes this test out
    /// with the values it pins.
    #[test]
    fn the_switch_offers_the_published_file() {
        assert!(ROUTER_OFFERED);
        assert_eq!(ROUTER_ARTIFACT.artifact.url, ROUTER_URL);
        assert!(router_offered());
        assert_eq!(
            pinned_download("router", ROUTER_TIER, ROUTER_URL).unwrap().sha256,
            Some("ae6c7980b0e6ccad083e60e92723a5dab8c87c2717c5f325efa7e131972b703d")
        );
    }

    #[test]
    fn the_router_s_download_answers_only_when_offered() {
        let url = ROUTER_ARTIFACT.artifact.url;
        // Not offered: refused, whatever is asked.
        assert!(pinned_download_when(false, "router", ROUTER_TIER, url).is_err());
        // Offered: its pin, for exactly its component, tier and URL.
        let pin = pinned_download_when(true, "router", ROUTER_TIER, url).unwrap();
        assert_eq!(pin.bytes, ROUTER_ARTIFACT.artifact.bytes);
        assert_eq!(pin.sha256, ROUTER_ARTIFACT.artifact.sha256);
        assert!(pinned_download_when(true, "router", ROUTER_TIER, "https://example.org/other.gguf").is_err());
        assert!(pinned_download_when(true, "router", "standard", url).is_err());
        assert!(pinned_download_when(true, "brain", ROUTER_TIER, url).is_err());
        assert!(pinned_download_when(true, "voice", ROUTER_TIER, url).is_err());
        // The stock tiers answer the same either way.
        for a in BRAIN_ARTIFACTS.iter() {
            for offered in [false, true] {
                assert_eq!(pinned_download_when(offered, "brain", a.tier, a.url).unwrap().url, a.url);
                assert!(pinned_download_when(offered, "router", a.tier, a.url).is_err());
            }
        }
        // And the command's own answer is the build's switch.
        assert_eq!(pinned_download("router", ROUTER_TIER, url).is_ok(), router_offered());
        if router_offered() {
            assert_eq!(pinned_download("router", ROUTER_TIER, url).unwrap().sha256, ROUTER_ARTIFACT.artifact.sha256);
        }
        assert!(pinned_download("router", ROUTER_TIER, "https://router-url-not-set.invalid/other.gguf").is_err());
    }

    /// A folder of the test's own under the temp dir (never a fixed path),
    /// removed when the test ends.
    struct TestDir(PathBuf);

    impl TestDir {
        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TestDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn test_dir(tag: &str) -> TestDir {
        static N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        let n = N.fetch_add(1, Ordering::Relaxed);
        let top = std::env::temp_dir().join(format!("yames-c3d3b-{tag}-{}-{n}", std::process::id()));
        let _ = std::fs::remove_dir_all(&top);
        std::fs::create_dir_all(&top).unwrap();
        TestDir(top)
    }

    fn leak(s: String) -> &'static str {
        Box::leak(s.into_boxed_str())
    }

    fn sha_hex(bytes: &[u8]) -> String {
        use sha2::{Digest, Sha256};
        Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
    }

    /// A pin for a small local file: what the router's pin would be for it.
    fn local_pin(url: &'static str, content: &[u8]) -> RouterArtifact {
        RouterArtifact {
            artifact: BrainArtifact {
                tier: ROUTER_TIER,
                url,
                bytes: content.len() as u64,
                sha256: Some(leak(sha_hex(content))),
            },
            catalogue_version: "cv1-0123456789abcdef",
        }
    }

    const BODY: &[u8] = b"GGUF a small stand-in for the router's weights, checked like them";

    /// The app's own downloader against the published file: the URL through
    /// GitHub's redirect, the size and SHA-256 check, the marker, and the
    /// status the selector reads. Skipped unless `YAMES_TEST_ROUTER_DOWNLOAD`
    /// is set (1.8 GB over the network); writes only into a folder of its own
    /// under the temp dir, removed when it ends.
    #[test]
    fn the_published_router_downloads_and_checks_with_the_app_s_own_downloader() {
        if std::env::var_os("YAMES_TEST_ROUTER_DOWNLOAD").is_none() {
            eprintln!("skipped: YAMES_TEST_ROUTER_DOWNLOAD is not set");
            return;
        }
        let tmp = test_dir("real-download");
        let dir = tmp.path().join(ROUTER_TIER);
        // The published file under the pinned size and hash, whatever the switch says.
        let router = RouterArtifact { artifact: BrainArtifact { url: ROUTER_URL, ..ROUTER_ARTIFACT.artifact }, ..ROUTER_ARTIFACT };
        let pin = &router.artifact;
        let mut stages: Vec<&'static str> = Vec::new();
        fetch_router_in(&dir, pin.url, pin, &AtomicBool::new(false), &mut |_, _, _, stage| {
            if stages.last() != Some(&stage) {
                stages.push(stage);
            }
        })
        .unwrap_or_else(|e| panic!("the download failed: {e:?}"));
        assert_eq!(file_len(&dir.join("model.bin")), pin.bytes);
        assert!(router_whole_in(&dir, pin), "the marker records the pinned hash");
        let s = router_status_in(&dir, true, &router).unwrap();
        assert!(s.on_disk);
        assert_eq!(s.partial_bytes, 0);
        let r = router_on_disk_in(&dir, true, &router).unwrap();
        assert_eq!(r.model, dir.join("model.bin"));
        eprintln!("REAL-ROUTER-DOWNLOAD PASS: {} bytes, stages {stages:?}", pin.bytes);
    }

    #[test]
    fn with_the_router_not_offered_nothing_is_listed_or_loaded() {
        let tmp = test_dir("list");
        let dir = tmp.path().join(ROUTER_TIER);
        let pin = local_pin("https://example.org/r.gguf", BODY);
        // A whole, checked file on disk...
        std::fs::create_dir_all(&dir).unwrap();
        let part = part_path_for(&dir.join("model.bin"), pin.artifact.url);
        std::fs::write(&part, BODY).unwrap();
        finish_brain_part(&dir, &part, pin.artifact.url, ROUTER_TIER, Some(&pin.artifact), pin.artifact.bytes, &AtomicBool::new(false), &mut |_, _| {})
            .unwrap();
        assert!(router_whole_in(&dir, &pin.artifact));
        // ...is neither listed nor loaded while the router is not offered.
        assert!(router_status_in(&dir, false, &pin).is_none());
        assert!(router_on_disk_in(&dir, false, &pin).is_none());
        // Offered, it is both.
        let s = router_status_in(&dir, true, &pin).unwrap();
        assert!(s.on_disk);
        assert_eq!(s.partial_bytes, 0);
        assert_eq!(s.download_bytes, BODY.len() as u64);
        assert!(s.size_bytes >= BODY.len() as u64);
        assert!(s.checksum_pinned);
        assert_eq!(s.url, pin.artifact.url);
        let r = router_on_disk_in(&dir, true, &pin).unwrap();
        assert_eq!(r.model, dir.join("model.bin"));
        assert_eq!(r.catalogue, pin.catalogue_version);
        // The JSON the selector reads.
        let json = serde_json::to_value(&s).unwrap();
        for key in ["onDisk", "sizeBytes", "partialBytes", "downloadBytes", "checksumPinned", "url", "catalogueVersion"] {
            assert!(json.get(key).is_some(), "{key}");
        }
        // Remove takes the folder.
        delete_router_in(&dir).unwrap();
        assert!(!dir.exists());
        assert!(!router_status_in(&dir, true, &pin).unwrap().on_disk);
    }

    #[test]
    fn a_part_a_wrong_size_a_wrong_hash_or_a_hand_placed_file_never_loads() {
        let tmp = test_dir("never");
        let dir = tmp.path().join(ROUTER_TIER);
        std::fs::create_dir_all(&dir).unwrap();
        let pin = local_pin("https://example.org/r.gguf", BODY);
        let part = part_path_for(&dir.join("model.bin"), pin.artifact.url);
        let no_stop = AtomicBool::new(false);
        let finish = |bytes_pin: &BrainArtifact| {
            finish_brain_part(&dir, &part, bytes_pin.url, ROUTER_TIER, Some(bytes_pin), bytes_pin.bytes, &no_stop, &mut |_, _| {})
        };

        // A part file alone: listed as paused, never loaded.
        std::fs::write(&part, &BODY[..10]).unwrap();
        let s = router_status_in(&dir, true, &pin).unwrap();
        assert!(!s.on_disk);
        assert_eq!(s.partial_bytes, 10);
        assert!(router_on_disk_in(&dir, true, &pin).is_none());
        // Finishing a short part keeps it (to resume) and adopts nothing.
        assert!(matches!(finish(&pin.artifact), Err(BrainFetchError::Failed(_))));
        assert!(part.exists());
        assert!(!dir.join("model.bin").exists());

        // A part longer than the pin: removed, nothing adopted.
        let mut long = BODY.to_vec();
        long.extend_from_slice(b"extra");
        std::fs::write(&part, &long).unwrap();
        assert!(matches!(finish(&pin.artifact), Err(BrainFetchError::Failed(_))));
        assert!(!part.exists());
        assert!(!dir.join("model.bin").exists());

        // The right size and the wrong content: the checksum fails, the part
        // goes, nothing is adopted.
        let mut wrong = BODY.to_vec();
        wrong[0] ^= 0xff;
        std::fs::write(&part, &wrong).unwrap();
        assert_eq!(finish(&pin.artifact), Err(BrainFetchError::Checksum));
        assert!(!part.exists());
        assert!(!dir.join("model.bin").exists());
        assert!(router_on_disk_in(&dir, true, &pin).is_none());

        // The pinned file put there by hand (no marker): not loaded.
        std::fs::write(dir.join("model.bin"), BODY).unwrap();
        assert!(!router_whole_in(&dir, &pin.artifact));
        assert!(router_on_disk_in(&dir, true, &pin).is_none());

        // A file checked against another hash (another pin of the same size):
        // its marker records that hash, and this pin does not load it.
        let other = local_pin("https://example.org/r.gguf", &wrong);
        std::fs::write(&part, &wrong).unwrap();
        finish(&other.artifact).unwrap();
        assert!(router_whole_in(&dir, &other.artifact));
        assert!(!router_whole_in(&dir, &pin.artifact));
        assert!(router_on_disk_in(&dir, true, &pin).is_none());

        // A whole file of the wrong size under a marker that claims the pin.
        std::fs::write(dir.join("model.bin"), &BODY[..20]).unwrap();
        assert!(!router_whole_in(&dir, &pin.artifact));
        assert!(!router_whole_in(&dir, &other.artifact));
    }

    /// The whole download path with no network: curl reads a local file
    /// (`file://`) into the part, the check runs, the file is adopted.
    #[cfg(unix)]
    #[test]
    fn the_router_downloads_through_the_check_from_a_local_file() {
        let tmp = test_dir("fetch");
        let source = tmp.path().join("source.gguf");
        std::fs::write(&source, BODY).unwrap();
        let url = leak(format!("file://{}", source.display()));
        let dir = tmp.path().join("models").join(ROUTER_TIER);
        let pin = local_pin(url, BODY);
        let no_stop = AtomicBool::new(false);
        let mut stages: Vec<&'static str> = Vec::new();
        fetch_router_in(&dir, url, &pin.artifact, &no_stop, &mut |_, _, _, stage| stages.push(stage)).unwrap();
        assert_eq!(std::fs::read(dir.join("model.bin")).unwrap(), BODY);
        assert!(!part_path_for(&dir.join("model.bin"), url).exists());
        assert!(router_whole_in(&dir, &pin.artifact));
        assert!(stages.contains(&"checking"));
        assert_eq!(router_on_disk_in(&dir, true, &pin).unwrap().model, dir.join("model.bin"));
        // Asked again: already there, nothing fetched.
        fetch_router_in(&dir, url, &pin.artifact, &no_stop, &mut |_, _, _, _| panic!("fetched again")).unwrap();

        // The same source against a pin with another hash: the checksum
        // fails and nothing is adopted.
        let dir2 = tmp.path().join("models2").join(ROUTER_TIER);
        let mut other = BODY.to_vec();
        other[1] ^= 0x55;
        let bad = local_pin(url, &other);
        assert_eq!(
            fetch_router_in(&dir2, url, &bad.artifact, &no_stop, &mut |_, _, _, _| {}),
            Err(BrainFetchError::Checksum)
        );
        assert!(!dir2.join("model.bin").exists());
        assert!(!part_path_for(&dir2.join("model.bin"), url).exists());

        // Against a pin of another size: nothing is adopted.
        let dir3 = tmp.path().join("models3").join(ROUTER_TIER);
        let short = local_pin(url, &BODY[..BODY.len() - 1]);
        assert!(matches!(
            fetch_router_in(&dir3, url, &short.artifact, &no_stop, &mut |_, _, _, _| {}),
            Err(BrainFetchError::Failed(_))
        ));
        assert!(!dir3.join("model.bin").exists());
        assert!(router_on_disk_in(&dir3, true, &short).is_none());

        // A stop before it starts touches nothing.
        let dir4 = tmp.path().join("models4").join(ROUTER_TIER);
        let stop = AtomicBool::new(true);
        assert_eq!(
            fetch_router_in(&dir4, url, &pin.artifact, &stop, &mut |_, _, _, _| {}),
            Err(BrainFetchError::Cancelled)
        );
        assert!(!dir4.exists());
    }

    #[test]
    fn a_discard_removes_the_router_s_part_from_its_folder() {
        let tmp = test_dir("discard");
        let models = tmp.path();
        let dir = models.join(ROUTER_TIER);
        std::fs::create_dir_all(&dir).unwrap();
        let url = "https://example.org/r.gguf";
        let part = part_path_for(&dir.join("model.bin"), url);
        std::fs::write(&part, b"partial").unwrap();
        std::fs::write(dir.join("model.bin"), BODY).unwrap();
        discard_partial_in(models, ROUTER_TIER, url).unwrap();
        assert!(!part.exists());
        // The file itself is never a discard's.
        assert!(dir.join("model.bin").exists());
    }

    /// c3d3g-rs, review finding 6: a folder (or a link) at `model.bin` is
    /// removed before the rename, so the download finishes; a link's target
    /// is never touched.
    #[test]
    fn a_folder_at_model_bin_is_cleared_and_the_download_finishes() {
        let tmp = test_dir("nonfile");
        let pin = local_pin("https://example.org/nonfile.gguf", BODY);
        let no_stop = AtomicBool::new(false);
        let dir = tmp.path().join(ROUTER_TIER);
        std::fs::create_dir_all(dir.join("model.bin").join("inner")).unwrap();
        std::fs::write(dir.join("model.bin").join("inner").join("x"), b"x").unwrap();
        // The whole part is there already: no transfer, only the check.
        std::fs::write(part_path_for(&dir.join("model.bin"), pin.artifact.url), BODY).unwrap();
        assert_eq!(fetch_router_in(&dir, pin.artifact.url, &pin.artifact, &no_stop, &mut |_, _, _, _| {}), Ok(()));
        assert!(dir.join("model.bin").is_file());
        assert!(router_whole_in(&dir, &pin.artifact));

        // A regular file and nothing at all are left alone.
        assert_eq!(clear_non_file(&dir.join("model.bin")), Ok(()));
        assert!(dir.join("model.bin").is_file());
        assert_eq!(clear_non_file(&dir.join("absent")), Ok(()));

        #[cfg(unix)]
        {
            let outside = tmp.path().join("outside");
            std::fs::create_dir_all(&outside).unwrap();
            std::fs::write(outside.join("keep"), b"keep").unwrap();
            let link = tmp.path().join("linkdir").join("model.bin");
            std::fs::create_dir_all(link.parent().unwrap()).unwrap();
            std::os::unix::fs::symlink(&outside, &link).unwrap();
            assert_eq!(clear_non_file(&link), Ok(()));
            assert!(std::fs::symlink_metadata(&link).is_err(), "the link is gone");
            assert!(outside.join("keep").is_file(), "what it pointed at is not");
        }
    }

    /// c3d3g-rs, review finding 4: a stop between the part's rename and the
    /// marker's is finished at the next status read or download start, never
    /// by downloading again; a record that does not describe the file is
    /// dropped and the file does not load.
    #[test]
    fn a_stop_between_the_two_renames_is_settled_not_fetched_again() {
        let tmp = test_dir("settle");
        let pin = local_pin("https://example.org/settle.gguf", BODY);
        let no_stop = AtomicBool::new(false);
        // The state a crash leaves: model.bin renamed, its record still
        // beside where the part was, no model.json.
        let crashed = |dir: &Path| {
            std::fs::create_dir_all(dir).unwrap();
            let part = part_path_for(&dir.join("model.bin"), pin.artifact.url);
            std::fs::write(&part, BODY).unwrap();
            finish_brain_part(dir, &part, pin.artifact.url, ROUTER_TIER, Some(&pin.artifact), pin.artifact.bytes, &no_stop, &mut |_, _| {})
                .unwrap();
            std::fs::rename(dir.join(BRAIN_MARKER), verified_marker_path(&part)).unwrap();
            assert!(!router_whole_in(dir, &pin.artifact), "no marker: not loadable");
            verified_marker_path(&part)
        };

        // The status read settles it (offered only).
        let dir = tmp.path().join("a").join(ROUTER_TIER);
        let sidecar = crashed(&dir);
        assert!(router_status_in(&dir, false, &pin).is_none());
        assert!(sidecar.exists(), "not offered: nothing is read or written");
        assert!(router_status_in(&dir, true, &pin).unwrap().on_disk);
        assert!(!sidecar.exists());
        assert!(router_whole_in(&dir, &pin.artifact));

        // The download start settles it, and fetches nothing (the URL would
        // fail: example.org is never asked, the file is already whole).
        let dir = tmp.path().join("b").join(ROUTER_TIER);
        crashed(&dir);
        let mut asked = 0;
        assert_eq!(fetch_router_in(&dir, pin.artifact.url, &pin.artifact, &no_stop, &mut |_, _, _, _| asked += 1), Ok(()));
        assert_eq!(asked, 0);
        assert!(router_whole_in(&dir, &pin.artifact));

        // A record for other weights (another size) is removed; the file
        // still does not load.
        let dir = tmp.path().join("c").join(ROUTER_TIER);
        let sidecar = crashed(&dir);
        std::fs::write(dir.join("model.bin"), b"short").unwrap();
        assert!(!router_status_in(&dir, true, &pin).unwrap().on_disk);
        assert!(!sidecar.exists());
        assert!(!dir.join(BRAIN_MARKER).exists());
    }

    /// c3d3g review, L2: the record is tied to `model.bin` by its size AND
    /// the part's modification time it recorded (a rename keeps it), not by
    /// the size alone. Weights of the very same size that are not the renamed
    /// part (an older copy left in place when the part vanished without its
    /// record) do not take the new record as their marker: it is removed and
    /// the file does not load. The renamed part itself still settles. Each
    /// side in its own temp dir; no network.
    #[test]
    fn the_settle_step_wants_the_parts_time_as_well_as_its_size() {
        let tmp = test_dir("settle-stamp");
        let pin = local_pin("https://example.org/settle-stamp.gguf", BODY);
        let no_stop = AtomicBool::new(false);
        let crashed = |dir: &Path| {
            std::fs::create_dir_all(dir).unwrap();
            let part = part_path_for(&dir.join("model.bin"), pin.artifact.url);
            std::fs::write(&part, BODY).unwrap();
            finish_brain_part(dir, &part, pin.artifact.url, ROUTER_TIER, Some(&pin.artifact), pin.artifact.bytes, &no_stop, &mut |_, _| {})
                .unwrap();
            std::fs::rename(dir.join(BRAIN_MARKER), verified_marker_path(&part)).unwrap();
            verified_marker_path(&part)
        };

        // The renamed part, its time untouched: settled.
        let dir = tmp.path().join("same").join(ROUTER_TIER);
        let sidecar = crashed(&dir);
        assert!(router_status_in(&dir, true, &pin).unwrap().on_disk);
        assert!(!sidecar.exists());
        assert!(router_whole_in(&dir, &pin.artifact));

        // Other weights of the same size, written at another time: the record
        // is not theirs. Removed, and the file does not load.
        let dir = tmp.path().join("other").join(ROUTER_TIER);
        let sidecar = crashed(&dir);
        let other: Vec<u8> = BODY.iter().map(|b| b.wrapping_add(1)).collect();
        std::fs::write(dir.join("model.bin"), &other).unwrap();
        std::fs::File::options()
            .write(true)
            .open(dir.join("model.bin"))
            .unwrap()
            .set_modified(std::time::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000))
            .unwrap();
        assert_eq!(std::fs::metadata(dir.join("model.bin")).unwrap().len(), BODY.len() as u64, "the same size");
        assert!(!router_status_in(&dir, true, &pin).unwrap().on_disk);
        assert!(!sidecar.exists(), "a record that is not this file's is removed");
        assert!(!dir.join(BRAIN_MARKER).exists());
        assert!(!router_whole_in(&dir, &pin.artifact));
    }

    #[test]
    fn the_router_is_not_a_brain_tier_and_is_never_downloaded_as_one() {
        assert!(!is_brain_tier(ROUTER_TIER));
        assert!(BRAIN_ARTIFACTS.iter().all(|a| a.tier != ROUTER_TIER && a.url != ROUTER_ARTIFACT.artifact.url));
        assert!(pinned_download("brain", ROUTER_TIER, ROUTER_ARTIFACT.artifact.url).is_err());
        // Offered: the router's own component answers with the router's pin,
        // and only that (never a brain tier's).
        assert_eq!(router_offered(), pinned_download("router", ROUTER_TIER, ROUTER_ARTIFACT.artifact.url).is_ok());
        assert!(pinned_download_when(false, "router", ROUTER_TIER, ROUTER_ARTIFACT.artifact.url).is_err());
    }

    #[test]
    fn the_development_override_is_a_debug_build_s_alone() {
        let some = |s: &str| Some(s.to_string());
        // A release build ignores it, whatever it says.
        assert!(dev_router_from(false, some("/x/r.gguf"), some("cv1-0")).is_none());
        // A debug build with no path, or an empty one, has none.
        assert!(dev_router_from(true, None, some("cv1-0")).is_none());
        assert!(dev_router_from(true, some("  "), None).is_none());
        // A path and a version.
        let r = dev_router_from(true, some(" /x/r.gguf "), some(" cv1-0 ")).unwrap();
        assert_eq!(r.model, PathBuf::from("/x/r.gguf"));
        assert_eq!(r.dir, PathBuf::from("/x"));
        assert_eq!(r.catalogue, "cv1-0");
        // No version stated: one no app request carries.
        let r = dev_router_from(true, some("/x/r.gguf"), Some(String::new())).unwrap();
        assert_eq!(r.catalogue, DEV_ROUTER_UNSTATED);
    }
}

#[cfg(test)]
mod brain_family_tests {
    use super::*;

    #[test]
    fn qwen3_urls_are_the_current_family() {
        assert_eq!(
            family_for_url(
                "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf"
            ),
            CURRENT_BRAIN_FAMILY
        );
        assert_eq!(
            family_for_url(
                "https://huggingface.co/bartowski/Qwen_Qwen3-8B-GGUF/resolve/main/Qwen_Qwen3-8B-Q4_K_M.gguf"
            ),
            CURRENT_BRAIN_FAMILY
        );
    }

    #[test]
    fn the_pre_t04_urls_are_legacy() {
        assert_eq!(
            family_for_url(
                "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf"
            ),
            "legacy"
        );
        assert_eq!(
            family_for_url(
                "https://huggingface.co/bartowski/Phi-3.5-mini-instruct-GGUF/resolve/main/Phi-3.5-mini-instruct-Q4_K_M.gguf"
            ),
            "legacy"
        );
    }

    /// A directory for one test, removed when it ends (passed or failed).
    struct TempDir(PathBuf);

    impl std::ops::Deref for TempDir {
        type Target = PathBuf;
        fn deref(&self) -> &PathBuf {
            &self.0
        }
    }

    impl AsRef<Path> for TempDir {
        fn as_ref(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn temp_dir(tag: &str) -> TempDir {
        let dir = std::env::temp_dir().join(format!("yames-brain-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        TempDir(dir)
    }

    #[test]
    fn a_missing_marker_reads_as_no_family() {
        let dir = temp_dir("nomarker");
        assert_eq!(read_brain_family(&dir), None);
        assert!(!brain_matches_request(
            &dir,
            "https://x/Qwen3-4B.gguf",
            "standard"
        ));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_written_marker_round_trips() {
        let dir = temp_dir("roundtrip");
        let url = "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf";
        write_brain_marker(&dir, url, "standard", 2_497_280_256);
        assert_eq!(
            read_brain_family(&dir).as_deref(),
            Some(CURRENT_BRAIN_FAMILY)
        );
        assert!(brain_matches_request(&dir, url, "standard"));
        // Same family, different tier — must NOT be treated as up to date,
        // otherwise picking Studio would only rewrite the tier file.
        assert!(!brain_matches_request(&dir, url, "full"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_corrupt_marker_is_treated_as_legacy() {
        let dir = temp_dir("corrupt");
        std::fs::write(dir.join(BRAIN_MARKER), b"<html>not json</html>").unwrap();
        assert_eq!(read_brain_family(&dir), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn size_floors_track_the_tier() {
        assert_eq!(min_brain_bytes("standard"), 2 * 1024 * 1024 * 1024);
        assert_eq!(min_brain_bytes("full"), 4 * 1024 * 1024 * 1024);
        // Unknown tiers fall back to the lower floor rather than blocking.
        assert_eq!(min_brain_bytes("mystery"), 2 * 1024 * 1024 * 1024);
        // The real assets clear their floors (sizes measured 2026-09-02).
        assert!(2_497_280_256_u64 > min_brain_bytes("standard"));
        assert!(5_027_783_488_u64 > min_brain_bytes("full"));
    }

    #[test]
    fn meminfo_total_is_parsed() {
        let sample = "MemTotal:       32791612 kB\nMemFree:         1234 kB\n";
        assert_eq!(parse_meminfo_total_kb(sample), Some(32_791_612));
        assert_eq!(parse_meminfo_total_kb("MemFree: 12 kB\n"), None);
    }

    /// Item 7. The old TS gate compared against a literal 16 GiB, which
    /// a real 16 GB Windows or Linux machine never reports — firmware and
    /// iGPU reservations come off the top before the OS answers.
    #[test]
    fn a_real_16gb_machine_is_offered_studio() {
        // What a 16 GB Windows laptop with an integrated GPU actually
        // reports (15.5–15.9 GiB), what Linux reports, and the nominal
        // figure. All four are 16 GB machines.
        for reported in [15_872, 16_263, 15_884, 16_384] {
            let (studio, standard, _) = recommendations(reported, false, None);
            assert!(studio, "{reported} MB should be offered Studio");
            assert!(standard, "{reported} MB should be offered Standard");
        }
    }

    /// …while a genuinely small machine is still told the truth.
    #[test]
    fn small_machines_are_gated_out() {
        let (studio, standard, _) = recommendations(8 * 1024, false, None);
        assert!(!studio, "8 GB must not be offered Studio");
        assert!(standard, "8 GB is the Standard floor");

        let (studio, standard, _) = recommendations(4 * 1024, false, None);
        assert!(!studio);
        assert!(!standard, "4 GB cannot run Qwen3-4B without swapping");
    }

    /// A failed platform query reports 0 and must read as "unknown",
    /// never as "too small".
    #[test]
    fn an_unknown_memory_size_gates_nothing() {
        let (studio, standard, _) = recommendations(0, false, None);
        assert!(studio);
        assert!(standard);
    }

    #[test]
    fn the_update_prompt_follows_the_family() {
        let current = Some(CURRENT_BRAIN_FAMILY);
        assert!(!recommendations(0, false, None).2, "nothing installed");
        assert!(!recommendations(0, true, current).2, "current family");
        assert!(recommendations(0, true, Some("legacy")).2, "legacy family");
        assert!(
            recommendations(0, true, None).2,
            "a ready brain with no classifiable family is legacy",
        );
    }

    #[test]
    fn brain_names_come_from_the_marker_when_the_gguf_has_none() {
        let q = Some(CURRENT_BRAIN_FAMILY);
        assert_eq!(brain_display_name(q, Some("standard")), "Qwen3 4B");
        assert_eq!(brain_display_name(q, Some("full")), "Qwen3 8B");
        assert_eq!(brain_display_name(q, None), "Qwen3 4B");
        assert_eq!(brain_display_name(Some("legacy"), Some("full")), "brain");
        assert_eq!(brain_display_name(None, None), "brain");
    }

    /// Item 10. The Studio brain is 4.7 GiB; `--max-time 600` could not
    /// fetch it on ordinary broadband and each `--retry` started over.
    #[test]
    fn the_curl_line_resumes_and_only_aborts_when_stalled() {
        let dest = std::path::Path::new("/tmp/models/brain/model.bin");
        let url = "https://huggingface.co/Qwen/Qwen3-8B-GGUF/resolve/main/Qwen3-8B-Q4_K_M.gguf";
        let part = part_path_for(dest, url);
        let args: Vec<String> = curl_args(url, &part)
            .iter()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();

        // No wall-clock cap on the transfer.
        assert!(
            !args.iter().any(|a| a == "--max-time"),
            "--max-time cannot fetch a 4.7 GiB model: {args:?}",
        );
        // Abort only on a stall.
        let stall = args.windows(2).any(|w| w[0] == "--speed-time" && w[1] == "60");
        let floor = args
            .windows(2)
            .any(|w| w[0] == "--speed-limit" && w[1] == "10240");
        assert!(stall && floor, "missing stall detection: {args:?}");
        // Resume unconditionally — the flag is a no-op when the .part is
        // absent and is what saves the first 3 GiB when it is not.
        assert!(
            args.windows(2).any(|w| w[0] == "-C" && w[1] == "-"),
            "resume flag missing: {args:?}",
        );
        // A connect timeout is still wanted — that one is not wall clock.
        assert!(args.iter().any(|a| a == "--connect-timeout"));
    }

    /// Both tiers write `model.bin`, so a shared `model.part` plus an
    /// unconditional `-C -` would resume a Standard download into a
    /// Studio request.
    #[test]
    fn part_files_are_keyed_by_url() {
        let dest = std::path::Path::new("/tmp/brain/model.bin");
        let standard = part_path_for(dest, "https://x/Qwen3-4B-Q4_K_M.gguf");
        let studio = part_path_for(dest, "https://x/Qwen3-8B-Q4_K_M.gguf");
        assert_ne!(standard, studio);
        assert_eq!(standard, part_path_for(dest, "https://x/Qwen3-4B-Q4_K_M.gguf"));
        assert!(standard.to_string_lossy().ends_with(".part"));
    }

    #[test]
    fn system_memory_is_plausible_on_this_host() {
        // 0 means "the platform query failed"; every machine Yames builds
        // on has at least 1 GB, so a real answer is > 1024 MB.
        let mb = system_memory_mb();
        assert!(mb == 0 || mb > 1024, "implausible system memory: {mb} MB");
    }
}

/// Leg ms2: both tiers side by side, the adoption of an older install's
/// single brain (each crash state), the checksum, partial files, free space.
/// Every test works in its own directory under the system temp dir and
/// fetches nothing from the network.
#[cfg(test)]
mod brain_store_tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    static N: AtomicUsize = AtomicUsize::new(0);

    /// A fresh `brain/` root for one test, removed with everything in it
    /// (the sparse Studio-sized file included) when the test ends, passed
    /// or failed. Bind it to a name for the whole test: a temporary is
    /// dropped, and its directory removed, at the end of its statement.
    struct TestRoot {
        brain: PathBuf,
        top: PathBuf,
    }

    impl std::ops::Deref for TestRoot {
        type Target = PathBuf;
        fn deref(&self) -> &PathBuf {
            &self.brain
        }
    }

    impl AsRef<Path> for TestRoot {
        fn as_ref(&self) -> &Path {
            &self.brain
        }
    }

    impl Drop for TestRoot {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.top);
        }
    }

    fn root(tag: &str) -> TestRoot {
        let n = N.fetch_add(1, Ordering::Relaxed);
        let top = std::env::temp_dir().join(format!("yames-ms2-{tag}-{}-{n}", std::process::id()));
        let brain = top.join("brain");
        let _ = std::fs::remove_dir_all(&top);
        std::fs::create_dir_all(&brain).unwrap();
        TestRoot { brain, top }
    }

    fn put(path: &Path, bytes: &[u8]) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, bytes).unwrap();
    }

    fn read(path: &Path) -> Vec<u8> {
        std::fs::read(path).unwrap()
    }

    const STD_URL: &str = BRAIN_ARTIFACTS[0].url;

    /// An older install: one brain in `brain/`, its `tier` and marker.
    fn legacy_install(brain: &Path, tier: &str, weights: &[u8]) {
        put(&brain.join("model.bin"), weights);
        put(&brain.join("tier"), tier.as_bytes());
        let marker = serde_json::json!({
            "family": CURRENT_BRAIN_FAMILY, "tier": tier, "url": STD_URL, "bytes": weights.len(),
        });
        put(&brain.join(BRAIN_MARKER), marker.to_string().as_bytes());
    }

    #[cfg(unix)]
    fn inode(path: &Path) -> u64 {
        use std::os::unix::fs::MetadataExt;
        std::fs::metadata(path).unwrap().ino()
    }

    // ── The adoption, one test per state a run can be stopped in ──────

    #[test]
    fn an_older_install_is_adopted_in_place_as_its_tier() {
        let brain = root("adopt");
        legacy_install(&brain, "standard", b"standard weights");
        #[cfg(unix)]
        let before = inode(&brain.join("model.bin"));

        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("standard".into())));

        let moved = brain.join("standard/model.bin");
        assert_eq!(read(&moved), b"standard weights");
        // A rename, not a copy: the same file, never twice the space.
        #[cfg(unix)]
        assert_eq!(inode(&moved), before);
        assert!(!brain.join("model.bin").exists());
        assert!(!brain.join("tier").exists() && !brain.join(BRAIN_MARKER).exists());
        assert_eq!(read(&brain.join("standard/tier")), b"standard");
        assert_eq!(read_brain_family(&brain.join("standard")).as_deref(), Some(CURRENT_BRAIN_FAMILY));
        // The other tier's place is untouched and empty.
        assert!(!brain.join("full").exists());
        // Run again: nothing left to do.
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Nothing));
        assert_eq!(read(&moved), b"standard weights");
    }

    #[test]
    fn a_run_stopped_before_the_rename_is_finished_by_the_next() {
        let brain = root("before-rename");
        legacy_install(&brain, "full", b"studio weights");
        // Step 1 had run (with a stale marker from somewhere), step 2 not.
        put(&brain.join("full/tier"), b"full");
        put(&brain.join("full/model.json"), b"{\"family\":\"legacy\",\"tier\":\"full\"}");

        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("full".into())));
        assert_eq!(read(&brain.join("full/model.bin")), b"studio weights");
        // The marker is the old place's, rewritten over the stale one.
        assert_eq!(read_brain_family(&brain.join("full")).as_deref(), Some(CURRENT_BRAIN_FAMILY));
        assert!(!brain.join("model.bin").exists());
    }

    #[test]
    fn a_run_stopped_after_the_rename_is_tidied_by_the_next() {
        let brain = root("after-rename");
        // Steps 1 and 2 had run; the old small files are still there.
        legacy_install(&brain, "standard", b"w");
        std::fs::create_dir_all(brain.join("standard")).unwrap();
        std::fs::copy(brain.join("tier"), brain.join("standard/tier")).unwrap();
        std::fs::copy(brain.join(BRAIN_MARKER), brain.join("standard").join(BRAIN_MARKER)).unwrap();
        std::fs::rename(brain.join("model.bin"), brain.join("standard/model.bin")).unwrap();

        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Nothing));
        assert!(!brain.join("tier").exists() && !brain.join(BRAIN_MARKER).exists());
        assert_eq!(read(&brain.join("standard/model.bin")), b"w");
        let tiers = tier_statuses(&brain, 0);
        assert!(tiers[0].on_disk && !tiers[1].on_disk);
        assert_eq!(tiers[0].family.as_deref(), Some(CURRENT_BRAIN_FAMILY));
    }

    #[test]
    fn the_old_small_files_stay_while_no_tier_holds_weights() {
        let brain = root("orphan-meta");
        put(&brain.join("tier"), b"standard");
        put(&brain.join(BRAIN_MARKER), b"{}");
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Nothing));
        assert!(brain.join("tier").exists() && brain.join(BRAIN_MARKER).exists());
    }

    #[test]
    fn a_conflict_moves_nothing_and_deletes_nothing() {
        let brain = root("conflict");
        legacy_install(&brain, "standard", b"old place");
        put(&brain.join("standard/model.bin"), b"new place");

        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Conflict("standard".into())));
        assert_eq!(read(&brain.join("model.bin")), b"old place");
        assert_eq!(read(&brain.join("standard/model.bin")), b"new place");
        assert!(brain.join("tier").exists() && brain.join(BRAIN_MARKER).exists());
        // The tier's own file is the one reported and loaded.
        assert_eq!(tier_brain_dir(&brain, "standard"), Some(brain.join("standard")));
    }

    #[test]
    fn a_pre_t04_brain_without_a_marker_stays_legacy() {
        let brain = root("pre-t04");
        put(&brain.join("model.bin"), b"phi");
        put(&brain.join("tier"), b"standard");
        // A marker left in the tier's folder by some earlier stopped run
        // must not dress the old weights up as current.
        put(&brain.join("standard").join(BRAIN_MARKER), b"{\"family\":\"qwen3\",\"tier\":\"standard\"}");

        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("standard".into())));
        assert_eq!(read_brain_family(&brain.join("standard")), None);
        let tiers = tier_statuses(&brain, 0);
        assert_eq!(tiers[0].family.as_deref(), Some("legacy"));
        assert!(tiers[0].update_recommended);
        assert!(!tiers[1].update_recommended);
    }

    #[test]
    fn an_unreadable_tier_comes_from_the_marker_then_the_size() {
        let brain = root("tier-from-marker");
        legacy_install(&brain, "full", b"x");
        std::fs::remove_file(brain.join("tier")).unwrap();
        assert_eq!(legacy_tier(&brain), "full");

        let brain = root("tier-from-small-size");
        put(&brain.join("model.bin"), b"x");
        assert_eq!(legacy_tier(&brain), "standard");
    }

    /// A Studio-sized file with no tier file and no marker is Studio. Sparse
    /// on unix, so the test costs no disk.
    #[cfg(unix)]
    #[test]
    fn a_studio_sized_brain_without_records_is_studio() {
        let brain = root("tier-from-size");
        let f = std::fs::File::create(brain.join("model.bin")).unwrap();
        f.set_len(floors::BRAIN_STUDIO + 1).unwrap();
        drop(f);
        assert_eq!(legacy_tier(&brain), "full");
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("full".into())));
        assert_eq!(file_len(&brain.join("full/model.bin")), floors::BRAIN_STUDIO + 1);
    }

    #[test]
    fn a_paused_download_moves_with_its_tier() {
        let brain = root("parts");
        let old = part_path_for(&brain.join("model.bin"), STD_URL);
        put(&old, b"first half");
        adopt_legacy_brain(&brain).unwrap();
        let new = part_path_for(&brain.join("standard/model.bin"), STD_URL);
        assert_eq!(read(&new), b"first half");
        assert!(!old.exists());
        assert_eq!(tier_statuses(&brain, 0)[0].partial_bytes, 10);

        // Never over a part the tier already has.
        put(&old, b"other");
        adopt_legacy_brain(&brain).unwrap();
        assert_eq!(read(&new), b"first half");
        assert_eq!(read(&old), b"other");
    }

    #[test]
    fn a_failed_adoption_still_finds_the_brain_where_it_is() {
        let brain = root("not-moved");
        legacy_install(&brain, "full", b"w");
        // Not adopted (as when the rename failed): status and load still
        // find it, as its own tier, and only that tier.
        assert_eq!(tier_brain_dir(&brain, "full"), Some(brain.clone()));
        assert_eq!(tier_brain_dir(&brain, "standard"), None);
        let found = locate_brain_in(&brain, Some("full")).unwrap();
        assert_eq!(found.model, brain.join("model.bin"));
        let tiers = tier_statuses(&brain, 0);
        assert!(!tiers[0].on_disk && tiers[1].on_disk);
        assert_eq!(tiers[1].size_bytes, 1);
    }

    // ── Both tiers on disk ─────────────────────────────────────────────

    #[test]
    fn both_tiers_live_side_by_side() {
        let brain = root("both");
        put(&brain.join("standard/model.bin"), b"4b");
        put(&brain.join("full/model.bin"), b"8b8b");
        let tiers = tier_statuses(&brain, 0);
        assert_eq!(tiers.len(), 2);
        assert_eq!((tiers[0].tier.as_str(), tiers[0].on_disk), ("standard", true));
        assert_eq!((tiers[1].tier.as_str(), tiers[1].on_disk), ("full", true));
        assert_eq!(tiers[0].size_bytes, 2);
        assert_eq!(tiers[1].size_bytes, 4);
        assert_eq!(tiers[0].download_bytes, Some(2_497_280_256));
        assert!(tiers[0].checksum_pinned && tiers[1].checksum_pinned);

        assert_eq!(locate_brain_in(&brain, Some("full")).unwrap().model, brain.join("full/model.bin"));
        assert_eq!(locate_brain_in(&brain, None).unwrap().tier, "standard");
        assert!(locate_brain_in(&brain, Some("huge")).is_err());

        // Deleting one leaves the other exactly as it was.
        delete_brain_tier_in(&brain, "standard").unwrap();
        assert!(!brain.join("standard").exists());
        assert_eq!(read(&brain.join("full/model.bin")), b"8b8b");
    }

    #[test]
    fn deleting_a_tier_still_in_the_old_place_deletes_only_it() {
        let brain = root("delete-legacy");
        legacy_install(&brain, "standard", b"w");
        put(&brain.join("full/model.bin"), b"studio");
        delete_brain_tier_in(&brain, "standard").unwrap();
        assert!(!brain.join("model.bin").exists() && !brain.join("standard").exists());
        assert_eq!(read(&brain.join("full/model.bin")), b"studio");
    }

    #[test]
    fn a_marker_that_does_not_describe_its_weights_is_ignored() {
        let dir = root("stale-marker");
        put(&dir.join("model.bin"), b"old weights");
        write_brain_marker(&dir, STD_URL, "standard", 2_497_280_256);
        assert_eq!(read_brain_family(&dir), None);
        put(&dir.join("model.bin"), &vec![0u8; 7]);
        write_brain_marker(&dir, STD_URL, "standard", 7);
        assert_eq!(read_brain_family(&dir).as_deref(), Some(CURRENT_BRAIN_FAMILY));
    }

    // ── The checksum, and what becomes of a part ───────────────────────

    /// FIPS 180-2's own test vector: SHA-256("abc").
    const ABC_SHA256: &str = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    fn abc_artifact() -> BrainArtifact {
        BrainArtifact { tier: "standard", url: STD_URL, bytes: 3, sha256: Some(ABC_SHA256) }
    }

    fn finish(dir: &Path, part: &Path, artifact: Option<&BrainArtifact>, cancel: bool) -> Result<(), BrainFetchError> {
        let flag = AtomicBool::new(cancel);
        let mut seen = Vec::new();
        let r = finish_brain_part(dir, part, STD_URL, "standard", artifact, 2, &flag, &mut |d, t| seen.push((d, t)));
        if r.is_ok() && artifact.and_then(|a| a.sha256).is_some() {
            assert_eq!(seen.last(), Some(&(3, 3)), "the check reports its progress");
        }
        r
    }

    #[test]
    fn the_hash_is_the_published_one() {
        let r = root("sha");
        let path = r.join("f");
        put(&path, b"abc");
        let hex = sha256_file(&path, &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert_eq!(hex, ABC_SHA256);
    }

    #[test]
    fn a_matching_file_is_adopted() {
        let r = root("hash-pass");
        let dir = r.join("standard");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abc");
        finish(&dir, &part, Some(&abc_artifact()), false).unwrap();
        assert_eq!(read(&dir.join("model.bin")), b"abc");
        assert!(!part.exists());
        let marker = read_brain_marker(&dir).unwrap();
        assert_eq!(marker["sha256"], ABC_SHA256);
        assert_eq!(read(&dir.join("tier")), b"standard");
    }

    #[test]
    fn a_mismatch_removes_the_part_and_keeps_the_brain_on_disk() {
        let r = root("hash-fail");
        let dir = r.join("standard");
        put(&dir.join("model.bin"), b"the player's brain");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abd");
        assert_eq!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Checksum));
        assert!(!part.exists(), "a whole file with the wrong hash cannot be resumed");
        assert_eq!(read(&dir.join("model.bin")), b"the player's brain");
    }

    #[test]
    fn a_short_part_is_kept_to_resume_and_a_long_one_removed() {
        let r = root("hash-size");
        let dir = r.join("standard");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"ab");
        assert!(matches!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Failed(_))));
        assert_eq!(read(&part), b"ab");
        put(&part, b"abcd");
        assert!(matches!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Failed(_))));
        assert!(!part.exists());
        assert!(!dir.join("model.bin").exists());
    }

    #[test]
    fn a_pause_during_the_check_keeps_the_whole_part() {
        let r = root("hash-pause");
        let dir = r.join("standard");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abc");
        assert_eq!(finish(&dir, &part, Some(&abc_artifact()), true), Err(BrainFetchError::Cancelled));
        assert_eq!(read(&part), b"abc");
        assert!(!dir.join("model.bin").exists());
        // The next start checks it again and adopts it.
        finish(&dir, &part, Some(&abc_artifact()), false).unwrap();
        assert_eq!(read(&dir.join("model.bin")), b"abc");
    }

    #[test]
    fn without_a_pin_the_size_floor_stands_in() {
        let r = root("no-pin");
        let dir = r.join("standard");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"a");
        assert!(matches!(finish(&dir, &part, None, false), Err(BrainFetchError::Failed(_))));
        assert!(!part.exists());
        put(&part, b"abc");
        finish(&dir, &part, None, false).unwrap();
        assert_eq!(read(&dir.join("model.bin")), b"abc");
        assert!(read_brain_marker(&dir).unwrap().get("sha256").is_none());
    }

    #[test]
    fn a_cancel_discards_only_the_part() {
        let brain = root("discard");
        put(&brain.join("standard/model.bin"), b"brain");
        let part = part_path_for(&brain.join("standard/model.bin"), STD_URL);
        let old_part = part_path_for(&brain.join("model.bin"), STD_URL);
        let other = part_path_for(&brain.join("full/model.bin"), BRAIN_ARTIFACTS[1].url);
        put(&part, b"half");
        put(&old_part, b"older half");
        put(&other, b"studio half");
        discard_partial_in(&brain, "standard", STD_URL).unwrap();
        assert!(!part.exists() && !old_part.exists());
        assert_eq!(read(&brain.join("standard/model.bin")), b"brain");
        assert_eq!(read(&other), b"studio half");
        // Nothing to discard is not an error.
        discard_partial_in(&brain, "standard", STD_URL).unwrap();
    }

    #[test]
    fn the_space_error_names_both_numbers() {
        let e = brain_failure_event(&BrainFetchError::Space { need: 5, free: 3 }, false);
        assert_eq!(e["code"], "space");
        assert_eq!(e["needBytes"], 5);
        assert_eq!(e["freeBytes"], 3);
        let e = brain_failure_event(&BrainFetchError::Cancelled, true);
        assert_eq!(e["cancelled"], true);
        assert_eq!(e["discarded"], true);
        assert_eq!(brain_failure_event(&BrainFetchError::Checksum, false)["code"], "checksum");
    }

    // ── Free space ─────────────────────────────────────────────────────

    #[cfg(any(unix, windows))]
    #[test]
    fn free_space_is_reported_for_a_folder_not_yet_made() {
        let brain = root("free");
        let free = free_space_bytes(&brain.join("not/yet/made")).expect("free space on this host");
        assert!(free > 0);
        assert_eq!(free_space_bytes(&brain).map(|f| f > 0), Some(true));
    }

    // ── The pinned files ───────────────────────────────────────────────

    #[test]
    fn every_tier_has_one_pinned_file() {
        for tier in BRAIN_TIERS {
            let a = pinned_for_tier(tier).expect("a pinned file per tier");
            assert_eq!(family_for_url(a.url), CURRENT_BRAIN_FAMILY);
            assert!(a.bytes > min_brain_bytes(tier));
            assert_eq!(artifact_for(tier, a.url).map(|x| x.url), Some(a.url));
            if let Some(sha) = a.sha256 {
                assert_eq!(sha.len(), 64);
                assert!(sha.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()));
            }
        }
        assert!(artifact_for("standard", BRAIN_ARTIFACTS[1].url).is_none());
    }

    // ── curl, against a local file (no network) ────────────────────────

    #[cfg(unix)]
    #[test]
    fn curl_resumes_a_part_and_reports_bytes() {
        let brain = root("curl");
        let source = brain.join("source.bin");
        let body: Vec<u8> = (0..300_000u32).map(|i| (i % 251) as u8).collect();
        put(&source, &body);
        let url = format!("file://{}", source.display());
        let part = brain.join("standard/model.x.part");
        put(&part, &body[..100_000]);

        let mut last = None;
        curl_fetch(&url, &part, &AtomicBool::new(false), Some(body.len() as u64), &mut |d, t, f| {
            last = Some((d, t, f));
        })
        .unwrap();
        assert_eq!(read(&part), body, "the part was resumed, not restarted or doubled");
        if let Some((d, t, f)) = last {
            assert!(d <= t && t == body.len() as u64 && (0.0..=1.0).contains(&f));
        }
    }

    #[test]
    fn a_cancel_before_the_start_fetches_nothing() {
        let brain = root("curl-cancel");
        let part = brain.join("p.part");
        put(&part, b"kept");
        let r = curl_fetch("file:///nonexistent", &part, &AtomicBool::new(true), None, &mut |_, _, _| {});
        assert_eq!(r, Err("cancelled".to_string()));
        assert_eq!(read(&part), b"kept");
    }

    // ── Review fixes (leg ms2b) ────────────────────────────────────────

    fn marker_for(tier: &str, bytes: u64) -> Vec<u8> {
        serde_json::json!({ "family": CURRENT_BRAIN_FAMILY, "tier": tier, "url": STD_URL, "bytes": bytes })
            .to_string()
            .into_bytes()
    }

    /// 1. The old downloader wrote the marker, then the `tier` file: a quit
    /// between the two leaves a marker that describes the weights and a
    /// `tier` file that does not. The marker wins.
    #[test]
    fn a_marker_that_describes_the_weights_outranks_a_stale_tier_file() {
        let brain = root("stale-tier-file");
        put(&brain.join("model.bin"), b"8b weights");
        put(&brain.join(BRAIN_MARKER), &marker_for("full", 10));
        put(&brain.join("tier"), b"standard");
        assert_eq!(legacy_tier(&brain), "full");
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("full".into())));
        assert_eq!(read(&brain.join("full/model.bin")), b"8b weights");
        assert!(!brain.join("standard").exists());
    }

    /// 1. A quit right after the old rename: a stale marker AND a stale
    /// `tier` file, both naming the tier before. The weights' size decides.
    #[cfg(unix)]
    #[test]
    fn stale_records_lose_to_the_size_of_the_weights() {
        let brain = root("stale-both");
        let f = std::fs::File::create(brain.join("model.bin")).unwrap();
        f.set_len(BRAIN_ARTIFACTS[1].bytes).unwrap();
        drop(f);
        put(&brain.join(BRAIN_MARKER), &marker_for("standard", BRAIN_ARTIFACTS[0].bytes));
        put(&brain.join("tier"), b"standard");
        assert_eq!(legacy_tier(&brain), "full");

        // And the other way: the 4B file's exact size under records saying Studio.
        let brain = root("stale-both-4b");
        let f = std::fs::File::create(brain.join("model.bin")).unwrap();
        f.set_len(BRAIN_ARTIFACTS[0].bytes).unwrap();
        drop(f);
        put(&brain.join(BRAIN_MARKER), &marker_for("full", BRAIN_ARTIFACTS[1].bytes));
        put(&brain.join("tier"), b"full");
        assert_eq!(legacy_tier(&brain), "standard");
    }

    /// 1. A pre-T04 brain (no marker, small, not a pinned size): its `tier`
    /// file is the only record there is.
    #[test]
    fn a_pre_t04_brain_follows_its_tier_file() {
        let brain = root("pre-t04-full");
        put(&brain.join("model.bin"), b"phi-3.5");
        put(&brain.join("tier"), b"full");
        assert_eq!(legacy_tier(&brain), "full");
        assert_eq!(weights_tier(&brain), None);
    }

    /// 1. Nothing is ever renamed over another tier's file, by its marker
    /// or (no marker) by its size; refused before the transfer and at the
    /// rename, and the verified part is kept.
    #[test]
    fn a_download_is_never_renamed_over_another_tiers_file() {
        let r = root("foreign");
        let dir = r.join("standard");
        put(&dir.join("model.bin"), b"the 8B file");
        put(&dir.join(BRAIN_MARKER), &marker_for("full", 11));
        assert!(matches!(refuse_foreign_weights(&dir, "standard"), Err(BrainFetchError::Failed(_))));
        assert_eq!(refuse_foreign_weights(&dir, "full"), Ok(()));
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abc");
        assert!(matches!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Failed(_))));
        assert_eq!(read(&dir.join("model.bin")), b"the 8B file");
        assert_eq!(read(&dir.join(BRAIN_MARKER)), marker_for("full", 11));
        assert_eq!(read(&part), b"abc");

        // The same refusal with no marker, on a Studio-sized file.
        #[cfg(unix)]
        {
            std::fs::remove_file(dir.join(BRAIN_MARKER)).unwrap();
            let f = std::fs::File::create(dir.join("model.bin")).unwrap();
            f.set_len(floors::BRAIN_STUDIO + 1).unwrap();
            drop(f);
            assert!(matches!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Failed(_))));
            assert_eq!(file_len(&dir.join("model.bin")), floors::BRAIN_STUDIO + 1);
            assert_eq!(read(&part), b"abc");
        }
    }

    /// 5. A rename that fails leaves the old marker with the old weights,
    /// and keeps the verified part; the retry adopts it without hashing it
    /// again (a set cancel flag would stop any hash at its first chunk).
    #[cfg(unix)]
    #[test]
    fn a_failed_rename_leaves_the_old_marker_with_the_old_weights() {
        let r = root("rename-fails");
        let dir = r.join("standard");
        // `model.bin` as a non-empty directory: the rename over it fails.
        put(&dir.join("model.bin/inside"), b"x");
        let old_marker = br#"{"family":"legacy","tier":"standard"}"#.to_vec();
        put(&dir.join(BRAIN_MARKER), &old_marker);
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abc");
        assert!(matches!(finish(&dir, &part, Some(&abc_artifact()), false), Err(BrainFetchError::Failed(_))));
        assert_eq!(read(&dir.join(BRAIN_MARKER)), old_marker, "the old marker is still the marker");
        assert_eq!(read(&part), b"abc", "the verified part is kept");
        assert!(verified_marker_path(&part).is_file());

        std::fs::remove_dir_all(dir.join("model.bin")).unwrap();
        put(&dir.join("model.bin"), b"old");
        // A stopped retry renames nothing, vouched-for part or not.
        let stop = AtomicBool::new(true);
        assert_eq!(
            finish_brain_part(&dir, &part, STD_URL, "standard", Some(&abc_artifact()), 2, &stop, &mut |_, _| {}),
            Err(BrainFetchError::Cancelled)
        );
        assert_eq!(read(&dir.join("model.bin")), b"old");
        assert_eq!(read(&part), b"abc");

        // The retry adopts it on its earlier check, without reading it: the
        // bytes are swapped under the same length and modification time, and
        // a hash would have refused them.
        let when = std::fs::metadata(&part).unwrap().modified().unwrap();
        put(&part, b"xyz");
        std::fs::OpenOptions::new().write(true).open(&part).unwrap().set_modified(when).unwrap();
        let go = AtomicBool::new(false);
        finish_brain_part(&dir, &part, STD_URL, "standard", Some(&abc_artifact()), 2, &go, &mut |_, _| {})
            .expect("adopted on its earlier check");
        assert_eq!(read(&dir.join("model.bin")), b"xyz", "not hashed again");
        assert_eq!(read_brain_marker(&dir).unwrap()["sha256"], ABC_SHA256);
        assert!(!verified_marker_path(&part).exists());

        // A part changed since its check is hashed again.
        let part2 = part_path_for(&r.join("full/model.bin"), BRAIN_ARTIFACTS[1].url);
        put(&part2, b"abc");
        let stamp = modified_stamp(&part2);
        let rec = brain_marker_json(STD_URL, "full", 3, Some(ABC_SHA256), Some("0.000000001"));
        put(&verified_marker_path(&part2), rec.to_string().as_bytes());
        assert!(!sidecar_vouches(&verified_marker_path(&part2), 3, ABC_SHA256, stamp.as_deref()));
    }

    /// 5. Stopped between the weights' rename and the marker's: the next
    /// call puts the record in place; a record that describes nothing on
    /// disk is dropped.
    #[test]
    fn a_stop_between_the_two_renames_is_finished_by_the_next_call() {
        let brain = root("between-renames");
        let dir = brain.join("standard");
        put(&dir.join("model.bin"), b"abc");
        put(&dir.join(BRAIN_MARKER), br#"{"family":"legacy","tier":"standard","bytes":99}"#);
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        // As `finish_brain_part` writes it: the part's time, which the
        // rename to model.bin kept (c3d3g review, L2).
        let stamp = modified_stamp(&dir.join("model.bin"));
        let rec = brain_marker_json(STD_URL, "standard", 3, Some(ABC_SHA256), stamp.as_deref());
        put(&verified_marker_path(&part), rec.to_string().as_bytes());
        assert_eq!(read_brain_family(&dir), None, "the old marker is not believed");
        adopt_legacy_brain(&brain).unwrap();
        assert_eq!(read_brain_family(&dir).as_deref(), Some(CURRENT_BRAIN_FAMILY));
        assert!(!verified_marker_path(&part).exists());

        let rec = brain_marker_json(STD_URL, "standard", 7, Some(ABC_SHA256), None);
        put(&verified_marker_path(&part), rec.to_string().as_bytes());
        adopt_legacy_brain(&brain).unwrap();
        assert!(!verified_marker_path(&part).exists());
        assert_eq!(read_brain_family(&dir).as_deref(), Some(CURRENT_BRAIN_FAMILY));
        assert_eq!(read(&dir.join("model.bin")), b"abc");
    }

    /// 2. Two copies of one tier: the folder's is used, the older one is
    /// reported with its size, each has its own Remove, and nothing goes
    /// unasked.
    #[test]
    fn an_older_copy_is_reported_and_removed_only_by_its_own_press() {
        let brain = root("older-copy");
        legacy_install(&brain, "full", b"older 8b copy");
        put(&brain.join("full/model.bin"), b"8b");
        put(&brain.join("standard/model.bin"), b"4b");
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Conflict("full".into())));
        let tiers = tier_statuses(&brain, 0);
        assert_eq!(tiers[1].older_copy_bytes, 13);
        assert_eq!(tiers[0].older_copy_bytes, 0);
        assert_eq!(locate_brain_in(&brain, Some("full")).unwrap().model, brain.join("full/model.bin"));

        // Its own Remove: only the older copy.
        delete_older_copy_in(&brain, "full").unwrap();
        assert!(!brain.join("model.bin").exists());
        assert_eq!(read(&brain.join("full/model.bin")), b"8b");
        assert_eq!(read(&brain.join("standard/model.bin")), b"4b");
        assert_eq!(tier_statuses(&brain, 0)[1].older_copy_bytes, 0);

        // The tier's Remove works with an older copy on disk: the copy in
        // use goes; the older one stays and becomes the tier's.
        legacy_install(&brain, "full", b"older 8b copy");
        delete_brain_tier_in(&brain, "full").unwrap();
        assert_eq!(read(&brain.join("model.bin")), b"older 8b copy");
        assert!(!brain.join("full/model.bin").exists());
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("full".into())));
        assert_eq!(read(&brain.join("full/model.bin")), b"older 8b copy");

        // A Download of the tier is no longer refused by the conflict.
        legacy_install(&brain, "full", b"older 8b copy");
        assert_eq!(refuse_foreign_weights(&brain.join("full"), "full"), Ok(()));
    }

    /// 2. The older-copy Remove never removes the only copy of a tier.
    #[test]
    fn the_only_copy_is_never_an_older_copy() {
        let brain = root("only-copy");
        legacy_install(&brain, "full", b"w");
        assert_eq!(tier_statuses(&brain, 0)[1].older_copy_bytes, 0);
        delete_older_copy_in(&brain, "full").unwrap();
        assert_eq!(read(&brain.join("model.bin")), b"w");
    }

    /// 6. A paused download in the old place that could not move beside the
    /// tier's own is counted, and the tier's Remove clears it.
    #[test]
    fn a_stranded_part_is_counted_and_cleared_by_the_tiers_remove() {
        let brain = root("stranded");
        let mine = part_path_for(&brain.join("standard/model.bin"), STD_URL);
        let old = part_path_for(&brain.join("model.bin"), STD_URL);
        put(&mine, b"newer half");
        put(&old, b"older half!");
        adopt_legacy_brain(&brain).unwrap();
        let tiers = tier_statuses(&brain, 0);
        assert_eq!(tiers[0].partial_bytes, 10);
        assert_eq!(tiers[0].older_copy_bytes, 11);
        delete_brain_tier_in(&brain, "standard").unwrap();
        assert!(!old.exists() && !mine.exists());
        assert_eq!(tier_statuses(&brain, 0)[0].older_copy_bytes, 0);
    }

    /// 6. The test roots clean up after themselves.
    #[test]
    fn a_test_root_is_removed_when_it_is_dropped() {
        let top = {
            let brain = root("cleanup");
            put(&brain.join("standard/model.bin"), b"x");
            brain.parent().unwrap().to_path_buf()
        };
        assert!(!top.exists());
    }

    /// 4. The record of what is resident: written only by a load that
    /// happened, with loads one at a time; moved with an adoption; and an
    /// old-place record whose file has gone reads as unknown.
    #[test]
    fn residency_is_recorded_only_for_a_load_that_happened() {
        use std::sync::atomic::AtomicBool as Flag;
        static INSIDE: Flag = Flag::new(false);
        let brain = root("resident");

        // Two loads at once never overlap.
        let threads: Vec<_> = ["standard", "full"]
            .iter()
            .map(|t| {
                let dir = brain.join(t);
                std::thread::spawn(move || {
                    load_and_record(dir, || {
                        assert!(!INSIDE.swap(true, Ordering::SeqCst), "two loads overlapped");
                        std::thread::sleep(std::time::Duration::from_millis(30));
                        INSIDE.store(false, Ordering::SeqCst);
                        Ok(true)
                    })
                })
            })
            .collect();
        for t in threads {
            assert_eq!(t.join().unwrap(), Ok(true));
        }
        // Refused or failed loads leave the record alone.
        note_resident_brain(Some(brain.join("full")));
        assert_eq!(load_and_record(brain.join("standard"), || Ok(false)), Ok(false));
        assert_eq!(load_and_record(brain.join("standard"), || Err("no".into())), Err("no".to_string()));
        assert_eq!(resident_brain(), Some(brain.join("full")));

        // Loaded from the old place, then adopted: the record follows.
        legacy_install(&brain, "standard", b"w");
        note_resident_brain(Some(brain.to_path_buf()));
        assert!(resident_may_be_in(Some(brain.as_path()), &brain, "standard"));
        assert!(!resident_may_be_in(Some(brain.as_path()), &brain, "full"));
        assert_eq!(adopt_legacy_brain(&brain), Ok(Adoption::Adopted("standard".into())));
        assert_eq!(resident_brain(), Some(brain.join("standard")));
        // A stale old-place record (its file gone) may be any tier.
        assert!(resident_may_be_in(Some(brain.as_path()), &brain, "full"));
        assert!(!resident_may_be_in(Some(brain.join("standard").as_path()), &brain, "full"));
        note_resident_brain(None);
    }

    /// 7. Only the pinned files, and the URL is never read as an option.
    #[test]
    fn only_the_pinned_files_are_downloaded() {
        for a in &BRAIN_ARTIFACTS {
            assert_eq!(pinned_download("brain", a.tier, a.url).map(|x| x.url), Ok(a.url));
        }
        assert!(pinned_download("brain", "standard", "file:///etc/passwd").is_err());
        assert!(pinned_download("brain", "standard", BRAIN_ARTIFACTS[1].url).is_err());
        assert!(pinned_download("brain", "standard", "-o/tmp/x").is_err());
        assert!(pinned_download("voice", "standard", STD_URL).is_err());
        assert!(pinned_download("brain", "huge", STD_URL).is_err());

        let args: Vec<String> = curl_args(STD_URL, Path::new("/tmp/p.part"))
            .iter()
            .map(|a| a.to_string_lossy().into_owned())
            .collect();
        assert_eq!(&args[args.len() - 2..], ["--", STD_URL]);
    }

    /// 3. One transfer at a time, and a stopped download's events are not
    /// sent once a newer one exists.
    /// The download numbers are one counter for the process: the tests that
    /// make downloads take turns.
    static GENERATIONS: std::sync::Mutex<()> = std::sync::Mutex::new(());

    fn generations() -> std::sync::MutexGuard<'static, ()> {
        GENERATIONS.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
    }

    /// Review 1. Download pressed while another transfer is still stopping,
    /// then Cancel (or Pause) during the wait: the part was whole and
    /// vouched for, so neither curl nor a hash would read the flag; nothing
    /// is renamed, the old `model.bin` is untouched, and the part is gone on
    /// a Cancel and kept on a Pause.
    #[test]
    fn a_stop_during_the_wait_renames_nothing() {
        let _turn = generations();
        for discard in [true, false] {
            let r = root("stop-in-wait");
            let dir = r.join("standard");
            put(&dir.join("model.bin"), b"old");
            let part = part_path_for(&dir.join("model.bin"), STD_URL);
            put(&part, b"abc");
            let stamp = modified_stamp(&part);
            let rec = brain_marker_json(STD_URL, "standard", 3, Some(ABC_SHA256), stamp.as_deref());
            put(&verified_marker_path(&part), rec.to_string().as_bytes());

            let stopping = DownloadControl::new(Some("full".into()), Some(BRAIN_ARTIFACTS[1].url.into()));
            let control = DownloadControl::new(Some("standard".into()), Some(STD_URL.into()));
            let (cancel, discard_flag, previous) = (control.cancel.clone(), control.discard.clone(), control.previous.clone());
            let brain = r.to_path_buf();
            let artifact = abc_artifact();
            let worker = std::thread::spawn(move || {
                assert!(wait_for_previous(&previous, std::time::Duration::from_secs(10)));
                let dir = brain.join("standard");
                let part = part_path_for(&dir.join("model.bin"), STD_URL);
                let e = finish_brain_part(&dir, &part, STD_URL, "standard", Some(&artifact), 2, &cancel, &mut |_, _| {})
                    .unwrap_err();
                (after_brain_stop(&brain, "standard", STD_URL, &e, &discard_flag), e)
            });
            // The player stops it while it waits; then the old transfer exits.
            control.discard.store(discard, Ordering::Relaxed);
            control.cancel.store(true, Ordering::Relaxed);
            drop(TransferEnd(stopping.life.clone()));
            let (discarded, e) = worker.join().unwrap();
            drop(TransferEnd(control.life.clone()));

            assert_eq!(e, BrainFetchError::Cancelled);
            assert_eq!(read(&dir.join("model.bin")), b"old", "nothing renamed over it");
            assert_eq!(discarded, discard);
            assert_eq!(part.exists(), !discard, "gone on a Cancel, kept on a Pause");
        }
    }

    /// Review 2. The two renames run under the adoption lock, so a status
    /// poll's `settle_verified_marker` cannot move the record between them.
    #[test]
    fn a_status_poll_cannot_come_between_the_two_renames() {
        let r = root("poll-race");
        let dir = r.join("standard");
        put(&dir.join("model.bin"), b"old");
        let part = part_path_for(&dir.join("model.bin"), STD_URL);
        put(&part, b"abc");
        let held = ADOPTION.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let d = dir.clone();
        let p = part.clone();
        let worker = std::thread::spawn(move || {
            finish_brain_part(&d, &p, STD_URL, "standard", Some(&abc_artifact()), 2, &AtomicBool::new(false), &mut |_, _| {})
        });
        // The finish has its record written and is waiting for the lock.
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(10);
        while !verified_marker_path(&part).is_file() && std::time::Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(5));
        }
        std::thread::sleep(std::time::Duration::from_millis(50));
        assert_eq!(read(&dir.join("model.bin")), b"old", "no rename without the lock");
        // A poll now (it would hold this same lock) finds nothing to settle.
        settle_verified_marker(&dir, "standard");
        assert!(verified_marker_path(&part).is_file());
        drop(held);
        assert_eq!(worker.join().unwrap(), Ok(()));
        assert_eq!(read(&dir.join("model.bin")), b"abc");
        assert_eq!(read_brain_marker(&dir).unwrap()["sha256"], ABC_SHA256);
    }

    /// Review 3. A Cancel of a paused download removes only its own part: a
    /// Resume started while it waited owns the part now, and the discard is
    /// dropped.
    #[test]
    fn a_discard_never_removes_a_newer_transfers_part() {
        let _turn = generations();
        let brain = root("discard-vs-resume");
        let part = part_path_for(&brain.join("standard/model.bin"), STD_URL);
        put(&part, b"half");

        let asked_at = current_generation();
        let resume = DownloadControl::new(Some("standard".into()), Some(STD_URL.into()));
        assert_eq!(discard_if_current(&brain, "standard", STD_URL, asked_at), Ok(false));
        assert_eq!(read(&part), b"half", "the Resume's part is left alone");
        drop(TransferEnd(resume.life.clone()));

        let asked_at = current_generation();
        assert_eq!(discard_if_current(&brain, "standard", STD_URL, asked_at), Ok(true));
        assert!(!part.exists());
    }

    #[test]
    fn a_new_download_waits_for_the_old_one_and_the_old_ones_events_stop() {
        let _turn = generations();
        let a = DownloadControl::new(Some("standard".into()), Some(STD_URL.into()));
        let b = DownloadControl::new(Some("standard".into()), Some(STD_URL.into()));
        assert!(b.generation > a.generation);
        assert!(b.previous.iter().any(|t| Arc::ptr_eq(t, &a.life)));

        // The old one's events are dropped, the new one's carry its number.
        assert_eq!(tag_download_event(serde_json::json!({ "cancelled": true }), a.generation, "brain"), None);
        let tagged = tag_download_event(serde_json::json!({ "success": true }), b.generation, "brain").unwrap();
        assert_eq!(tagged["generation"], b.generation);

        // The new one waits for the old thread's exit, and gives up (rather
        // than overlap) when it does not come.
        assert!(!wait_for_previous(&b.previous, std::time::Duration::from_millis(20)));
        assert!(!wait_for_transfers_of("standard", STD_URL, std::time::Duration::from_millis(20)));
        let old_life = a.life.clone();
        let old = std::thread::spawn(move || {
            let _end = TransferEnd(old_life);
            std::thread::sleep(std::time::Duration::from_millis(50));
        });
        assert!(wait_for_previous(&b.previous, std::time::Duration::from_secs(10)));
        assert!(a.life.has_ended());
        old.join().unwrap();
        drop(TransferEnd(b.life.clone()));
        assert!(wait_for_transfers_of("standard", STD_URL, std::time::Duration::from_millis(20)));
    }

    /// c3d3g-rs, review finding 1: every event names its component, and a
    /// router transfer displaced by a stock download still says it stopped.
    #[test]
    fn every_download_event_names_its_component() {
        let _turn = generations();
        let router = DownloadControl::new(Some(ROUTER_TIER.into()), Some("https://r.invalid/r.gguf".into()));
        // Added when absent: the two early failures and every completion.
        for (payload, component) in [
            (serde_json::json!({ "success": false, "error": "the previous download is still stopping" }), ROUTER_COMPONENT),
            (serde_json::json!({ "success": false, "cancelled": true, "discarded": false }), ROUTER_COMPONENT),
        ] {
            let tagged = tag_download_event(payload, router.generation, component).unwrap();
            assert_eq!(tagged["component"], "router");
            assert_eq!(tagged["generation"], router.generation);
        }
        // A progress event's own component (a voice's name) is kept.
        let voice = tag_download_event(serde_json::json!({ "component": "lessac" }), router.generation, ROUTER_COMPONENT).unwrap();
        assert_eq!(voice["component"], "lessac");

        // Settings starts Standard while the router runs: Rust stops the
        // router, and its pause is still sent, with its component.
        let stock = DownloadControl::new(Some("standard".into()), Some(STD_URL.into()));
        let paused = tag_download_event(
            serde_json::json!({ "success": false, "cancelled": true, "discarded": false }),
            router.generation,
            ROUTER_COMPONENT,
        )
        .expect("a displaced router's pause is sent");
        assert_eq!(paused["component"], "router");
        assert_eq!(paused["cancelled"], true);
        // The stock download's own events carry "brain".
        let ok = tag_download_event(serde_json::json!({ "success": true, "tier": "standard" }), stock.generation, "brain").unwrap();
        assert_eq!(ok["component"], "brain");

        // A newer ROUTER download makes the old router's events stale, and a
        // newer download of any kind still makes a stock one's stale.
        let router2 = DownloadControl::new(Some(ROUTER_TIER.into()), Some("https://r.invalid/r.gguf".into()));
        assert_eq!(tag_download_event(serde_json::json!({ "cancelled": true }), router.generation, ROUTER_COMPONENT), None);
        assert_eq!(tag_download_event(serde_json::json!({ "cancelled": true }), stock.generation, "brain"), None);
        assert!(tag_download_event(serde_json::json!({ "success": true }), router2.generation, ROUTER_COMPONENT).is_some());

        for c in [&router, &stock, &router2] {
            drop(TransferEnd(c.life.clone()));
        }
    }

    /// c3d3g-rs, review finding 3: the router's Remove and Discard do
    /// nothing while it is not offered; offered, they work as before.
    #[test]
    fn the_router_s_remove_and_discard_are_refused_while_it_is_not_offered() {
        let _turn = generations();
        let models = root("router-not-offered");
        let dir = models.join(ROUTER_TIER);
        let url = "https://r.invalid/r.gguf";
        let part = part_path_for(&dir.join("model.bin"), url);
        put(&dir.join("model.bin"), b"weights");
        put(&part, b"half");

        assert!(refuse_router_unless_offered(false).is_err());
        assert!(refuse_router_unless_offered(true).is_ok());
        let asked_at = current_generation();
        assert!(discard_router_when(false, &models, url, asked_at).is_err());
        assert!(delete_router_when(false, &dir).is_err());
        assert_eq!(read(&part), b"half", "not offered: the part stays");
        assert_eq!(read(&dir.join("model.bin")), b"weights", "not offered: the file stays");

        assert_eq!(discard_router_when(true, &models, url, asked_at), Ok(true));
        assert!(!part.exists());
        assert!(dir.join("model.bin").exists(), "a discard never takes the file");
        assert_eq!(delete_router_when(true, &dir), Ok(()));
        assert!(!dir.exists());
    }

    #[test]
    fn which_download_events_are_current() {
        // Stock and voice: only the newest download's (as before).
        assert!(download_event_current(5, "brain", 5, 3));
        assert!(!download_event_current(4, "brain", 5, 3));
        assert!(!download_event_current(4, "voice", 5, 4));
        // Router: until a newer router download, whatever started since.
        assert!(download_event_current(3, ROUTER_COMPONENT, 5, 3));
        assert!(!download_event_current(3, ROUTER_COMPONENT, 5, 4));
    }
}

/// Parse percentage from curl progress bar output.
/// curl --progress-bar outputs lines like "###                         5.2%"
fn parse_curl_progress(line: &str) -> Option<f64> {
    let trimmed = line.trim();
    // Look for a percentage at the end of the line
    if let Some(pos) = trimmed.rfind('%') {
        // Walk backwards to find the start of the number
        let before = &trimmed[..pos];
        let num_start = before
            .rfind(|c: char| !c.is_ascii_digit() && c != '.')
            .map(|i| i + 1)
            .unwrap_or(0);
        before[num_start..].parse::<f64>().ok()
    } else {
        None
    }
}
