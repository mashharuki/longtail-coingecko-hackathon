export type ParsedDecimal =
  | { ok: true; text: string; raw: bigint }
  | { ok: false; reason: "empty" | "invalid" };

/**
 * 入力欄の文字を、10 進の文字列と最小単位の整数にする。number を通さないので丸め誤差が出ない。
 * 空・0・数字以外・小数桁が decimals を超えるものは受け付けない。
 */
export function parseDecimal(input: string, decimals: number): ParsedDecimal {
  const text = input.trim();
  if (text === "") return { ok: false, reason: "empty" };
  const m = text.match(/^(\d{1,20})(?:\.(\d{1,20}))?$/);
  if (!m || (m[2]?.length ?? 0) > decimals) return { ok: false, reason: "invalid" };
  const raw =
    BigInt(m[1] ?? "0") * 10n ** BigInt(decimals) +
    BigInt((m[2] ?? "").padEnd(decimals, "0") || "0");
  return raw > 0n ? { ok: true, text, raw } : { ok: false, reason: "invalid" };
}

/** 最小単位の整数を、小数の文字列に戻す（末尾の 0 は落とす）。入力欄に入れ直す用。 */
export function formatRaw(raw: bigint, decimals: number): string {
  const digits = raw.toString().padStart(decimals + 1, "0");
  if (decimals === 0) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? `.${fraction}` : "");
}
