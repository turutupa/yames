import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { brainTierLabelKey } from "../../coach/brainTiers";
import { gbDoneText, gbText } from "../../coach/brainDisk";
import {
  cancelCoachModelDownload,
  cancelCoachRouterDownload,
  chooseCoachModel,
  pauseCoachModelDownload,
  pauseCoachRouterDownload,
  retryCoachModel,
  startCoachModelDownload,
  startCoachRouterDownload,
  useCoachModel,
} from "../../hooks/useCoachModel";
import { getCoachModelSnapshot } from "../../hooks/coachLoader";
import type { CoachModelRow, CoachModelSnapshot } from "../../hooks/coachLoader";
import type { BrainTier, ModelTier } from "../../types";
import {
  ROUTER_MODEL_NAME,
  routerLangNames,
  routerRow,
  routerRowFromLoader,
  routerRowShown,
  useRouterRowFeed,
  type RouterActions,
  type RouterDownload,
  type RouterRow,
} from "./CoachModelSelectorRouter";
import "../../styles/coach-model.css";

/**
 * The router's presses, through the loader (leg c3d3b): choosing it (or
 * Retry after a failed load, when it is the choice), its download.
 */
const LOADER_ROUTER_ACTIONS: RouterActions = {
  choose: () => {
    const r = getCoachModelSnapshot().router;
    if (r?.chosen && r.state === "failed") retryCoachModel();
    else chooseCoachModel("router");
  },
  download: () => void startCoachRouterDownload(),
  pause: () => void pauseCoachRouterDownload(),
  discard: () => void cancelCoachRouterDownload(),
};

/**
 * The model selector (owner, 2026-11-20): at the foot of the right-hand
 * coach panel, a small button naming the choice and its state, opening a
 * menu of Off and the two local models, each with its own truth. A model
 * that is not downloaded shows its size and a Download button in its row.
 *
 * Self-contained: it takes no prop from the panel it sits in, so the Ask
 * dock (leg c2a1) mounts the same component at its own foot. The menu opens
 * upward and stays inside the nearest `[data-coach-model-bounds]` ancestor
 * (the panel), or the window when there is none, and below the panel's
 * `[data-coach-model-ceiling]` (its head) when it marks one.
 *
 * Nothing here downloads, loads or unloads by itself: every one of those
 * is a press, and goes through `hooks/coachLoader.ts`.
 */

/** Sizes as people read them: decimal gigabytes, one place. */
const gb = gbText;
const gbOf = gbDoneText;

/** The machine's memory, in the round number its owner knows it by. */
function memoryGb(mb: number, lng: string): string {
  return `${new Intl.NumberFormat(lng, { maximumFractionDigits: 0 }).format(mb / 1024)} GB`;
}

function percent(fraction: number, lng: string): string {
  return new Intl.NumberFormat(lng, { style: "percent", maximumFractionDigits: 0 }).format(
    Math.min(1, Math.max(0, fraction)),
  );
}

/**
 * Whether the system says this connection is metered. Unknown is no.
 *
 * Only the webview can say, and only some can: Chromium's
 * `navigator.connection` (WebView2 on Windows, Android's WebView) reports
 * `saveData`, and `type` where the OS gives it (Android); WebKit (macOS,
 * Linux) has no such API at all. Where it cannot say, nothing is shown.
 */
export function onMeteredConnection(): boolean {
  const c = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection;
  return !!c && (c.type === "cellular" || c.saveData === true);
}

/** One line saying what a row's state is (its download aside). */
export function rowStateText(row: CoachModelRow, t: TFunction, failure: string | null, lng = "en"): string {
  // While it downloads, that is its state; the progress line has the number.
  if (row.download?.phase === "running") {
    return row.download.stage === "checking" ? t("coachModel.state.checking") : t("coachModel.state.downloading");
  }
  switch (row.state) {
    case "notOnThisDevice":
      return t(`coachModel.why.${row.why ?? "phone"}`);
    case "notDownloaded":
      if (row.why === "update") return t("coachModel.state.update");
      if (row.why === "unplaced") return t("coachModel.state.unplaced");
      if (row.space?.state === "short") {
        return t("coachModel.state.noRoom", { need: gb(row.space.needBytes, lng), free: gb(row.space.freeBytes, lng) });
      }
      return t("coachModel.state.notDownloaded");
    case "failed":
      return failure ? t("coachModel.state.failedWhy", { reason: failure }) : t("coachModel.state.failed");
    default:
      return t(`coachModel.state.${row.state}`);
  }
}

