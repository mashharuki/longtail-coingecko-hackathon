import { useEffect } from "react";

/** 見積もりの期限が来たら onExpire を呼ぶ。見積もりが無い、または差し替わったら、待つのをやめる。 */
export function useQuoteExpiry(quote: { expiresAt: number } | null, onExpire: () => void) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: onExpire は呼び出し側の set 関数だけを呼ぶので、毎回付け替えない
  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(onExpire, Math.max(0, quote.expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [quote]);
}
