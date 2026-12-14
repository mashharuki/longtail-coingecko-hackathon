import { useI18n } from "../i18n/react.tsx";
import { TypedLines } from "./TypedLines.tsx";

export function WelcomeStage() {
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
        <a className="c--button" href="#discover">
          {t("browse.cta")} <span aria-hidden="true">›</span>
        </a>
      </section>
    </main>
  );
}