/** The router's row: one line saying what its state is (its download aside). */
export function routerStateText(row: RouterRow, t: TFunction, failure: string | null, lng = "en"): string {
  if (row.download?.phase === "running") {
    return row.download.stage === "checking" ? t("coachModel.state.checking") : t("coachModel.state.downloading");
  }
  switch (row.state) {
    case "notOnThisDevice":
      return t(`coachModel.why.${row.why ?? "phone"}`);
    case "notDownloaded":
      if (row.space?.state === "short") {
        return t("coachModel.state.noRoom", { need: gb(row.space.needBytes, lng), free: gb(row.space.freeBytes, lng) });
      }
      return t("coachModel.state.notDownloaded");
    case "failed":
      return failure ? t("coachModel.state.failedWhy", { reason: failure }) : t("coachModel.state.failed");
    case "waiting":
      // Chosen in a language it does not work in, it is not loaded at all
      // (the loader waits for one of its languages), so "Loads when the app
      // is idle" would be untrue (review c3d3j finding 3).
      if (!row.langsHere) return t("coachModel.router.notLoadedHere");
      return t("coachModel.state.waiting");
    default:
      return t(`coachModel.state.${row.state}`);
  }
}

/** What the router does, and which languages it understands, said in the row. */
export function routerAboutLines(row: RouterRow, t: TFunction, lng: string): string[] {
  const langs = routerLangNames(lng);
  const langLine = row.langsHere
    ? t("coachModel.router.langs", { langs })
    : row.chosen
      ? t("coachModel.router.langsNotHereChosen", { langs })
      : t("coachModel.router.langsNotHere", { langs });
  return [t("coachModel.router.what"), langLine];
}

/** What the button says when the router is the choice. */
function routerButtonState(row: RouterRow, t: TFunction, lng: string): string {
  const d = row.download;
  if (d?.phase === "running" && d.stage === "checking") return t("coachModel.short.checking");
  if (d?.phase === "running") {
    return d.fraction !== null
      ? t("coachModel.short.downloading", { percent: percent(d.fraction, lng) })
      : t("coachModel.short.downloadingNoPercent");
  }
  // Chosen in a language it does not work in: whatever its state, Ask does not use it here (review c3d3bu L4).
  if (!row.langsHere) return t("coachModel.short.notUsedHere");
  return t(`coachModel.short.${row.state === "onDisk" ? "waiting" : row.state}`);
}

/** What the button says about the choice. */
function buttonState(snap: CoachModelSnapshot, t: TFunction, lng: string): string {
  const d = snap.download;
  if (d?.phase === "running" && d.stage === "checking") return t("coachModel.short.checking");
  if (d?.phase === "running") {
    return d.fraction !== null
      ? t("coachModel.short.downloading", { percent: percent(d.fraction, lng) })
      : t("coachModel.short.downloadingNoPercent");
  }
  return t(`coachModel.short.${snap.state}`);
}

function selectable(row: CoachModelRow): boolean {
  return row.state !== "notDownloaded" && row.state !== "notOnThisDevice";
}

/**
 * `placement`: "up" (the default) at a panel's foot; "down" in the phone
 * sheet's head (leg c2a1), where the foot is under the keyboard. Down, the
 * menu takes the room under the button inside the same bounds.
 *
 * `labelled`: the desktop Ask dock's foot says what the chip is, "Coach model:
 * Off", and shows Off's ring (w3-polish ask-model-chip). A bare "Off" there
 * read as the coach being off. The phone sheet's head keeps the bare chip.
 */
