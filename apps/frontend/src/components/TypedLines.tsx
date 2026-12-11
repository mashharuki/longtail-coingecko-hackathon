import { Box, Stack, Text } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../lib/motion.ts";
import { revealedChars, totalChars, typedLines } from "../lib/typing.ts";

interface Props {
  lines: string[];
  /** この値が変わったときだけ、最初から打ち直す。言語の切り替えでは打ち直さない */
  animationKey: string;
}

/**
 * 台詞を1文字ずつ出す（ノベルゲームの文字送り）。クリックで全部出す。
 * まだ出ていない文字も見えない状態で置いて、行の折り返しと高さを最初から確定させる。
 * 読み上げには、打っている途中の文字ではなく、全文を渡す。
 */
export function TypedLines({ lines, animationKey }: Props) {
  const total = totalChars(lines);
  const totalRef = useRef(total);
  totalRef.current = total;
  const skipRef = useRef(false);
  const [count, setCount] = useState(Number.POSITIVE_INFINITY);

  // biome-ignore lint/correctness/useExhaustiveDependencies: animationKey が変わったときだけ打ち直す（文章そのものの変化では打ち直さない）
  useEffect(() => {
    if (prefersReducedMotion()) {
      setCount(Number.POSITIVE_INFINITY);
      return;
    }
    skipRef.current = false;
    setCount(0);
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const n = revealedChars(now - start);
      if (skipRef.current || n >= totalRef.current) {
        setCount(Number.POSITIVE_INFINITY);
        return;
      }
      setCount(n);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [animationKey]);

  const typed = typedLines(lines, count);
  return (
    // クリックで飛ばすのはポインタ向けの補助。全文は読み上げ用に常にあるので、キーボードの代替は要らない
    <Box
      className="c--typed"
      onClick={() => {
        skipRef.current = true;
        setCount(Number.POSITIVE_INFINITY);
      }}
    >
      <Stack g="10" aria-hidden="true">
        {typed.map((line, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 行の並びは固定で、同じ文章が重なることもあるため位置が識別子
          <Text key={i} as="p">
            {line.shown}
            <span className="c--typed_rest">{line.rest}</span>
          </Text>
        ))}
      </Stack>
      <div className="c--srOnly">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </Box>
  );
}
