import { renderCharacterSvg } from "character";
import { Box, Stack, Text } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { type Report, toCharacterInput } from "../lib/report.ts";

interface Props {
  report: Report;
  lines: string[];
}

/** 中央の立ち絵と、下の台詞ウィンドウ（名前プレート付き）。 */
export function Stage({ report, lines }: Props) {
  const { t } = useI18n();
  const { personality, mood } = report;
  return (
    <Stack className="c--stage" g="20" data-health={mood.health}>
      <Box
        className="c--stage_chara"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の renderCharacterSvg の出力だけ。入力は列挙値と数値で、アドレス（seed）はハッシュ化されるだけで SVG には入らない。読み上げ文は属性として無害化される
        dangerouslySetInnerHTML={{
          __html: renderCharacterSvg(toCharacterInput(report), t("character.alt")),
        }}
      />
      <Box className="c--dialog" p="25" bdrs="30" aria-live="polite">
        <Text className="c--dialog_name" as="p" fw="bold" fz="s">
          {personality.name}（{personality.symbol}）
        </Text>
        <Stack g="10" mt="10">
          {lines.map((line) => (
            <Text key={line} as="p">
              {line}
            </Text>
          ))}
        </Stack>
      </Box>
    </Stack>
  );
}
