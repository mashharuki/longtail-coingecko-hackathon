import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useState } from "react";
import { sellExecute, sellOrder } from "../lib/api.ts";
import type { Report } from "../lib/report.ts";
import { runSell, SELL_USD, type SellResult, type SellStep } from "../lib/sell.ts";
import { connectWallet, signTransaction, solanaWallets, watchWallets } from "../lib/wallet.ts";

type Wallet = ReturnType<typeof solanaWallets>[number];
type Account = Awaited<ReturnType<typeof connectWallet>>;

const STEP_TEXT: Record<SellStep, string> = {
  ordering: "取引を作っています",
  signing: "ウォレットで内容を確認して、署名してください",
  executing: "売却を実行しています",
};

const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** 不調のとき推しが出す撤退の提案。承認（ウォレットの署名）があるまで何も売らない。 */
export function RetreatPanel({ report, demo }: { report: Report; demo: boolean }) {
  const { symbol, address } = report.snapshot;
  const [wallets, setWallets] = useState(solanaWallets);
  const [connected, setConnected] = useState<{ wallet: Wallet; account: Account } | null>(null);
  const [step, setStep] = useState<SellStep | null>(null);
  const [result, setResult] = useState<SellResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => watchWallets(() => setWallets(solanaWallets())), []);

  async function connect(wallet: Wallet) {
    setError(null);
    try {
      setConnected({ wallet, account: await connectWallet(wallet) });
    } catch {
      setError("ウォレットに接続できませんでした");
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
    else setError(res.message);
  }

  return (
    <Stack className="c--retreat" g="15" p="25" bdrs="30">
      <Lism as="h2" fz="l" fw="bold">
        撤退の提案
      </Lism>
      <Text as="p">
        {symbol} を約 ${SELL_USD} 分、USDC に替えて手放します。Solana mainnet での実際の取引です。
        {demo && "いま見えている不調はデモの再生データですが、売却は本物です。"}
      </Text>

      {result?.ok ? (
        <Text as="p">
          売却しました。{" "}
          <a href={result.explorerUrl} target="_blank" rel="noopener noreferrer">
            取引を確認
          </a>
        </Text>
      ) : connected ? (
        <Cluster g="15">
          <Lism as="span" fz="s" c="text-2">
            {connected.wallet.name}（{shorten(connected.account.address)}）
          </Lism>
          <button className="c--button" type="button" disabled={step !== null} onClick={approve}>
            売却を承認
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
              {w.name} を接続
            </button>
          ))}
        </Cluster>
      ) : (
        <Text as="p" fz="s" c="text-2">
          Solana ウォレット（Phantom など）が見つかりません。
        </Text>
      )}

      {step && (
        <Text as="p" fz="s" aria-live="polite">
          {STEP_TEXT[step]}
        </Text>
      )}
      {error && (
        <Text as="p" fz="s" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  );
}
