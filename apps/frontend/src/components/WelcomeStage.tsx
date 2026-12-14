import { useI18n } from "../i18n/react.tsx";
import { TypedLines } from "./TypedLines.tsx";

const sample = {
  symbol: "PINO",
  mint: "6d9fD5SxvN4DAG4SHQD8pebm8TM6XeSbYezPDjdapump",
};

export function WelcomeStage({
  busy,
  onScout,
}: {
  busy: boolean;
  onScout: (query: string) => void;
}) {
  const { t } = useI18n();
  return (
    <main className="c--welcome">
      <div className="c--guide" data-glow-anchor="">
        <img src="/scout-idol.webp" alt={t("welcome.speaker")} fetchPriority="high" />
      </div>
      <section className="c--invitation">
        <h2>
          {t("welcome.title")}
          <br />
          <em>{t("welcome.highlight")}</em>
        </h2>
        <div className="c--dialog">
          <span className="c--dialog_name">{t("welcome.speaker")}</span>
          <TypedLines lines={[t("welcome.line")]} animationKey="welcome" />
        </div>
        <button
          className="c--button"
          type="button"
          disabled={busy}
          onClick={() => onScout(sample.mint)}
        >
          {t(busy ? "welcome.searching" : "welcome.sample", { symbol: sample.symbol })}
          <span aria-hidden="true"> ›</span>
        </button>
      </section>
    </main>
  );
}
