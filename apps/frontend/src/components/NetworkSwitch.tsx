import { Cluster } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { NETWORKS } from "../lib/network.ts";
import { useNetwork } from "../network/react.tsx";

/** mainnet（本物の売却）とテストネット（devnet のテスト取引）の切り替え。 */
export function NetworkSwitch() {
  const { t } = useI18n();
  const { network, setNetwork } = useNetwork();
  return (
    <Cluster g="5" role="group" aria-label={t("network.label")}>
      {NETWORKS.map((n) => (
        <button
          key={n}
          type="button"
          className="c--langButton"
          aria-pressed={n === network}
          onClick={() => setNetwork(n)}
        >
          {t(`network.${n}`)}
        </button>
      ))}
    </Cluster>
  );
}
