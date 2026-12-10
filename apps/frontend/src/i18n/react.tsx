import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { createI18n, detectLang, type I18n, type Lang } from "./i18n.ts";

const KEY = "oshi-scout:lang";

interface Value extends I18n {
  setLang: (lang: Lang) => void;
}

const Ctx = createContext<Value | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() =>
    detectLang(localStorage.getItem(KEY), navigator.languages ?? [navigator.language]),
  );
  const value = useMemo<Value>(() => ({ ...createI18n(lang), setLang }), [lang]);

  useEffect(() => {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang;
    document.title = value.t("app.title");
  }, [lang, value]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n must be used inside I18nProvider");
  return v;
}
