import { useEffect, useRef, useState } from "react";
import { approach, burstProgress, type StageParams } from "../gl/params.ts";
import { createRenderer } from "../gl/renderer.ts";
import { prefersReducedMotion } from "../lib/motion.ts";

interface Props {
  params: StageParams;
  /** スカウトした瞬間の performance.now()。光の輪の起点 */
  burstAt: number | null;
}

/** 光と光の輪の中心にする要素。立ち絵に付ける。無ければ画面の中央あたり */
export const GLOW_ANCHOR = "data-glow-anchor";

/**
 * ページ全体の背景の WebGL。色・きらめき・動きは銘柄のデータから決まる（gl/params.ts）。
 * 銘柄や体調が変わっても、値はなめらかに移る。
 * WebGL が使えなければ何も描かず、後ろの CSS のグラデーションがそのまま見える。
 * 「動きを減らす」設定のときは、動かさずに1枚だけ描く。
 */
export function PageBackdrop(props: Props) {
  // GPU がコンテキストを奪ったら、canvas ごと作り直す
  const [generation, setGeneration] = useState(0);
  return <GlCanvas key={generation} {...props} onRestore={() => setGeneration((g) => g + 1)} />;
}

function GlCanvas({ params, burstAt, onRestore }: Props & { onRestore: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paramsRef = useRef(params);
  const burstRef = useRef(burstAt);
  const restoreRef = useRef(onRestore);
  const redrawRef = useRef<() => void>(() => {});
  paramsRef.current = params;
  burstRef.current = burstAt;
  restoreRef.current = onRestore;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = createRenderer(canvas);
    if (!renderer) {
      canvas.style.display = "none";
      return;
    }
    const reduced = prefersReducedMotion();
    const start = performance.now();
    let last = start;
    let current = paramsRef.current;
    let anchor: Element | null = null;
    let frame = 0;
    let running = false;
    let onScreen = true;

    const center = (): [number, number] => {
      if (!anchor?.isConnected) anchor = document.querySelector(`[${GLOW_ANCHOR}]`);
      if (!anchor) return [0.5, 0.55];
      const r = anchor.getBoundingClientRect();
      return [
        (r.left + r.width / 2) / Math.max(1, canvas.clientWidth),
        1 - (r.top + r.height * 0.45) / Math.max(1, canvas.clientHeight),
      ];
    };

    const draw = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      current = reduced ? paramsRef.current : approach(current, paramsRef.current, dt);
      // 画面全体なので、解像度は等倍の 1.25 倍まで（背景はやわらかい絵なので十分）
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      renderer.render(
        reduced ? 2 : (now - start) / 1000,
        current,
        reduced ? 0 : burstProgress(now, burstRef.current),
        center(),
      );
    };
    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    // 見えていない間（別のタブ）は回さない
    const update = () => {
      const shouldRun = !reduced && onScreen && !document.hidden;
      if (shouldRun && !running) {
        last = performance.now();
        running = true;
        frame = requestAnimationFrame(loop);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    };

    redrawRef.current = draw;
    draw();
    update();

    const resize = new ResizeObserver(draw);
    resize.observe(canvas);
    document.addEventListener("visibilitychange", update);
    const onLost = (e: Event) => {
      e.preventDefault();
      onScreen = false;
      update();
    };
    const onRestored = () => restoreRef.current();
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      document.removeEventListener("visibilitychange", update);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      redrawRef.current = () => {};
      renderer.dispose();
    };
  }, []);

  // 動かさない設定のときは、データが変わったときだけ描き直す
  // biome-ignore lint/correctness/useExhaustiveDependencies: params と burstAt の変化を合図に描き直すため
  useEffect(() => {
    redrawRef.current();
  }, [params, burstAt]);

  return (
    <div className="c--pageGl" aria-hidden="true">
      <canvas ref={canvasRef} className="c--pageGl_canvas" />
    </div>
  );
}
