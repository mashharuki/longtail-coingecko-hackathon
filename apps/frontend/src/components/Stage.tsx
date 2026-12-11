import { renderCharacterSvg } from "character";
import { Box, Stack, Text } from "lism-css/react";
import { type PointerEvent, useRef } from "react";
import { stageParams } from "../gl/params.ts";
import { useI18n } from "../i18n/react.tsx";
import { prefersReducedMotion } from "../lib/motion.ts";
import { type Report, toCharacterInput } from "../lib/report.ts";
import { StageBackdrop } from "./StageBackdrop.tsx";
import { TypedLines } from "./TypedLines.tsx";

interface Props {
  report: Report;
  lines: string[];
  /** 台詞を打ち直す合図。文章の言語が変わっただけでは変えない */
  animationKey: string;
  /** スカウトした瞬間の performance.now()。背景の光の輪の起点 */
  burstAt: number | null;
}

/** 中央の立ち絵と、下の台詞ウィンドウ（名前プレート付き）。背景は銘柄のデータで動く。 */
export function Stage({ report, lines, animationKey, burstAt }: Props) {
  const { t } = useI18n();
  const { personality, mood, snapshot } = report;
  const tiltRef = useRef<HTMLDivElement>(null);

  // ポインタの位置にあわせて、立ち絵をわずかに傾ける（タッチと「動きを減らす」では使わない）
  const tilt = (e: PointerEvent<HTMLElement>) => {
    const el = tiltRef.current;
    if (!el || e.pointerType === "touch" || prefersReducedMotion()) return;
    const r = e.currentTarget.getBoundingClientRect();
    el.style.setProperty("--px", String(((e.clientX - r.left) / r.width) * 2 - 1));
    el.style.setProperty("--py", String(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const untilt = () => {
    tiltRef.current?.style.setProperty("--px", "0");
    tiltRef.current?.style.setProperty("--py", "0");
  };

  return (
    <Stack
      className="c--stage"
      g="20"
      data-health={mood.health}
      onPointerMove={tilt}
      onPointerLeave={untilt}
    >
      <StageBackdrop params={stageParams(report)} burstAt={burstAt} />
      <div className="c--stage_tilt" ref={tiltRef}>
        <Box
          // 銘柄が変わるたびに作り直して、登場の動きをもう一度見せる
          key={snapshot.address}
          className="c--stage_chara"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前の renderCharacterSvg の出力だけ。入力は列挙値と数値で、アドレス（seed）はハッシュ化されるだけで SVG には入らない。読み上げ文は属性として無害化される
          dangerouslySetInnerHTML={{
            __html: renderCharacterSvg(toCharacterInput(report), t("character.alt")),
          }}
        />
      </div>
      <Box className="c--dialog" p="25" bdrs="30" aria-live="polite">
        <Text className="c--dialog_name" as="p" fw="bold" fz="s">
          {personality.name}（{personality.symbol}）
        </Text>
        <Box mt="10">
          <TypedLines lines={lines} animationKey={animationKey} />
        </Box>
      </Box>
    </Stack>
  );
}
