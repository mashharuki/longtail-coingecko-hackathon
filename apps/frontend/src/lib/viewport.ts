/**
 * 画面キーボードが隠している高さ（px）。画面の下に固定した部品を、その分だけ持ち上げるのに使う。
 * ピンチで拡大しているときは、見える範囲が小さくなるだけでキーボードではないので 0 にする。
 */
export function keyboardInset(layoutHeight: number, vv: VisualViewportLike): number {
  if (vv.scale > 1.01) return 0;
  return Math.max(0, Math.round(layoutHeight - vv.height - vv.offsetTop));
}

export interface VisualViewportLike {
  height: number;
  offsetTop: number;
  scale: number;
}

/** `--kb`（キーボードの高さ）を最新に保つ。戻り値で止める。 */
export function watchKeyboardInset(): () => void {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const root = document.documentElement;
  const update = () => root.style.setProperty("--kb", `${keyboardInset(window.innerHeight, vv)}px`);
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  update();
  return () => {
    vv.removeEventListener("resize", update);
    vv.removeEventListener("scroll", update);
    root.style.removeProperty("--kb");
  };
}
