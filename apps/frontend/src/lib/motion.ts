/** OS の「視差効果を減らす」設定。true なら動きをやめ、静止した絵にする。 */
export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
