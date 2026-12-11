import { toUiAmount } from "core";
import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useState } from "react";
import type { I18n } from "../i18n/i18n.ts";
import { useI18n } from "../i18n/react.tsx";
import { sellExecute, sellOrder } from "../lib/api.ts";
import type { Balance } from "../lib/balance.ts";
import {
  DEVNET_SWAP_LAMPORTS,
  DEVNET_USDC_DECIMALS,
  type DevnetSwapSummary,
} from "../lib/devnetSwap.ts";
import { type AppError, errorKey } from "../lib/errors.ts";
import { DEVNET_RPC_URL, explorerTxUrl, FAUCET_URL } from "../lib/network.ts";
import { canApprove, type Readiness, tradeReadiness } from "../lib/readiness.ts";
import type { Report } from "../lib/report.ts";
import { runSell, SELL_USD, type SellStep } from "../lib/sell.ts";
import { runTestSwap, type TestStep } from "../lib/testTx.ts";
import { signAndSendTransaction, signTransaction } from "../lib/wallet.ts";
import { useNetwork } from "../network/react.tsx";
import { useWallet } from "../wallet/react.tsx";
import type { BalanceState } from "../wallet/useBalance.ts";

type Step = SellStep | TestStep;

const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** 取引できる状態かの判定を、画面の文言にする（数量は最小単位から表示用に戻す） */
function readinessMessage(
  r: Readiness,
  p: {
    t: I18n["t"];
    amount: I18n["amount"];
    symbol: string;
    balance: Balance | null;
    decimals: number | null;
    test: boolean;
  },
): string | null {
  const { t, amount, symbol, balance, decimals, test } = p;
  const sol = (lamports: bigint) => amount(toUiAmount(lamports, 9), 3);
  const held = amount(
    toUiAmount(balance?.token?.amount ?? 0n, balance?.token?.decimals ?? decimals ?? 0),
    4,
  );
  switch (r.kind) {
    case "loading":
      return t("ready.loading");
    case "unknown":
      return t("ready.unknown");
    case "noToken":
      return t("ready.noToken", { symbol });
    case "tokenShort":
      return t("ready.tokenShort", {
        symbol,
        need: amount(toUiAmount(r.need ?? 0n, decimals ?? 0), 4),
        have: held,
      });
    case "solShort":
      return t("ready.solShort", {
        need: sol(r.need ?? 0n),
        have: sol(balance?.lamports ?? 0n),
      });
    case "ready":
      return test
        ? t("ready.okTest", { sol: sol(balance?.lamports ?? 0n) })
        : t("ready.ok", { symbol, have: held, sol: sol(balance?.lamports ?? 0n) });
  }
}

/**
 * 不調のとき推しが出す撤退の提案。承認（ウォレットの署名）があるまで何も起きない。
 * mainnet は本物の売却、テストネット（devnet）はテスト取引（何も売らない）。
 * ウォレットの接続と残高は、画面全体で共有している（ヘッダーのウォレット表示と同じもの）。
 * 取引できる状態（持っている数量、手数料用の SOL）を、承認の前に伝え、足りなければ承認を押せなくする。
 */
export function RetreatPanel({
  report,
  demo,
  balance,
}: {
  report: Report;
  demo: boolean;
  balance: BalanceState;
}) {
  const { t, usd, amount } = useI18n();
  const { network } = useNetwork();
  const test = network === "devnet";
  const { symbol, address, decimals } = report.snapshot;
  const { wallets, connected, supported, failed, connect } = useWallet();
  const [step, setStep] = useState<Step | null>(null);
  const [result, setResult] = useState<{
    explorerUrl: string;
    swap?: DevnetSwapSummary;
  } | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const readiness = tradeReadiness({
    network,
    balance: balance.balance,
    loading: balance.loading,
    snapshot: report.snapshot,
    usd: SELL_USD,
  });
  const readyText = readinessMessage(readiness, {
    t,
    amount,
    symbol,
    balance: balance.balance,
    decimals,
    test,
  });

  async function approve() {
    if (!connected) return;
    setError(null);
    const { wallet, account } = connected;
    const done = () => balance.refresh();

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
        done();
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
    if (res.ok) {
      setResult({ explorerUrl: res.explorerUrl });
      done();
    } else setError(res.error);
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
      ) : connected && supported ? (
        <Stack g="10">
          <Text as="p" fz="s" c="text-2">
            {connected.wallet.name}（{shorten(connected.account.address)}）
          </Text>
          {readyText && (
            <Text
              as="p"
              fz="s"
              aria-live="polite"
              role={canApprove(readiness) ? undefined : "alert"}
            >
              {readyText}
            </Text>
          )}
          <Cluster g="15">
            <button
              className="c--button"
              type="button"
              disabled={step !== null || !canApprove(readiness)}
              onClick={approve}
            >
              {test ? t("retreat.testApprove") : t("retreat.approve")}
            </button>
          </Cluster>
        </Stack>
      ) : connected ? (
        <Text as="p" fz="s" role="alert">
          {t("wallet.unsupported", { network: t(test ? "network.devnet" : "network.mainnet") })}
        </Text>
      ) : wallets.length > 0 ? (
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
