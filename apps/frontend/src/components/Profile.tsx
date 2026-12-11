import { Box, Flex, Lism, Stack, Text } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { formatEvidence } from "../lib/evidence.ts";
import type { Report } from "../lib/report.ts";

/** 性格の根拠になった数値。数値がどの CoinGecko の値か、source で辿れる。 */
export function Profile({ report }: { report: Report }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { personality, snapshot } = report;
  return (
    <Stack className="c--profile" g="20" p="25" bdrs="30" bgc="base">
      <Lism as="h2" fz="l" fw="bold">
        {t("profile.title")}
      </Lism>
      <Stack as="ul" g="20">
        {personality.evidence.map((e, index) => (
          <Stack as="li" key={e.trait} g="5">
            <Flex jc="between" ai="baseline" g="10">
              <Lism as="span" fw="bold">
                {t(`trait.${e.trait}.name`)}
              </Lism>
              <Lism as="span" className="c--profile_value">
                {formatEvidence(e, i18n)}
              </Lism>
            </Flex>
            <Box
              className="c--meter"
              role="meter"
              aria-label={t(`trait.${e.trait}.name`)}
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={Number(e.score.toFixed(2))}
              style={{ "--score": e.score, "--i": index }}
            />
            <Lism as="span" fz="xs" c="text-2">
              {t(`trait.${e.trait}.label`)}
            </Lism>
            <Lism as="code" fz="2xs" c="text-2" className="c--profile_source">
              {e.source}
            </Lism>
          </Stack>
        ))}
      </Stack>
      <Text as="p" fz="xs" c="text-2">
        {t("profile.fetched", { time: i18n.dateTime(snapshot.fetchedAt) })}
      </Text>
    </Stack>
  );
}
