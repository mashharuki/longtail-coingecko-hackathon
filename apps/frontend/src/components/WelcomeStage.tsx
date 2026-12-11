import type { CharacterInput } from "character";
import { Cluster, Stack } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { Stage } from "./Stage.tsx";

const guide: CharacterInput = {
  seed: "oshi-scout-guide",
  category: "other",
  hue: 262,
  traits: { shy: 0.2, selfish: 0, moody: 0.1, newborn: 0, popular: 0.8 },
  expression: "smile",
};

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
    <Stack as="main" className="c--welcome" jc="center" g="20">
      <Stage
        character={guide}
        speaker={t("welcome.speaker")}
        lines={[t("welcome.line")]}
        animationKey="welcome"
      />
      <Cluster jc="center" g="10">
        <button
          className="c--button"
          type="button"
          disabled={busy}
          onClick={() => onScout(sample.mint)}
        >
          {t("welcome.sample", { symbol: sample.symbol })}
        </button>
      </Cluster>
    </Stack>
  );
}
