/**
 * The pointer turn (leg w3-askoff, Ask with the model Off; mocks
 * `pointer-step`, `pointer-path`): "Closest match in your Paths:", then the
 * closest Step or Path as the proposal card's frame, its own goal quoted as
 * written and one button that opens it (the existing open_step / open_path
 * call), its source line, and at most two quiet "Also:" links.
 */
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { SourceLine } from "../../coach/blocks/CoachBlocks";
import type { BlockSource } from "../../coach/blocks/resolve";
import { pointerCall, type PointerItem } from "./askOff";
import { pressSource } from "./askSources";
import { noKeyRepeat, onePress, runAskCall } from "./askTools";

function cardLine(t: (key: string, values?: Record<string, unknown>) => string, p: PointerItem): string {
  return p.step !== undefined
    ? t("coachTools.choice.step", { path: p.pathTitle, step: p.step, title: p.stepTitle ?? "" })
    : t("coachTools.choice.path", { path: p.pathTitle });
}

export const AskPointerTurn = memo(function AskPointerTurn({ pointers }: { pointers: readonly PointerItem[] }) {
  const { t } = useTranslation();
  const first = pointers[0];
  if (!first) return null;
  const also = pointers.slice(1, 3);
  const words = cardLine(t, first);
  const open = t(first.step !== undefined ? "ask.card.pointer.openStep" : "ask.card.pointer.openPath");
  const source: BlockSource = first.step !== undefined ? { kind: "path", step: first.step, pathId: first.pathId } : { kind: "path", pathId: first.pathId };
  return (
    <div className="ask-tool ask-pointer" data-testid="ask-pointer" data-path={first.pathId} data-step={first.step ?? ""}>
      <p className="ask-also-lead">{t("ask.card.pointer.lead")}</p>
      <div className="ask-proposal">
        <p className="ask-proposal-line">{words}</p>
        <p className="ask-proposal-quote">{t("ask.card.path.quote", { text: first.quote })}</p>
        <div className="ask-proposal-actions">
          <button
            type="button"
            className="btn-tonal ask-tool-btn"
            aria-label={`${open}: ${words}`}
            onClick={onePress(() => runAskCall(pointerCall(first), words))}
            onKeyDown={noKeyRepeat}
            onKeyUp={noKeyRepeat}
            data-testid="ask-pointer-open"
          >
            {open}
          </button>
        </div>
      </div>
      <SourceLine source={source} onPress={(s, w) => pressSource(s, w)} />
      {also.length > 0 && (
        <div className="ask-also" data-testid="ask-pointer-also">
          <p className="ask-also-lead">{t("ask.card.pointer.also")}</p>
          {also.map((p) => {
            const label = cardLine(t, p);
            return (
              <button
                key={`${p.pathId}/${p.step ?? ""}`}
                type="button"
                className="ask-tool-quiet"
                onClick={onePress(() => runAskCall(pointerCall(p), label))}
                onKeyDown={noKeyRepeat}
                onKeyUp={noKeyRepeat}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
});
