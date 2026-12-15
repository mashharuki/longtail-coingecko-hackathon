import { Cluster, Stack, Text } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { useWallet } from "../wallet/react.tsx";

/** 使えるウォレットの一覧から、つなぐものを選ぶ。接続に失敗したら、そう伝える。 */
export function WalletPicker() {
  const { t } = useI18n();
  const { wallets, failed, connect } = useWallet();
  return (
    <Stack g="10">
      <Cluster g="10">
        {wallets.map((w) => (
          <button
            className="c--button c--button--sub"
            type="button"
            key={w.name}
            onClick={() => connect(w)}
          >
            {t("retreat.connect", { wallet: w.name })}
          </button>
        ))}
      </Cluster>
      {failed && (
        <Text as="p" fz="s" role="alert">
          {t("err.walletConnect")}
        </Text>
      )}
    </Stack>
  );
}
