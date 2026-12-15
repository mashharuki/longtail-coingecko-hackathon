import { toUiAmount } from "core";
import type { I18n } from "../i18n/i18n.ts";

export interface QuoteRow {
  label: string;
  value: string;
  strong?: boolean;
  warn?: boolean;
}

interface Side {
  raw: string;
  decimals: number;
  symbol: string;
}

/** 署名前の確認に出す行（買う・売る共通）。分からない項目は「不明」と出す。 */
export function quoteRows(
  { t, amount, pct }: Pick<I18n, "t" | "amount" | "pct">,
  q: {
    payLabel: string;
    pay: Side;
    receive: Side;
    minReceiveRaw: string | null;
    priceImpactPct: number | null;
    slippageBps: number | null;
    impactHigh: boolean;
  },
): QuoteRow[] {
  const show = ({ raw, decimals, symbol }: Side) =>
    `${amount(toUiAmount(BigInt(raw), decimals), 6)} ${symbol}`;
  return [
    { label: q.payLabel, value: show(q.pay) },
    { label: t("buy.receiving"), value: `≈ ${show(q.receive)}`, strong: true },
    {
      label: t("buy.minReceive"),
      value:
        q.minReceiveRaw && /^\d+$/.test(q.minReceiveRaw)
          ? show({ ...q.receive, raw: q.minReceiveRaw })
          : t("buy.unknown"),
    },
    {
      label: t("buy.impact"),
      value: q.priceImpactPct === null ? t("buy.unknown") : pct(q.priceImpactPct),
      warn: q.impactHigh,
    },
    {
      label: t("buy.slippage"),
      value: q.slippageBps === null ? t("buy.unknown") : pct(q.slippageBps / 100),
    },
  ];
}
