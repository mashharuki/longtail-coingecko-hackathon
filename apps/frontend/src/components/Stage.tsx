import { type CharacterInput, type Expression, renderCharacterSvg } from "character";
import { CATEGORIES, type Mood } from "core";
import { Box, Stack, Text } from "lism-css/react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import type { ReplayChoice } from "../lib/demo.ts";
import { prefersReducedMotion } from "../lib/motion.ts";
import { GLOW_ANCHOR } from "./PageBackdrop.tsx";
import { TypedLines } from "./TypedLines.tsx";

// 各シートは上段が通常、中段が不調・眠気、下段が返事の仕草。
const frames: Record<Expression, number> = {
  normal: 0,
  smile: 1,
  smug: 2,
  anxious: 3,
  teary: 4,
  sick: 4,
  sleepy: 5,
  shy: 6,
};

export function IdolPortrait({ portrait, label }: { portrait: CharacterInput; label: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    // biome-ignore lint/security/noDangerouslySetInnerHtml: 自前のSVG生成器でラベルをエスケープする。
    return <div dangerouslySetInnerHTML={{ __html: renderCharacterSvg(portrait, label) }} />;
  }
  // 分類のないトークンも、同じアドレスなら一覧・会話で同じ姿にする。
  const sheet =
    portrait.category === "other"
      ? CATEGORIES[portrait.hue % CATEGORIES.length]
      : portrait.category;
  const frame =
    portrait.pose === "wave" ? 8 : portrait.pose === "reach-out" ? 7 : frames[portrait.expression];
  return (
    <div className="c--idol" data-frame={frame}>
      <img
        src={`/idol-${sheet}.webp`}
        alt={label}
        onError={() => setFailed(true)}
        style={{
          left: `${-100 * (frame % 3)}%`,
          top: `${-100 * Math.floor(frame / 3)}%`,
          filter: `hue-rotate(${(portrait.hue - 180) / 15}deg)`,
        }}
      />
    </div>
  );
}

interface Props {
  character: CharacterInput;
  speaker: string;
  health?: Mood["health"];
  lines: string[];
  /** 台詞を打ち直す合図。文章の言語が変わっただけでは変えない */
  animationKey: string;
  reaction?: ReplayChoice;
  canCheer: boolean;
}

/** 中央の立ち絵と、下の台詞ウィンドウ（名前プレート付き）。背景はページ全体の WebGL。 */
export function Stage({
  character,
  speaker,
  health,
  lines,
  animationKey,
  reaction,
  canCheer,
}: Props) {
  const { t } = useI18n();
  const [cheering, setCheering] = useState(false);
  useEffect(() => {
    if (!cheering) return;
    const timer = setTimeout(() => setCheering(false), 2800);
    return () => clearTimeout(timer);
  }, [cheering]);
  const shy = character.traits.shy >= 0.6 && character.expression !== "shy";
  const portrait: CharacterInput = cheering
    ? { ...character, expression: shy ? "shy" : "smile", pose: shy ? "hand-over-heart" : "wave" }
    : character;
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
      data-health={health}
      onPointerMove={tilt}
      onPointerLeave={untilt}
    >
      <div className="c--stage_tilt" ref={tiltRef} {...{ [GLOW_ANCHOR]: "" }}>
        <Box
          // 銘柄が変わるたびに作り直して、登場の動きをもう一度見せる
          key={character.seed}
          className="c--stage_chara"
          data-reaction={reaction}
        >
          <IdolPortrait
            portrait={portrait}
            label={t(reaction ? `replay.gesture.${reaction}` : "character.alt")}
          />
        </Box>
        {cheering && (
          <p className="c--cheerReply" role="status">
            {t(shy ? "cheer.shy" : "cheer.happy")}
          </p>
        )}
      </div>
      <Box className="c--dialog" p="25" bdrs="30" aria-live="polite">
        <div className="c--speaker">
          <Text className="c--dialog_name" as="p" fw="bold" fz="s">
            {speaker}
          </Text>
          {canCheer && (
            <button
              type="button"
              className="c--cheer"
              disabled={cheering}
              onClick={() => setCheering(true)}
            >
              ♡ {t("cheer.send")}
            </button>
          )}
        </div>
        <Box mt="10">
          <TypedLines lines={lines} animationKey={animationKey} />
        </Box>
      </Box>
    </Stack>
  );
}
