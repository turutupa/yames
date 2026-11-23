/**
 * The router's row in the model selector (leg c3d3bu): its state as a pure
 * function of what Rust says (`ModelStatus.router`, the capabilities, the
 * download's events) and what the loader knows (chosen, a load in flight, an
 * unload pending, a failed load), and the feed the selector reads it from.
 *
 * The router is a small model trained for one job: it picks Ask's tool or
 * card from what was typed. It writes nothing; with it chosen, tips, notes
 * and reports stay rule-made (`modelMay`). Its row exists only when Rust says
 * it is offered (`ModelStatus.router` present, Rust's `ROUTER_OFFERED`), and
 * only in its languages unless something of it is here (`routerRowShown`).
 *
 * The selector reads the loader's snapshot (`useCoachModel().router`, leg
 * c3d3b: it owns the choice, the load, the unload and the download) through
 * `routerRowFromLoader`; this file never calls Rust. The feed
 * (`setRouterRowFeed`) is the test seam: the shot harness and the tests offer
 * the row through it, and the loader's row wins whenever there is one.
 */
import { useSyncExternalStore } from "react";
import type { CoachCapabilities, RouterStatus } from "../../ipc";
import type { CoachModelDownload, CoachModelSpace, CoachRouterSnapshot } from "../../hooks/coachLoader";
import { downloadSpace } from "../../hooks/coachLoader";
import { routerLangOn, routerLangs } from "../../coach/ask/routerModel";
import { IS_MOBILE } from "../../platform";

/** What it is, never translated (as the stock rows' "Qwen3 4B"). */
export const ROUTER_MODEL_NAME = "Qwen3 1.7B";

export type RouterRowState =
  | "notOnThisDevice"
  | "notDownloaded"
  | "onDisk"
  | "waiting"
  | "loading"
  | "warming"
  | "ready"
  | "unloading"
  | "failed";

/** The router's download, as a stock row's (`CoachModelDownload`) without the tier. */
export type RouterDownload = Omit<CoachModelDownload, "tier">;

/** Everything the row is decided from. */
export type RouterRowInput = {
  /** `ModelStatus.router`: null or absent = not offered, no row. */
  status: RouterStatus | null | undefined;
  /** `ModelStatus.freeBytes`. */
  freeBytes?: number | null;
  /** The player's choice is the router. */
  chosen: boolean;
  /** The loader: `loadCoachModel("router")` in flight. */
  loading?: boolean;
  /** The loader: an unload (Off, another pick, Remove) pending with the router resident. */
  unloading?: boolean;
  /** The loader: the router's last load failed, and why when Rust said. */
  failed?: boolean;
  failure?: string | null;
  /** The capabilities Rust last reported. */
  caps?: (Pick<CoachCapabilities, "modelResident"> & Partial<Pick<CoachCapabilities, "loading" | "modelRole" | "routerCold">>) | null;
  /** The router's own download (running, paused, failed, cancelled), from its events. */
  download?: RouterDownload | null;
  /** Another download (a stock tier's) is running: one at a time. */
  otherDownloadRunning?: boolean;
  /** A build that cannot run a model, or a phone. */
  noModelHere?: "phone" | "noLlm" | null;
};

/** What the row draws. */
export type RouterRow = {
  state: RouterRowState;
  why: "phone" | "noLlm" | null;
  /** On disk when it is there, else what the download weighs. */
  sizeBytes: number;
  download: RouterDownload | null;
  space: CoachModelSpace | null;
  /** Download (or Resume, or Try again) may be offered now. */
  canDownload: boolean;
  /** The app's language is one the router understands (`ROUTER_LANGS`). */
  langsHere: boolean;
  /** Pressing the row chooses it (or retries a failed load). */
  selectable: boolean;
  chosen: boolean;
};

/**
 * The row, or null when the router is not offered. Order matters: an unload
 * first (Rust may hold it for up to 5 s), then the file, then residency.
 * Resident with its warm-up owed or running reads "warming", never "ready".
 */
