import { Box, Flex, Lism, Stack, Text } from "lism-css/react";
import type { Report } from "../lib/report.ts";

const TRAIT_NAMES = {
  shy: "人見知り",
  selfish: "わがまま",
  moody: "情緒不安定",
  newborn: "生まれたて",
  popular: "人気者",
} as const;

/** 性格の根拠になった数値。数値がどの CoinGecko の値か、source で辿れる。 */
export function Profile({ report }: { report: Report }) {
  const { personality, snapshot } = report;
  return (
    <Stack className="c--profile" g="20" p="25" bdrs="30" bgc="base">
      <Lism as="h2" fz="l" fw="bold">
        プロフィール
      </Lism>
      <Stack as="ul" g="20">
        {personality.evidence.map((e) => (
          <Stack as="li" key={e.trait} g="5">
            <Flex jc="between" ai="baseline" g="10">
              <Lism as="span" fw="bold">
                {TRAIT_NAMES[e.trait]}
              </Lism>
              <Lism as="span" className="c--profile_value">
                {e.display ?? "データなし"}
              </Lism>
            </Flex>
            <Box
              className="c--meter"
              role="meter"
              aria-label={TRAIT_NAMES[e.trait]}
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={Number(e.score.toFixed(2))}
              style={{ "--score": e.score }}
            />
            <Lism as="span" fz="xs" c="text-2">
              {e.label}
            </Lism>
            <Lism as="code" fz="2xs" c="text-2" className="c--profile_source">
              {e.source}
            </Lism>
          </Stack>
        ))}
      </Stack>
      <Text as="p" fz="xs" c="text-2">
        取得 {new Date(snapshot.fetchedAt).toLocaleString("ja-JP")}
      </Text>
    </Stack>
  );
}
