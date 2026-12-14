import { type TokenSnapshot, toUiAmount } from "core";
import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useState } from "react";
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
import { executeReviewedSell, SELL_USD, type SellStep } from "../lib/sell.ts";
import { runTestSwap, type TestStep } from "../lib/testTx.ts";
import { signAndSendTransaction, signTransaction } from "../lib/wallet.ts";
import { useWallet } from "../wallet/react.tsx";
import type { BalanceState } from "../wallet/useBalance.ts";

type Step = SellStep | TestStep;
type Quote = Extract<Awaited<ReturnType<typeof sellOrder>>, { ok: true }> & { expiresAt: number };

function tokenAmount(raw: string, decimals: number) {
  const digits = raw.padStart(decimals + 1, "0");
  if (!decimals) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? `.${fraction}` : "");
}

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
 * mainnet の撤退と、テストネットでいつでも試せるスワップ。どちらもウォレットでの署名が必要。
 * ウォレットの接続と残高は、画面全体で共有している（ヘッダーのウォレット表示と同じもの）。
 * 取引できる状態（持っている数量、手数料用の SOL）を、承認の前に伝え、足りなければ承認を押せなくする。
 */
export function RetreatPanel(
  props: { balance: BalanceState } & (
    | { network: "devnet" }
    | { network: "mainnet"; snapshot: TokenSnapshot }
  ),
) {
  const { t, usd, amount } = useI18n();
  const { balance, network } = props;
  const snapshot = props.network === "mainnet" ? props.snapshot : null;
  const test = snapshot === null;
  const { wallets, connected, supported, failed, connect } = useWallet();
  const [step, setStep] = useState<Step | null>(null);
  const [result, setResult] = useState<{
    explorerUrl: string;
    swap?: DevnetSwapSummary;
  } | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const [quote, setQuote] = useState<Quote | null>(null);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(() => {
      setQuote(null);
      setExpired(true);
    }, quote.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [quote]);

  const readiness = tradeReadiness({
    ...(props.network === "mainnet"
      ? { network: props.network, snapshot: props.snapshot, usd: SELL_USD }
      : { network: props.network }),
    balance: balance.balance,
    loading: balance.loading,
  });
  const readyText = readinessMessage(readiness, {
    t,
    amount,
    symbol: snapshot?.symbol ?? "",
    balance: balance.balance,
    decimals: snapshot?.decimals ?? null,
    test,
  });

  async function approve() {
    if (!connected || !supported || step || !canApprove(readiness)) return;
    setExpired(false);
    setError(null);
    const { wallet, account } = connected;
    const done = () => balance.refresh();

    if (snapshot === null) {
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

    if (!quote) {
      setStep("ordering");
      const expiresAt = Date.now() + 20_000;
      const order = await sellOrder({
        address: snapshot.address,
        taker: account.address,
        usd: SELL_USD,
      });
      setStep(null);
      if (!order.ok) return setError(order.error);
      if (
        !order.outAmount ||
        !/^\d+$/.test(order.outAmount) ||
        !/^\d+$/.test(order.inAmount) ||
        BigInt(order.outAmount) <= 0n ||
        BigInt(order.inAmount) <= 0n ||
        snapshot.decimals === null ||
        !order.requestId ||
        !order.transaction
      )
        return setError({ kind: "orderFailed" });
      if (expiresAt <= Date.now()) return setExpired(true);
      setQuote({ ...order, expiresAt });
      return;
    }
    setQuote(null);
    if (Date.now() >= quote.expiresAt) return setExpired(true);
    if (balance.balance && (balance.balance.token?.amount ?? 0n) < BigInt(quote.inAmount))
      return setError({ kind: "funds" });
    const res = await executeReviewedSell(
      {
        execute: sellExecute,
        sign: (tx) => signTransaction(wallet, account, tx),
      },
      quote,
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
      {test && (
        <Lism as="h2" fz="l" fw="bold">
          {t("retreat.testTitle")}
        </Lism>
      )}
      {snapshot && <code className="c--profile_source">{snapshot.address}</code>}
      <Text as="p">
        {snapshot === null
          ? t("retreat.testBody", { sol: amount(Number(DEVNET_SWAP_LAMPORTS) / 1e9, 2) })
          : t("retreat.body", { symbol: snapshot.symbol, usd: usd(SELL_USD) })}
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
          {expired && <p role="status">{t("trade.expired")}</p>}
          {quote?.outAmount && snapshot && snapshot.decimals !== null && (
            <div className="c--quote" role="status">
              <strong>
                {tokenAmount(quote.inAmount, snapshot.decimals)} {snapshot.symbol}
              </strong>
              <p>
                {t("trade.receiving")} ≈ {tokenAmount(quote.outAmount, 6)} USDC
              </p>
            </div>
          )}
          <Cluster g="15">
            <button
              className="c--button"
              type="button"
              disabled={step !== null || !canApprove(readiness)}
              onClick={approve}
            >
              {t(test ? "retreat.testApprove" : quote ? "trade.confirm" : "trade.preview")}
            </button>
            {quote && (
              <button
                className="c--button c--button--sub"
                type="button"
                onClick={() => setQuote(null)}
              >
                {t("trade.cancel")}
              </button>
            )}
          </Cluster>
        </Stack>
      ) : connected ? (
        <Text as="p" fz="s" role="alert">
          {t("wallet.unsupported", { network: t(`network.${network}`) })}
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
