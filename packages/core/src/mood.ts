import { z } from "zod";
import type { Personality } from "./personality.ts";
import type { TokenSnapshot } from "./snapshot.ts";

export const EXPRESSIONS = [
  "normal",
  "smile",
  "shy",
  "smug",
  "anxious",
  "teary",
  "sleepy",
  "sick",
] as const;
export const expressionSchema = z.enum(EXPRESSIONS);
export type Expression = z.infer<typeof expressionSchema>;

export const ALERT_KINDS = ["liquidity_drain", "heavy_selling"] as const;

export const alertSchema = z.object({
  kind: z.enum(ALERT_KINDS),
  severity: z.enum(["warning", "critical"]),
  /** 画面に出す根拠。数値つき */
  message: z.string(),
});
export type Alert = z.infer<typeof alertSchema>;

export const moodSchema = z.object({
  expression: expressionSchema,
  health: z.enum(["ok", "warning", "critical"]),
  alerts: z.array(alertSchema),
  /** true なら推しが撤退を提案する（実行はユーザーが承認したときだけ） */
  suggestRetreat: z.boolean(),
});
export type Mood = z.infer<typeof moodSchema>;

/** 不調の判定。実データで調整する（P2）。 */
export const ALERT_THRESHOLDS = {
  /** 前回比の流動性の減少率：30% で warning、50% で critical */
  liquidityDropWarn: 0.3,
  liquidityDropCritical: 0.5,
  /** 直近1時間の売り比率：65% かつ下落で warning、80% かつ 1時間 -10% 以下で critical */
  sellShareWarn: 0.65,
  sellShareCritical: 0.8,
  dropCritical1hPct: -10,
  /** 売り比率を見る最低の約定回数（少なすぎると偏りが出るだけ） */
  minTrades: 30,
} as const;

const pctText = (x: number) => `${Math.round(x * 100)}%`;

export function detectAlerts(prev: TokenSnapshot | null, curr: TokenSnapshot): Alert[] {
  const T = ALERT_THRESHOLDS;
  const alerts: Alert[] = [];

  if (prev?.liquidityUsd && curr.liquidityUsd !== null) {
    const drop = 1 - curr.liquidityUsd / prev.liquidityUsd;
    if (drop >= T.liquidityDropWarn) {
      alerts.push({
        kind: "liquidity_drain",
        severity: drop >= T.liquidityDropCritical ? "critical" : "warning",
        message: `流動性が前回から${pctText(drop)}減りました（$${Math.round(prev.liquidityUsd).toLocaleString("en-US")} → $${Math.round(curr.liquidityUsd).toLocaleString("en-US")}）`,
      });
    }
  }

  const trades = curr.trades1h;
  const h1 = curr.priceChange.h1;
  if (trades && trades.buys + trades.sells >= T.minTrades && h1 !== null && h1 < 0) {
    const sellShare = trades.sells / (trades.buys + trades.sells);
    if (sellShare >= T.sellShareWarn) {
      alerts.push({
        kind: "heavy_selling",
        severity:
          sellShare >= T.sellShareCritical && h1 <= T.dropCritical1hPct ? "critical" : "warning",
        message: `直近1時間の約定の${pctText(sellShare)}が売りで、価格は${h1}%動きました（売り${trades.sells}件 / 買い${trades.buys}件）`,
      });
    }
  }
  return alerts;
}

/** 前回の TokenSnapshot（なければ null）と今回を比べて、いまの機嫌を決める。 */
export function computeMood(
  personality: Personality,
  prev: TokenSnapshot | null,
  curr: TokenSnapshot,
): Mood {
  const alerts = detectAlerts(prev, curr);
  const critical = alerts.some((a) => a.severity === "critical");
  const health = critical ? "critical" : alerts.length > 0 ? "warning" : "ok";

  return {
    expression: pickExpression(personality, curr, health, alerts),
    health,
    alerts,
    suggestRetreat: critical,
  };
}

function pickExpression(
  p: Personality,
  s: TokenSnapshot,
  health: Mood["health"],
  alerts: Alert[],
): Expression {
  if (health === "critical")
    return alerts.some((a) => a.kind === "liquidity_drain") ? "sick" : "teary";
  if (health === "warning") return "anxious";

  const h24 = s.priceChange.h24;
  if (h24 !== null && h24 >= 50) return "smug";
  if (h24 !== null && h24 >= 10) return "smile";
  if (p.traits.popular < 0.15) return "sleepy";
  if (p.traits.shy >= 0.7) return "shy";
  return "normal";
}
