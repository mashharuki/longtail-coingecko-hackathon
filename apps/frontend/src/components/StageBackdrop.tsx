import { useEffect, useRef, useState } from "react";
import { burstProgress, type StageParams } from "../gl/params.ts";
import { createRenderer } from "../gl/renderer.ts";
import { prefersReducedMotion } from "../lib/motion.ts";

interface Props {
  params: StageParams;
  /** スカウトした瞬間の performance.now()。光の輪の起点 */
  burstAt: number | null;
}

/**
 * 立ち絵の後ろの WebGL の背景。色・きらめき・動きは銘柄のデータから決まる（gl/params.ts）。
 * WebGL が使えなければ何も描かず、後ろの CSS のグラデーションがそのまま見える。
 * 「動きを減らす」設定のときは、動かさずに1枚だけ描く。
 */
export function StageBackdrop(props: Props) {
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
    let frame = 0;
    let running = false;
    let onScreen = true;

    const draw = () => {
      const now = performance.now();
      // 重くしないため、解像度は等倍の 1.5 倍まで
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      renderer.render(
        reduced ? 2 : (now - start) / 1000,
        paramsRef.current,
        reduced ? 0 : burstProgress(now, burstRef.current),
      );
    };
    const loop = () => {
      draw();
      frame = requestAnimationFrame(loop);
    };
    // 見えていない間（別のタブ、画面の外）は回さない
    const update = () => {
      const shouldRun = !reduced && onScreen && !document.hidden;
      if (shouldRun && !running) {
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

    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      update();
    });
    intersection.observe(canvas);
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
      intersection.disconnect();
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
    <div className="c--stage_gl" aria-hidden="true">
      <canvas ref={canvasRef} className="c--stage_glCanvas" />
    </div>
  );
}
