import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { sellExecute, sellOrder } from "../lib/api.ts";
import {
  DEVNET_SWAP_LAMPORTS,
  DEVNET_USDC_DECIMALS,
  type DevnetSwapSummary,
} from "../lib/devnetSwap.ts";
import { type AppError, errorKey } from "../lib/errors.ts";
import { DEVNET_RPC_URL, explorerTxUrl, FAUCET_URL } from "../lib/network.ts";
import type { Report } from "../lib/report.ts";
import { runSell, SELL_USD, type SellStep } from "../lib/sell.ts";
import { runTestSwap, type TestStep } from "../lib/testTx.ts";
import {
  connectWallet,
  signAndSendTransaction,
  signTransaction,
  solanaWallets,
  watchWallets,
} from "../lib/wallet.ts";
import { useNetwork } from "../network/react.tsx";

type Wallet = ReturnType<typeof solanaWallets>[number];
type Account = Awaited<ReturnType<typeof connectWallet>>;
type Step = SellStep | TestStep;

const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * 不調のとき推しが出す撤退の提案。承認（ウォレットの署名）があるまで何も起きない。
 * mainnet は本物の売却、テストネット（devnet）はテスト取引（何も売らない）。
 * ネットワークを切り替えると、接続も結果も最初からになる（呼び出し側が key で作り直す）。
 */
export function RetreatPanel({ report, demo }: { report: Report; demo: boolean }) {
  const { t, usd, amount } = useI18n();
  const { network } = useNetwork();
  const test = network === "devnet";
  const { symbol, address } = report.snapshot;
  const [wallets, setWallets] = useState(() => solanaWallets(network));
  const [connected, setConnected] = useState<{ wallet: Wallet; account: Account } | null>(null);
  const [step, setStep] = useState<Step | null>(null);
  const [result, setResult] = useState<{
    explorerUrl: string;
    swap?: DevnetSwapSummary;
  } | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => watchWallets(() => setWallets(solanaWallets(network))), [network]);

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

    if (test) {
      const res = await runTestSwap(
        {
          // 重い SDK は、devnet で承認したときだけ読み込む
          build: async () =>
            (await import("../lib/orcaSwap.ts")).buildDevnetSwap({
              owner: account.address,
              rpcUrl: DEVNET_RPC_URL,
            }),
          signAndSend: (tx) => signAndSendTransaction(wallet, account, tx),
        },
        setStep,
      );
      setStep(null);
      if (res.ok) {
        setResult({ explorerUrl: explorerTxUrl(res.signature, "devnet"), swap: res.summary });
      } else {
        setError(res.error);
      }
      return;
    }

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
    if (res.ok) setResult({ explorerUrl: res.explorerUrl });
    else setError(res.error);
  }

  return (
    <Stack className="c--retreat" g="15" p="25" bdrs="30">
      <Lism as="h2" fz="l" fw="bold">
        {t("retreat.title")}
      </Lism>
      <Text as="p">
        {test
          ? t("retreat.testBody", { symbol, sol: amount(Number(DEVNET_SWAP_LAMPORTS) / 1e9, 2) })
          : t("retreat.body", { symbol, usd: usd(SELL_USD) })}
        {demo && ` ${t(test ? "retreat.demoNoteTest" : "retreat.demoNote")}`}
      </Text>
      {test && (
        <Text as="p" fz="s" c="text-2">
          {t("retreat.faucet")}{" "}
          <a href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
            faucet.solana.com
          </a>
        </Text>
      )}

      {result ? (
        <Text as="p">
          {result.swap
            ? t("retreat.testSent", {
                in: amount(Number(result.swap.inLamports) / 1e9, 2),
                out: amount(Number(result.swap.outRaw) / 10 ** DEVNET_USDC_DECIMALS, 4),
              })
            : t("retreat.sold")}{" "}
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
            {test ? t("retreat.testApprove") : t("retreat.approve")}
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
          {test ? t("retreat.noWalletDevnet") : t("retreat.noWallet")}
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
