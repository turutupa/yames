import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { storeLoad } from "./ipc";
import { whenThemePainted } from "./themes";
import { IS_MOBILE } from "./platform";
import { applyStoredUiZoom } from "./settings/uiZoom";
import i18n from "./i18n";
import { MainWindow } from "./containers/main-window/MainWindow";
import { FloatingWidget } from "./containers/floating-widget/FloatingWidget";

function getWindowLabel(): string {
  // Tauri v2: window label is passed via URL search param or we detect by URL
  const params = new URLSearchParams(window.location.search);
  return params.get("window") || "main";
}

/** The longest the hidden window waits for its theme before it is shown anyway. */
const THEME_WAIT_MS = 1000;

export default function App() {
  const [windowLabel] = useState(getWindowLabel);

  useEffect(() => {
    // Signal Rust that the frontend is ready. app_ready() sets the
    // final window position and calls show(). Two things happen first, each
    // capped so a slow backend cannot hold the window back: the backend's
    // theme is painted (useMetronome, once the backend answers), so a fresh
    // install opens in Ember, not Mono then Ember (card #161, THEME_WAIT_MS);
    // and the main window puts the player's zoom back, so it never shows at
    // 100% and then jumps (`settings/uiZoom.ts`).
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      invoke("app_ready").catch(console.error);
    };
    const zoomed = !IS_MOBILE && windowLabel === "main" ? applyStoredUiZoom() : Promise.resolve();
    void Promise.all([whenThemePainted(), zoomed.catch(console.error)]).then(show);
    const late = window.setTimeout(show, THEME_WAIT_MS);
    return () => window.clearTimeout(late);
  }, []);

  useEffect(() => {
    // Apply the stored language preference once the settings store is ready.
    storeLoad<string>("language").then((l) => {
      if (l && i18n.hasResourceBundle(l, "translation")) i18n.changeLanguage(l);
    });
  }, []);

  useEffect(() => {
    // Prevent context menu in production
    if (!import.meta.env.DEV) {
      document.addEventListener("contextmenu", (e) => e.preventDefault());
    }
  }, []);

  // One fullscreen webview on a phone: there is no second window to be, and
  // no `?window=` to read. The flag is what keeps the widget out of the
  // mobile bundle entirely — see src/platform.ts.
  if (!IS_MOBILE && windowLabel === "floating") {
    return <FloatingWidget />;
  }

  return <MainWindow />;
}
