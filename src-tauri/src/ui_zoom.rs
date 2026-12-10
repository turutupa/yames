//! Whether the player's zoom (`src/settings/uiZoom.ts`) may call the
//! webview's zoom on this computer (card #178, wave 3).
//!
//! On macOS the webview's zoom is WKWebView `setPageZoom:`, which Apple added
//! in macOS 11. wry 0.54.4 sends it with no check
//! (`wry/src/wkwebview/mod.rs`, `InnerWebView::zoom`: "Available: macOS 11+"
//! in a comment, nothing in code), so on macOS 10.15, which `tauri.conf.json`
//! still allows, the WKWebView does not know the selector: an Objective-C
//! "unrecognized selector" exception on the main thread, and the app dies.
//! So the page asks first, and on a Mac older than 11 the zoom is off: no
//! keys, no wheel, no call, and Settings says why.
//!
//! The version comes from the kernel (`uname`), not from the OS's product
//! version: macOS 11 reports itself as "10.16" to an app built against an
//! older SDK, while the Darwin release is always 20 there. Darwin 19 is
//! macOS 10.15, 20 is macOS 11.

/// The first Darwin release that is macOS 11 (Big Sur).
const DARWIN_MACOS_11: u32 = 20;

/// Whether a Darwin kernel release ("19.6.0", "20.1.0", "24.3.0") is macOS 11
/// or later. Anything that does not read as a version is "no": the zoom
/// off is a missing feature, a wrong "yes" is a crash.
pub fn darwin_has_page_zoom(release: &str) -> bool {
    release
        .trim()
        .split('.')
        .next()
        .and_then(|major| major.parse::<u32>().ok())
        .is_some_and(|major| major >= DARWIN_MACOS_11)
}

#[cfg(target_os = "macos")]
fn darwin_release() -> Option<String> {
    // SAFETY: `uname` fills the struct it is given; zeroed is a valid start.
    let mut uts: libc::utsname = unsafe { std::mem::zeroed() };
    if unsafe { libc::uname(&mut uts) } != 0 {
        return None;
    }
    // SAFETY: on success `release` is a NUL-terminated C string.
    let release = unsafe { std::ffi::CStr::from_ptr(uts.release.as_ptr()) };
    Some(release.to_string_lossy().into_owned())
}

/// Whether this computer's webview can be zoomed without crashing.
pub fn webview_zoom_supported() -> bool {
    #[cfg(target_os = "macos")]
    {
        darwin_release().is_some_and(|r| darwin_has_page_zoom(&r))
    }
    // WebView2 (`SetZoomFactor`) and WebKitGTK (`set_zoom_level`) have had
    // it for as long as Tauri 2 runs on them. A phone has no zoom at all
    // (the page never asks there).
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

/// The page's question, asked once at start-up (`uiZoomSupported` in ipc.ts).
#[tauri::command]
pub fn ui_zoom_supported() -> bool {
    webview_zoom_supported()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalina_and_older_have_no_page_zoom() {
        assert!(!darwin_has_page_zoom("19.6.0")); // macOS 10.15.7
        assert!(!darwin_has_page_zoom("19.0.0")); // macOS 10.15
        assert!(!darwin_has_page_zoom("18.7.0")); // macOS 10.14
    }

    #[test]
    fn big_sur_and_later_have_it() {
        assert!(darwin_has_page_zoom("20.0.0")); // macOS 11.0
        assert!(darwin_has_page_zoom("20.6.0")); // macOS 11.6
        assert!(darwin_has_page_zoom("24.3.0")); // macOS 15.3
        assert!(darwin_has_page_zoom("25.0.0\n"));
    }

    #[test]
    fn anything_unreadable_is_no() {
        assert!(!darwin_has_page_zoom(""));
        assert!(!darwin_has_page_zoom("Darwin"));
        assert!(!darwin_has_page_zoom("x20.1"));
        assert!(!darwin_has_page_zoom("-20.0.0"));
    }

    #[cfg(not(target_os = "macos"))]
    #[test]
    fn webview2_and_webkitgtk_always_zoom() {
        assert!(webview_zoom_supported());
        assert!(ui_zoom_supported());
    }
}
