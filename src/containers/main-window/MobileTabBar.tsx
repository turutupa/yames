import { useTranslation } from "react-i18next";
import type { MainView } from "./MainHeader";
import { isLearnTab, type AppTab } from "./hooks/useTabRouting";
import { LEARN, ProgressDot } from "./Rail";

interface MobileTabBarProps {
  view: MainView;
  setView: (v: MainView) => void;
  /** Where Settings returns you to, exactly as the rail's own button does. */
  prevTab: { current: AppTab };
}

/**
 * The phone's navigation: the four screens along the bottom, where a thumb is.
 *
 * It replaces the 252px rail, which on a 360px screen was 68px of icons with
 * no labels and an expand button that slid a drawer over 70% of the app
 * (`plans/tasks/mobile/M03-GAPS.md`, ranked #1). Those 68px come back to every
 * screen, which is most of what was wrong with the meter row and all of what
 * was wrong with the subdivision buttons.
 *
 * The rail is not restyled into this. It stays exactly as it is for desktop —
 * this is a separate component chosen by `IS_MOBILE` in `MainWindow`, so
 * nothing here can reach a desktop pixel, and the rail's tests keep testing
 * the rail.
 *
 * Six buttons, in two groups. The four on the left are destinations and behave
 * like tabs: one is current, pressing one goes there. The two on the right are
 * not places — the library opens a sheet over whatever you are on, and Zen is
 * a mode of the screen you are already looking at — so a hairline separates
 * them and neither ever carries `aria-current`.
 *
 * **The revamp (M7, the MVP).** The destinations are the rail's own places
 * now — Today, Paths, Progress, Tools — and Settings. The five tools live
 * behind Tools, exactly as they do under the rail's Tools group, and the
 * Tools tab stays lit while one of them is open.
 *
 * **Five tabs, always (w3-polish2 item 7).** The library and Zen used to join
 * the bar while a tool was open, which squeezed it and moved Settings about
 * 90px left inside every tool: thumb memory missed and hit Progress. They live
 * at the top of the header's "⋯" menu on a tool now (`MainHeader`), and this
 * bar never changes shape.
 */

const settingsIcon = (
  <>
    <line x1="4" y1="8" x2="20" y2="8" />
    <line x1="4" y1="16" x2="20" y2="16" />
    <circle cx="10" cy="8" r="2.4" />
    <circle cx="15" cy="16" r="2.4" />
  </>
);

/**
 * The places, then Settings. The places are the rail's own list (`LEARN` in
 * Rail.tsx), so a phone and a desktop can never disagree about what they are
 * called or drawn as. The label is the full name: all four are one short word
 * in every locale the learning side is translated into.
 */
const TABS = [
  ...LEARN.map((place) => ({ id: place.id, labelKey: place.labelKey, fullLabelKey: place.labelKey, icon: place.icon })),
  { id: "settings" as const, labelKey: "mobileTabs.settings", fullLabelKey: "tooltip.settings", icon: settingsIcon },
];

/** Which tab a screen belongs to: a tool is under Tools, a Session under Today. */
function tabFor(view: MainView): string {
  if (view === "settings") return "settings";
  if (view === "session") return "today";
  if (isLearnTab(view)) return view;
  return "tools";
}

function Glyph({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function MobileTabBar({
  view,
  setView,
  prevTab,
}: MobileTabBarProps) {
  const { t } = useTranslation();
  const current = tabFor(view);

  return (
    // The rail's own name, deliberately: this bar carries the rail's places,
    // so a second string saying the same thing in fifteen languages would only
    // be a second thing to keep in step.
    <nav className="mobile-tabs" aria-label={t("rail.label")}>
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`mobile-tab ${current === tab.id ? "active" : ""}`}
          data-tab={tab.id}
          aria-label={t(tab.fullLabelKey)}
          aria-current={current === tab.id ? "page" : undefined}
          onClick={() => {
            if (tab.id === "settings") {
              // Settings is an overlay, not a fifth place: pressing it again
              // puts you back where you were, exactly as the rail does.
              if (view === "settings") return setView(prevTab.current);
              prevTab.current = view;
              return setView("settings");
            }
            setView(tab.id as MainView);
          }}
        >
          <Glyph>{tab.icon}</Glyph>
          <span className="mobile-tab-label">{t(tab.labelKey)}</span>
          {tab.id === "progress" && <ProgressDot view={view} />}
        </button>
      ))}
    </nav>
  );
}