export function CoachModelSelector({
  placement = "up",
  labelled = false,
}: { placement?: "up" | "down"; labelled?: boolean } = {}) {
  const { t, i18n } = useTranslation();
  const lng = i18n.language;
  const snap = useCoachModel();
  // The router's row (leg c3d3bu): null, and nothing of it drawn, unless the
  // loader feeds one, which it does only when Rust says the router is offered.
  // The loader's row (leg c3d3b) wins; the feed is the test seam.
  const routerFeed = useRouterRowFeed();
  const loaderRouter = snap.router;
  const routerAny = loaderRouter
    ? routerRowFromLoader(loaderRouter, lng)
    : routerFeed
      ? routerRow(routerFeed.input, lng)
      : null;
  // Not offered in this language and nothing of it here: no row, as before it was offered.
  const router = routerAny && routerRowShown(routerAny) ? routerAny : null;
  const routerActions: RouterActions | null = loaderRouter ? LOADER_ROUTER_ACTIONS : (routerFeed?.actions ?? null);
  const routerFailure = loaderRouter ? loaderRouter.failure : (routerFeed?.input.failure ?? null);
  const routerChosen = !!router?.chosen;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // A Download pressed on a metered connection, or with little room to
  // spare: the row asks first, and says which.
  const [confirm, setConfirm] = useState<{ tier: ModelTier | "router"; metered: boolean; tight: boolean } | null>(null);
  const confirmTier = confirm?.tier ?? null;
  const [maxHeight, setMaxHeight] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusRouter = useRef(false);
  const menuId = useId();

  const choiceName = router && routerChosen ? t("coachModel.router.name") : t(brainTierLabelKey(snap.choice));
  const stateText = router && routerChosen ? routerButtonState(router, t, lng) : buttonState(snap, t, lng);
  const buttonLabel = t("coachModel.button", { choice: choiceName, state: stateText });

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[data-mi]") ?? []);

  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    setConfirm(null);
    if (refocus) buttonRef.current?.focus();
  }, []);

  // Upward, inside the panel: as tall as the room above the button allows.
  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const top = wrap.getBoundingClientRect().top;
    const panel = wrap.closest("[data-coach-model-bounds]");
    if (placement === "down") {
      const floor = Math.min(panel?.getBoundingClientRect().bottom ?? window.innerHeight, window.innerHeight);
      setMaxHeight(Math.max(96, floor - wrap.getBoundingClientRect().bottom - 14));
      return;
    }
    // The panel may name a ceiling (its head, where its own controls are):
    // the menu stops under it rather than covering them.
    const ceilingEl = panel?.querySelector("[data-coach-model-ceiling]");
    const ceiling = Math.max(
      ceilingEl?.getBoundingClientRect().bottom ?? panel?.getBoundingClientRect().top ?? 0,
      0,
    );
    setMaxHeight(Math.max(96, top - ceiling - 14));
  }, [placement]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, measure]);

  // Focus follows the active item while the menu is open.
  useEffect(() => {
    if (!open) return;
    const list = items();
    // The router chosen: its own item, wherever the stock rows' presses put
    // it (a Resume and a Cancel, a confirm pair: review c3d3bu L5).
    if (focusRouter.current) {
      focusRouter.current = false;
      const at = list.findIndex((el) => el.dataset.tier === "router");
      if (at >= 0 && at !== active) {
        setActive(at);
        return;
      }
    }
    const i = Math.min(active, list.length - 1);
    list[i]?.focus();
  });

  // A press anywhere else closes it, without taking focus anywhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current?.contains(e.target as Node)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open, close]);

  const openMenu = () => {
    focusRouter.current = routerChosen;
    const at = routerChosen
      ? 1 + snap.rows.length
      : snap.choice === "off"
        ? 0
        : 1 + snap.rows.findIndex((r) => r.tier === snap.choice);
    setActive(Math.max(0, at));
    setOpen(true);
  };

  const pick = (tier: BrainTier) => {
    // With the router chosen the stock choice reads "off": Off is still a pick then.
    if (tier !== snap.choice || routerChosen) chooseCoachModel(tier);
    close(true);
  };

  const pickRow = (row: CoachModelRow) => {
    if (!selectable(row)) return;
    if (row.state === "failed" && row.tier === snap.choice) {
      retryCoachModel();
      close(true);
      return;
    }
    pick(row.tier);
  };

  const download = (row: CoachModelRow, confirmed: boolean) => {
    const metered = onMeteredConnection();
    const tight = row.space?.state === "tight";
    if (!confirmed && (metered || tight)) {
      setConfirm({ tier: row.tier, metered, tight });
      return;
    }
    setConfirm(null);
    startCoachModelDownload(row.tier);
  };

  // The router's presses go to the loader's feed; nothing here calls Rust.
  const pickRouter = (row: RouterRow) => {
    if (!row.selectable) return;
    if (!row.chosen || row.state === "failed") routerActions?.choose();
    close(true);
  };

  const downloadRouter = (row: RouterRow, confirmed: boolean) => {
    const metered = onMeteredConnection();
    const tight = row.space?.state === "tight";
    if (!confirmed && (metered || tight)) {
      setConfirm({ tier: "router", metered, tight });
      return;
    }
    setConfirm(null);
    routerActions?.download();
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const count = items().length;
    const last = count - 1;
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.key === "ArrowDown") {
      handled();
      setActive((i) => (i >= last ? 0 : i + 1));
    } else if (e.key === "ArrowUp") {
      handled();
      setActive((i) => (i <= 0 ? last : i - 1));
    } else if (e.key === "Home") {
      handled();
      setActive(0);
    } else if (e.key === "End") {
      handled();
      setActive(last);
    } else if (e.key === "Enter" || e.key === " ") {
      handled();
      items()[active]?.click();
    } else if (e.key === "Escape") {
      handled();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  };

  const onButtonKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      openMenu();
    } else if (e.key === "Enter" || e.key === " ") {
      // The button's own click; kept from the app's hotkeys (Space plays).
      e.stopPropagation();
    }
  };

  // Every focusable item, in order, takes its index from this counter.
  let n = 0;
  const item = (props: {
    role: "menuitem" | "menuitemradio";
    checked?: boolean;
    disabled?: boolean;
    label?: string;
    /** What the press does, for a pointer that rests on it. */
    hint?: string;
    className: string;
    onPress: () => void;
    children: ReactNode;
    tier?: string;
  }) => {
    const i = n++;
    return (
      <div
        data-mi=""
        data-tier={props.tier}
        role={props.role}
        aria-checked={props.role === "menuitemradio" ? !!props.checked : undefined}
        aria-disabled={props.disabled || undefined}
        aria-label={props.label}
        title={props.hint}
        tabIndex={i === active ? 0 : -1}
        className={props.className}
        onClick={() => {
          setActive(i);
          if (!props.disabled) props.onPress();
        }}
        onMouseMove={() => {
          if (active !== i) setActive(i);
        }}
      >
        {props.children}
      </div>
    );
  };

  const rowView = (row: CoachModelRow) => {
    const entry = t("coachModel.entry", {
      tier: t(brainTierLabelKey(row.tier)),
      model: row.name,
      size: gb(row.sizeBytes, lng),
    });
    const selected = row.tier === snap.choice;
    const d = row.download;
    const running = d?.phase === "running";
    // A paused or failed download belongs to a row still without its model.
    const showDownload = running || (!!d && row.state === "notDownloaded");
    const text = (
      <span className="coach-model-text">
        <span className="coach-model-title">{entry}</span>
        <span className="coach-model-detail">
          <span className="coach-model-mark" data-state={row.state} aria-hidden="true" />
          {rowStateText(row, t, selected ? snap.failure : null, lng)}
        </span>
        {row.lowMemory && row.state !== "notOnThisDevice" && (
          <span className="coach-model-warn">{t("coachModel.state.lowMemory")}</span>
        )}
      </span>
    );

    if (selectable(row) || row.state === "notOnThisDevice") {
      return (
        <div className="coach-model-row" key={row.tier} data-state={row.state}>
          {item({
            role: "menuitemradio",
            checked: selected,
            disabled: row.state === "notOnThisDevice",
            className: "coach-model-option",
            onPress: () => pickRow(row),
            tier: row.tier,
            children: (
              <>
                <span className="coach-model-check" aria-hidden="true">{selected ? "✓" : ""}</span>
                {text}
              </>
            ),
          })}
          {showDownload && running && downloadLine(row)}
        </div>
      );
    }

    // Not downloaded: the row is text, and its actions are the items.
    const actions: ReactNode[] = [];
    // Cancel stops the download and removes its bytes: offered beside Pause
    // while it runs, and beside Resume once paused.
    const cancelItem = () =>
      item({
        role: "menuitem",
        className: "coach-model-action coach-model-action-quiet",
        label: `${t("coachModel.download.cancel")}: ${entry}`,
        hint: t("coachModel.download.cancelHint"),
        onPress: () => {
          setConfirm(null);
          cancelCoachModelDownload(row.tier);
        },
        children: t("coachModel.download.cancel"),
      });
    if (confirmTier === row.tier && !running) {
      actions.push(
        item({
          role: "menuitem",
          className: "coach-model-action btn-tonal",
          label: `${t("coachModel.download.anyway")}: ${entry}`,
          onPress: () => download(row, true),
          children: t("coachModel.download.anyway"),
        }),
        item({
          role: "menuitem",
          className: "coach-model-action coach-model-action-quiet",
          onPress: () => setConfirm(null),
          children: t("coachModel.download.notNow"),
        }),
      );
    } else if (running) {
      actions.push(
        item({
          role: "menuitem",
          className: "coach-model-action coach-model-action-quiet",
          label: `${t("coachModel.download.pause")}: ${entry}`,
          hint: t("coachModel.download.pauseHint"),
          onPress: () => pauseCoachModelDownload(),
          children: t("coachModel.download.pause"),
        }),
      );
      // The voices step comes after the weights are adopted: nothing of the
      // model is left to cancel there.
      if (d?.stage !== "voices") actions.push(cancelItem());
    } else {
      if (row.canDownload) {
        const word =
          d?.phase === "paused"
            ? t("coachModel.download.resume")
            : d?.phase === "failed"
              ? t("coachModel.download.retry")
              : t("coachModel.download.start");
        actions.push(
          item({
            role: "menuitem",
            className: "coach-model-action btn-tonal",
            label: `${word}: ${entry}`,
            onPress: () => download(row, false),
            children: word,
          }),
        );
      }
      if (d?.phase === "paused") actions.push(cancelItem());
    }

    return (
      <div className="coach-model-row" key={row.tier} data-state={row.state}>
        <div className="coach-model-option coach-model-option-static">
          <span className="coach-model-check" aria-hidden="true" />
          {actions.length === 0
            ? item({
                // Nothing to press: still reachable, and says why.
                role: "menuitem",
                disabled: true,
                className: "coach-model-static-item",
                tier: row.tier,
                onPress: () => {},
                children: text,
              })
            : <span className="coach-model-text-wrap" data-tier={row.tier}>{text}</span>}
          {actions.length > 0 && <span className="coach-model-actions">{actions}</span>}
        </div>
        {confirm?.tier === row.tier && !running && (
          <p className="coach-model-note" role="note">
            {[
              confirm.metered ? t("coachModel.download.meteredWarn", { size: gb(row.sizeBytes, lng) }) : null,
              confirm.tight && row.space
                ? t("coachModel.download.spaceWarn", {
                    need: gb(row.space.needBytes, lng),
                    free: gb(row.space.freeBytes, lng),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
        {showDownload && downloadLine(row)}
      </div>
    );
  };

  /**
   * The router's row (leg c3d3bu), drawn as a stock row is, plus two lines:
   * what it does (it writes nothing) and which languages it understands.
   * Outside those languages it cannot be chosen or downloaded, unless it is
   * already the choice; then it stays chosen and says Ask works from its rules.
   */
  const routerRowView = (row: RouterRow) => {
    const entry = t("coachModel.entry", {
      tier: t("coachModel.router.name"),
      model: ROUTER_MODEL_NAME,
      size: gb(row.sizeBytes, lng),
    });
    const d = row.download;
    const running = d?.phase === "running";
    const showDownload = running || (!!d && row.state === "notDownloaded");
    const about = routerAboutLines(row, t, lng);
    const text = (
      <span className="coach-model-text">
        <span className="coach-model-title">{entry}</span>
        <span className="coach-model-detail">
          <span className="coach-model-mark" data-state={row.state} aria-hidden="true" />
          {routerStateText(row, t, row.state === "failed" ? routerFailure : null, lng)}
        </span>
        <span className="coach-model-about">{about[0]}</span>
        <span className="coach-model-about" data-router-langs={row.langsHere ? "here" : "not-here"}>{about[1]}</span>
      </span>
    );

    if (row.state !== "notDownloaded") {
      return (
        <div className="coach-model-row" key="router" data-state={row.state} data-router="">
          {item({
            role: "menuitemradio",
            checked: row.chosen,
            disabled: !row.selectable,
            className: "coach-model-option",
            onPress: () => pickRouter(row),
            tier: "router",
            children: (
              <>
                <span className="coach-model-check" aria-hidden="true">{row.chosen ? "✓" : ""}</span>
                {text}
              </>
            ),
          })}
        </div>
      );
    }

    const actions: ReactNode[] = [];
    const cancelItem = () =>
      item({
        role: "menuitem",
        className: "coach-model-action coach-model-action-quiet",
        label: `${t("coachModel.download.cancel")}: ${entry}`,
        hint: t("coachModel.download.cancelHint"),
        onPress: () => {
          setConfirm(null);
          routerActions?.discard();
        },
        children: t("coachModel.download.cancel"),
      });
    if (confirmTier === "router" && !running) {
      actions.push(
        item({
          role: "menuitem",
          className: "coach-model-action btn-tonal",
          label: `${t("coachModel.download.anyway")}: ${entry}`,
          onPress: () => downloadRouter(row, true),
          children: t("coachModel.download.anyway"),
        }),
        item({
          role: "menuitem",
          className: "coach-model-action coach-model-action-quiet",
          onPress: () => setConfirm(null),
          children: t("coachModel.download.notNow"),
        }),
      );
    } else if (running) {
      actions.push(
        item({
          role: "menuitem",
          className: "coach-model-action coach-model-action-quiet",
          label: `${t("coachModel.download.pause")}: ${entry}`,
          hint: t("coachModel.download.pauseHint"),
          onPress: () => routerActions?.pause(),
          children: t("coachModel.download.pause"),
        }),
        cancelItem(),
      );
    } else {
      if (row.canDownload) {
        const word =
          d?.phase === "paused"
            ? t("coachModel.download.resume")
            : d?.phase === "failed"
              ? t("coachModel.download.retry")
              : t("coachModel.download.start");
        actions.push(
          item({
            role: "menuitem",
            className: "coach-model-action btn-tonal",
            label: `${word}: ${entry}`,
            onPress: () => downloadRouter(row, false),
            children: word,
          }),
        );
      }
      if (d?.phase === "paused") actions.push(cancelItem());
    }

    return (
      <div className="coach-model-row" key="router" data-state={row.state} data-router="">
        <div className="coach-model-option coach-model-option-static">
          <span className="coach-model-check" aria-hidden="true" />
          {actions.length === 0
            ? item({
                role: "menuitem",
                disabled: true,
                className: "coach-model-static-item",
                tier: "router",
                onPress: () => {},
                children: text,
              })
            : <span className="coach-model-text-wrap" data-tier="router">{text}</span>}
          {actions.length > 0 && <span className="coach-model-actions">{actions}</span>}
        </div>
        {confirm?.tier === "router" && !running && (
          <p className="coach-model-note" role="note">
            {[
              confirm.metered ? t("coachModel.download.meteredWarn", { size: gb(row.sizeBytes, lng) }) : null,
              confirm.tight && row.space
                ? t("coachModel.download.spaceWarn", {
                    need: gb(row.space.needBytes, lng),
                    free: gb(row.space.freeBytes, lng),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
        {showDownload && downloadLine(row)}
      </div>
    );
  };

  /** Progress, the voices step after the weights, a pause, a failure. */
  const downloadLine = (row: Pick<CoachModelRow, "space"> & { download: RouterDownload | null }) => {
    const d = row.download;
    if (!d) return null;
    // "1.2 of 2.5 GB" where Rust has said how many bytes; else a percentage.
    const bytes =
      d.downloadedBytes != null && d.totalBytes
        ? { done: gbOf(d.downloadedBytes, d.totalBytes, lng), total: gb(d.totalBytes, lng) }
        : null;
    let words: string;
    if (d.phase === "running") {
      words =
        d.stage === "voices"
          ? t("coachModel.download.voices")
          : d.stage === "checking"
            ? t("coachModel.download.checking", { percent: percent(d.fraction ?? 0, lng) })
            : bytes
              ? t("coachModel.download.runningBytes", bytes)
              : d.fraction !== null
                ? t("coachModel.download.running", { percent: percent(d.fraction, lng) })
                : t("coachModel.download.runningNoPercent");
    } else if (d.phase === "paused") {
      words = bytes
        ? t("coachModel.download.pausedBytes", bytes)
        : d.fraction !== null
          ? t("coachModel.download.paused", { percent: percent(d.fraction, lng) })
          : t("coachModel.download.pausedNoPercent");
    } else if (d.phase === "cancelled") {
      words = t("coachModel.download.cancelled");
    } else if (d.code === "checksum") {
      words = t("coachModel.download.checksumFailed");
    } else if (d.code === "space" && row.space) {
      words = t("coachModel.download.noRoom", {
        need: gb(row.space.needBytes, lng),
        free: gb(row.space.freeBytes, lng),
      });
    } else {
      words = d.error
        ? t("coachModel.download.failed", { reason: d.error })
        : t("coachModel.download.failedNoReason");
    }
    const indeterminate = d.phase === "running" && (d.fraction === null || d.stage === "voices");
    return (
      <div className="coach-model-progress" data-phase={d.phase} data-stage={d.stage}>
        {d.phase !== "failed" && d.phase !== "cancelled" && (
          <span
            className="coach-model-bar"
            role="progressbar"
            aria-label={words}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={indeterminate || d.fraction === null ? undefined : Math.round(d.fraction * 100)}
            data-indeterminate={indeterminate || undefined}
          >
            <span
              className="coach-model-bar-fill"
              style={indeterminate ? undefined : { width: `${Math.round((d.fraction ?? 0) * 100)}%` }}
            />
          </span>
        )}
        <span className="coach-model-progress-words" aria-live="polite">{words}</span>
      </div>
    );
  };

  const memoryLine =
    snap.residentBytes !== null
      ? snap.systemMemoryMb
        ? t("coachModel.memory", {
            used: gb(snap.residentBytes, lng),
            total: memoryGb(snap.systemMemoryMb, lng),
          })
        : t("coachModel.memoryUnknown", { used: gb(snap.residentBytes, lng) })
      : null;

  // With the router chosen only its own download spins the mark: a stock one
  // running beside it is not what the text names (review c3d3bu L6).
  const running = router && routerChosen ? router.download?.phase === "running" : snap.download?.phase === "running";
  // With the router chosen, the button names its state; otherwise today's.
  const buttonDataState: string = router && routerChosen ? router.state : snap.state;
  // Chosen in a language it does not work in: the mark reads as Off does, as
  // the text says "not used in this language" (review c3d3bu L4).
  const markState = running ? "downloading" : router && routerChosen && !router.langsHere ? "off" : buttonDataState;
  const offChecked = snap.choice === "off" && !routerChosen;

  return (
    <div className="coach-model" ref={wrapRef} data-placement={placement}>
      <button
        ref={buttonRef}
        type="button"
        className="coach-model-button"
        data-state={buttonDataState}
        data-labelled={labelled || undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={buttonLabel}
        title={buttonLabel}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={onButtonKey}
      >
        <span className="coach-model-mark" data-state={markState} aria-hidden="true" />
        <span className="coach-model-button-name">
          {labelled ? (
            <Trans
              i18nKey="coachModel.chip"
              values={{ label: t("coachModel.label"), choice: choiceName }}
              components={{ k: <span className="coach-model-button-key" /> }}
            />
          ) : (
            choiceName
          )}
        </span>
        {/* "Off off" says one thing twice: the word only when it adds one. */}
        {(buttonDataState !== "off" || running) && (
          <span className="coach-model-button-state" aria-hidden="true">{stateText}</span>
        )}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className="coach-model-menu"
          role="menu"
          aria-labelledby={`${menuId}-label`}
          style={maxHeight !== null ? { maxHeight } : { visibility: "hidden" }}
          onKeyDown={onMenuKey}
        >
          <div className="coach-model-head" id={`${menuId}-label`}>
            {t("coachModel.label")}
          </div>
          <div className="coach-model-row" data-state="off">
            {item({
              role: "menuitemradio",
              checked: offChecked,
              className: "coach-model-option",
              onPress: () => pick("off"),
              tier: "off",
              children: (
                <>
                  <span className="coach-model-check" aria-hidden="true">{offChecked ? "✓" : ""}</span>
                  <span className="coach-model-text">
                    <span className="coach-model-title">{t("common.off")}</span>
                    <span className="coach-model-detail">{t("coachModel.offHint")}</span>
                  </span>
                </>
              ),
            })}
          </div>
          {snap.rows.map(rowView)}
          {router && routerRowView(router)}
          {/* Cloud: `snap.cloud` is a typed place, always null, and draws nothing. */}
          {memoryLine && <div className="coach-model-foot">{memoryLine}</div>}
        </div>
      )}
    </div>
  );
}
