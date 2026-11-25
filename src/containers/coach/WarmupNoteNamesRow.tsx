import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { saveWarmupNoteNames, useWarmupNoteNames } from "../../coach/warmupNoteNames";

export function WarmupNoteNamesRow() {
  const { t } = useTranslation();
  const { preference, status, saving } = useWarmupNoteNames();
  const [failed, setFailed] = useState(false);
  const id = useId();

  if (status === "loading") return null;
  const fixed = preference === "fixed-do";
  return (
    <section className="nb-section" aria-labelledby={id}>
      <h4 className="nb-h" id={id}>{t("notebook.warmupNames.title")}</h4>
      {status === "unavailable" ? (
        <p className="nb-empty" role="status">{t("notebook.warmupNames.unavailable")}</p>
      ) : (
        <>
          <p className="nb-text">{t(fixed ? "notebook.warmupNames.fixedDo" : "notebook.warmupNames.letters")}</p>
          <button
            type="button"
            className="nb-leave"
            disabled={saving}
            onClick={() => {
              setFailed(false);
              void saveWarmupNoteNames(fixed ? null : "fixed-do").catch(() => setFailed(true));
            }}
          >
            {t(fixed ? "notebook.warmupNames.forget" : "notebook.warmupNames.useFixedDo")}
          </button>
          {failed && <p className="nb-status" role="status">{t("notebook.warmupNames.notSaved")}</p>}
        </>
      )}
    </section>
  );
}