export function routerRow(input: RouterRowInput, lang: string, langs: readonly string[] = routerLangs()): RouterRow | null {
  const status = input.status;
  if (!status) return null;
  const onDisk = status.onDisk;
  const partial = onDisk ? 0 : Math.max(0, status.partialBytes);
  const kept: RouterDownload | null =
    partial > 0
      ? {
          phase: "paused",
          stage: "brain",
          fraction: status.downloadBytes > 0 ? Math.min(1, partial / status.downloadBytes) : null,
          downloadedBytes: partial,
          totalBytes: status.downloadBytes,
          error: null,
          code: null,
        }
      : null;
  const download = input.download ?? kept;
  const space = onDisk ? null : downloadSpace(Math.max(0, status.downloadBytes - partial), input.freeBytes);
  const langsHere = routerLangOn(lang, langs);
  const caps = input.caps;
  const routerResident = !!caps?.modelResident && caps.modelRole === "router";

  let state: RouterRowState;
  let why: RouterRow["why"] = null;
  if (input.noModelHere) {
    state = "notOnThisDevice";
    why = input.noModelHere;
  } else if (input.unloading) state = "unloading";
  else if (!onDisk) state = "notDownloaded";
  else if (routerResident && !input.loading) state = caps?.routerCold || caps?.loading ? "warming" : "ready";
  else if (input.loading) state = "loading";
  else if (input.failed) state = "failed";
  else state = input.chosen ? "waiting" : "onDisk";

  const canDownload =
    state === "notDownloaded" &&
    langsHere &&
    download?.phase !== "running" &&
    !input.otherDownloadRunning &&
    space?.state !== "short";
  const selectable =
    state !== "notDownloaded" && state !== "notOnThisDevice" && state !== "unloading" && (langsHere || input.chosen);

  return {
    state,
    why,
    sizeBytes: onDisk ? status.sizeBytes || status.downloadBytes : status.downloadBytes,
    download,
    space,
    canDownload,
    langsHere,
    selectable,
    chosen: input.chosen,
  };
}

/**
 * The row from the loader's own snapshot (`useCoachModel().router`, leg
 * c3d3b): the loader decides the state; this adds the languages, which
 * decide whether Download and choosing are offered here at all.
 */
export function routerRowFromLoader(r: CoachRouterSnapshot, lang: string, langs: readonly string[] = routerLangs()): RouterRow {
  const langsHere = routerLangOn(lang, langs);
  const d = r.download;
  const download: RouterDownload | null = d
    ? {
        phase: d.phase,
        stage: d.stage === "checking" ? "checking" : "brain",
        fraction: d.fraction,
        downloadedBytes: d.downloadedBytes,
        totalBytes: d.totalBytes,
        error: d.error,
        code: d.code ?? null,
      }
    : null;
  return {
    state: r.state,
    why: r.state === "notOnThisDevice" ? (IS_MOBILE ? "phone" : "noLlm") : null,
    sizeBytes: r.status.onDisk ? r.status.sizeBytes || r.status.downloadBytes : r.status.downloadBytes,
    download,
    space: r.space,
    canDownload: r.canDownload && langsHere,
    langsHere,
    selectable:
      r.state !== "notDownloaded" && r.state !== "notOnThisDevice" && r.state !== "unloading" && (langsHere || r.chosen),
    chosen: r.chosen,
  };
}

/**
 * Whether the selector draws the row at all. In a language the router is not
 * offered in (English only since the owner's word of 2026-11-22 23:35), the
 * selector is what it was before the router was offered: no row, unless
 * something of it is already here (chosen, on disk, a kept or running
 * download), which then stays in sight with the line saying it is not used
 * in this language.
 */
export function routerRowShown(row: RouterRow): boolean {
  if (row.langsHere || row.chosen) return true;
  if (row.state !== "notDownloaded" && row.state !== "notOnThisDevice") return true;
  const phase = row.download?.phase;
  return phase === "running" || phase === "paused";
}

/** The presses the row offers; the loader does each (none of them is this file's). */
export type RouterActions = {
  /** Choose the router (or Retry a failed load when it is the choice). */
  choose: () => void;
  /** Start or resume its download. */
  download: () => void;
  /** Stop and keep the bytes. */
  pause: () => void;
  /** Stop and remove the bytes, running or paused. */
  discard: () => void;
};

export type RouterRowFeed = { input: RouterRowInput; actions: RouterActions };

let feed: RouterRowFeed | null = null;
const listeners = new Set<() => void>();

/** The loader's (or the shot harness's) one way in. Null: no router row. */
export function setRouterRowFeed(next: RouterRowFeed | null): void {
  feed = next;
  for (const l of [...listeners]) l();
}

export function getRouterRowFeed(): RouterRowFeed | null {
  return feed;
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The feed, for the selector. */
export function useRouterRowFeed(): RouterRowFeed | null {
  return useSyncExternalStore(subscribe, getRouterRowFeed, getRouterRowFeed);
}

/** Display names for the router's languages: "zh-CN" reads as Simplified Chinese. */
export function routerLangNames(lang: string, langs: readonly string[] = routerLangs()): string {
  const names = langs.map((code) => {
    const shown = code === "zh-CN" ? "zh-Hans" : code === "zh-TW" ? "zh-Hant" : code;
    try {
      return new Intl.DisplayNames([lang], { type: "language" }).of(shown) ?? code;
    } catch {
      return code;
    }
  });
  const ListFormat = (Intl as unknown as {
    ListFormat?: new (lang: string, o: { style: string; type: string }) => { format(xs: readonly string[]): string };
  }).ListFormat;
  try {
    if (ListFormat) return new ListFormat(lang, { style: "long", type: "conjunction" }).format(names);
  } catch {
    // Fall through.
  }
  return names.join(", ");
}
