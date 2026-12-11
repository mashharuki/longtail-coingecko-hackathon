import { toUiAmount } from "core";
import { Lism, Stack, Text } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import type { Balance } from "../lib/balance.ts";
import { useDismiss } from "../lib/useDismiss.ts";
import { useNetwork } from "../network/react.tsx";
import { useWallet } from "../wallet/react.tsx";
import type { BalanceState } from "../wallet/useBalance.ts";

const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** 見せるトークンの名前と小数桁。mainnet は推しのトークン、devnet は受け取り先の devUSDC。 */
export interface TokenView {
  symbol: string;
  decimals: number;
}

/**
 * ヘッダーのウォレット表示。つないでいなければ「ウォレットを接続」、つないでいれば名前・アドレス・SOL 残高。
 * 押すと、残高の詳細（推しのトークンの数量）と、更新・切断が出る。
 */
export function WalletChip({ token, state }: { token: TokenView | null; state: BalanceState }) {
  const { t, amount } = useI18n();
  const { network } = useNetwork();
  const { wallets, connected, supported, connecting, failed, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useDismiss(open, rootRef, () => setOpen(false));
  // つないだ／切れたときは、開いていた表示を閉じる（ウォレット側の切断でも、前の表示が残らないように）
  const isConnected = connected !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 接続の有無が変わったときだけ閉じる
  useEffect(() => setOpen(false), [isConnected]);

  const sol = (b: Balance | null) =>
    b ? amount(toUiAmount(b.lamports, 9), 3) : state.loading ? "…" : "?";

  if (!connected) {
    if (wallets.length === 0) {
      return (
        <Text as="p" fz="s" c="text-2" className="c--walletNote">
          {t("wallet.none")}
        </Text>
      );
    }
    const only = wallets.length === 1 ? wallets[0] : undefined;
    return (
      <div className="c--wallet" ref={rootRef}>
        <button
          className="c--button c--button--sub"
          type="button"
          aria-expanded={only ? undefined : open}
          disabled={connecting}
          onClick={() => (only ? void connect(only) : setOpen((o) => !o))}
        >
          {connecting ? t("wallet.connecting") : t("wallet.connect")}
        </button>
        {open && (
          <Stack className="c--walletPanel" g="10" p="15" bdrs="30">
            <Text as="p" fz="xs" c="text-2">
              {t("wallet.pick")}
            </Text>
            {wallets.map((w) => (
              <button
                className="c--button c--button--sub"
                type="button"
                key={w.name}
                onClick={() => {
                  setOpen(false);
                  void connect(w);
                }}
              >
                {w.name}
              </button>
            ))}
          </Stack>
        )}
        {failed && (
          <Text as="p" fz="xs" role="alert" className="c--walletNote">
            {t("err.walletConnect")}
          </Text>
        )}
      </div>
    );
  }

  const { wallet, account } = connected;
  const tokenAmount = state.balance?.token;
  return (
    <div className="c--wallet" ref={rootRef}>
      <button
        className="c--button c--button--sub"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {wallet.name} {shorten(account.address)} · {sol(state.balance)} SOL
      </button>
      {open && (
        <Stack className="c--walletPanel" g="10" p="15" bdrs="30" aria-live="polite">
          <Text as="p" fz="xs" c="text-2">
            {wallet.name} · {t(network === "devnet" ? "network.devnet" : "network.mainnet")}
          </Text>
          <Lism as="p" fz="s" className="c--walletAddress">
            {account.address}
          </Lism>
          {!supported && (
            <Text as="p" fz="s" role="alert">
              {t("wallet.unsupported", {
                network: t(network === "devnet" ? "network.devnet" : "network.mainnet"),
              })}
            </Text>
          )}
          <dl className="c--walletRows">
            <dt>SOL</dt>
            <dd>{sol(state.balance)}</dd>
            {token && (
              <>
                <dt>{token.symbol}</dt>
                <dd>
                  {state.balance
                    ? amount(
                        toUiAmount(
                          tokenAmount?.amount ?? 0n,
                          tokenAmount?.decimals ?? token.decimals,
                        ),
                        4,
                      )
                    : state.loading
                      ? "…"
                      : "?"}
                </dd>
              </>
            )}
          </dl>
          {state.failed && (
            <Text as="p" fz="s" role="alert">
              {t("wallet.balanceFailed")}
            </Text>
          )}
          <Lism className="c--walletActions">
            <button
              className="c--button c--button--sub"
              type="button"
              disabled={state.loading}
              onClick={state.refresh}
            >
              {t("wallet.refresh")}
            </button>
            <button
              className="c--button c--button--sub"
              type="button"
              onClick={() => {
                setOpen(false);
                void disconnect();
              }}
            >
              {t("wallet.disconnect")}
            </button>
          </Lism>
        </Stack>
      )}
    </div>
  );
}
