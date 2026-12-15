import type { TokenSnapshot } from "core";
import { Cluster, Stack, Text } from "lism-css/react";
import { useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import type { Network } from "../lib/network.ts";
import { useSwapAvailable } from "../lib/useSwapAvailable.ts";
import type { BalanceState } from "../wallet/useBalance.ts";
import { BuyPanel } from "./BuyPanel.tsx";
import { RetreatPanel } from "./RetreatPanel.tsx";

type Mode = "buy" | "sell";

/**
 * プロフィールから、いつでも買える・売れる入口。買う／売るを切り替える（どちらも署名はウォレット）。
 * - fixture モード（サーバーに API キーが無い）：ボタンは出して、押せない。「デモでは無効」と伝える。
 * - devnet：Jupiter は mainnet のみなので、押せない。テストスワップは別のパネルにある。
 * 撤退の提案が出ているときは、売るから開く。
 */
export function TradePanel({
  snapshot,
  network,
  suggestRetreat,
  balance,
}: {
  snapshot: TokenSnapshot;
  network: Network;
  suggestRetreat: boolean;
  balance: BalanceState;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>(suggestRetreat ? "sell" : "buy");
  const swap = useSwapAvailable();

  const blocked =
    network !== "mainnet"
      ? t("trade.mainnetOnly")
      : swap === false
        ? t("trade.demoDisabled")
        : null;

  return (
    <Stack as="section" className="c--trade" aria-labelledby="trade-heading" g="10" p="20">
      <h2 id="trade-heading" className="c--trade_title">
        {suggestRetreat ? t("retreat.title") : t("trade.title")} · Mainnet
      </h2>
      <Cluster g="10" role="group" aria-label={t("trade.title")}>
        {(["buy", "sell"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={m === mode ? "c--button" : "c--button c--button--sub"}
            aria-pressed={m === mode}
            onClick={() => setMode(m)}
          >
            {t(m === "buy" ? "trade.buyTab" : "trade.sellTab")}
          </button>
        ))}
      </Cluster>
      {blocked ? (
        <Stack g="10">
          <Text as="p" fz="s" role="status">
            {blocked}
          </Text>
          <div>
            <button className="c--button" type="button" disabled>
              {t(mode === "buy" ? "trade.buyTab" : "trade.sellTab")}
            </button>
          </div>
        </Stack>
      ) : mode === "buy" ? (
        <BuyPanel snapshot={snapshot} balance={balance} />
      ) : (
        <RetreatPanel network="mainnet" snapshot={snapshot} balance={balance} />
      )}
    </Stack>
  );
}
