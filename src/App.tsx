import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { storeLoad } from "./ipc";
import { whenThemePainted } from "./themes";
import { IS_MOBILE } from "./platform";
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
    // final window position and calls show(). The backend's theme is
    // painted first (by useMetronome, once the backend has answered), so the
    // window's first frame is in it: a fresh install opens in Ember, not in
    // Mono then Ember (card #161). One IPC round trip before the show, and
    // never more than THEME_WAIT_MS.
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      invoke("app_ready").catch(console.error);
    };
    void whenThemePainted().then(show);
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
