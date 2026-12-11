/** 台詞を1文字ずつ出す。日本語も英語もこの速さで読みやすい。 */
export const CHARS_PER_SEC = 40;

export function revealedChars(elapsedMs: number, perSec = CHARS_PER_SEC): number {
  return Math.max(0, Math.floor((elapsedMs / 1000) * perSec));
}

export interface TypedLine {
  /** もう出た部分 */
  shown: string;
  /** まだ出ていない部分。見えないまま場所だけ取って、行の折り返しと高さが変わらないようにする */
  rest: string;
}

/** 全行を通しの文字数で数え、`count` 文字目まで出た状態にする。`Infinity` で全部。 */
export function typedLines(lines: readonly string[], count: number): TypedLine[] {
  let left = count;
  return lines.map((line) => {
    const chars = [...line];
    const n = Math.min(chars.length, Math.max(0, left));
    left -= chars.length;
    return { shown: chars.slice(0, n).join(""), rest: chars.slice(n).join("") };
  });
}

export const totalChars = (lines: readonly string[]): number =>
  lines.reduce((n, line) => n + [...line].length, 0);
