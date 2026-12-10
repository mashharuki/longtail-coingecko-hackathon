import { Cluster } from "lism-css/react";
import { LANGS, type Lang } from "../i18n/i18n.ts";
import { useI18n } from "../i18n/react.tsx";

const NAMES: Record<Lang, string> = { ja: "日本語", en: "English" };

export function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return (
    <Cluster g="5" role="group" aria-label={t("lang.label")}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          className="c--langButton"
          lang={l}
          aria-pressed={l === lang}
          onClick={() => setLang(l)}
        >
          {NAMES[l]}
        </button>
      ))}
    </Cluster>
  );
}
