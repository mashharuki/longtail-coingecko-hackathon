import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { sellExecute, sellOrder } from "../lib/api.ts";
import { type AppError, errorKey } from "../lib/errors.ts";
import type { Report } from "../lib/report.ts";
import { runSell, SELL_USD, type SellResult, type SellStep } from "../lib/sell.ts";
import { connectWallet, signTransaction, solanaWallets, watchWallets } from "../lib/wallet.ts";

type Wallet = ReturnType<typeof solanaWallets>[number];
type Account = Awaited<ReturnType<typeof connectWallet>>;

const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** 不調のとき推しが出す撤退の提案。承認（ウォレットの署名）があるまで何も売らない。 */
export function RetreatPanel({ report, demo }: { report: Report; demo: boolean }) {
  const { t, usd } = useI18n();
  const { symbol, address } = report.snapshot;
  const [wallets, setWallets] = useState(solanaWallets);
  const [connected, setConnected] = useState<{ wallet: Wallet; account: Account } | null>(null);
  const [step, setStep] = useState<SellStep | null>(null);
  const [result, setResult] = useState<SellResult | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => watchWallets(() => setWallets(solanaWallets())), []);

  async function connect(wallet: Wallet) {
    setError(null);
    try {
      setConnected({ wallet, account: await connectWallet(wallet) });
    } catch {
      setError({ kind: "walletConnect" });
    }
  }

  async function approve() {
    if (!connected) return;
    setError(null);
    const { wallet, account } = connected;
    const res = await runSell(
      {
        order: sellOrder,
        execute: sellExecute,
        sign: (tx) => signTransaction(wallet, account, tx),
      },
      { address, taker: account.address, usd: SELL_USD },
      setStep,
    );
    setStep(null);
    if (res.ok) setResult(res);
    else setError(res.error);
  }

  return (
    <Stack className="c--retreat" g="15" p="25" bdrs="30">
      <Lism as="h2" fz="l" fw="bold">
        {t("retreat.title")}
      </Lism>
      <Text as="p">
        {t("retreat.body", { symbol, usd: usd(SELL_USD) })}
        {demo && ` ${t("retreat.demoNote")}`}
      </Text>

      {result?.ok ? (
        <Text as="p">
          {t("retreat.sold")}{" "}
          <a href={result.explorerUrl} target="_blank" rel="noopener noreferrer">
            {t("retreat.viewTx")}
          </a>
        </Text>
      ) : connected ? (
        <Cluster g="15">
          <Lism as="span" fz="s" c="text-2">
            {connected.wallet.name}（{shorten(connected.account.address)}）
          </Lism>
          <button className="c--button" type="button" disabled={step !== null} onClick={approve}>
            {t("retreat.approve")}
          </button>
        </Cluster>
      ) : wallets.length > 0 ? (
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
      ) : (
        <Text as="p" fz="s" c="text-2">
          {t("retreat.noWallet")}
        </Text>
      )}

      {step && (
        <Text as="p" fz="s" aria-live="polite">
          {t(`step.${step}`)}
        </Text>
      )}
      {error && (
        <Text as="p" fz="s" role="alert">
          {t(errorKey(error), { code: error.code ?? "" })}
        </Text>
      )}
    </Stack>
  );
}
