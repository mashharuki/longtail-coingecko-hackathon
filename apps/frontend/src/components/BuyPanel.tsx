import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { type TokenSnapshot, toUiAmount } from "core";
import { Cluster, Stack, Text } from "lism-css/react";
import { useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { buyOrder, sellExecute } from "../lib/api.ts";
import {
  BUY_PAY,
  type BuyPay,
  buyReadiness,
  isHighImpact,
  isUsableBuyOrder,
  parseBuyAmount,
} from "../lib/buy.ts";
import type { AppError } from "../lib/errors.ts";
import { canApprove } from "../lib/readiness.ts";
import { executeReviewedSell, type SellStep } from "../lib/sell.ts";
import { useQuoteExpiry } from "../lib/useQuoteExpiry.ts";
import { signTransaction } from "../lib/wallet.ts";
import { useWallet } from "../wallet/react.tsx";
import type { BalanceState } from "../wallet/useBalance.ts";
import { TradeStatus } from "./TradeStatus.tsx";
import { WalletPicker } from "./WalletPicker.tsx";

type Quote = Extract<Awaited<ReturnType<typeof buyOrder>>, { ok: true }> & { expiresAt: number };

const QUOTE_TTL_MS = 20_000;
const PAY_ASSETS = Object.keys(BUY_PAY) as BuyPay[];
const shorten = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * SOL か USDC で、見ている銘柄を買う（Jupiter）。
 * 見積もり（受取量・価格への影響・スリッページ）を署名の前に見せ、署名は必ずユーザーのウォレットが行う。
 * 売る側（RetreatPanel）と同じ、注文 → 署名 → 実行の流れ。
 */
export function BuyPanel({
  snapshot,
  balance,
}: {
  snapshot: TokenSnapshot;
  balance: BalanceState;
}) {
  const { t, amount: fmt, pct } = useI18n();
  const { wallets, connected, supported } = useWallet();
  const [pay, setPay] = useState<BuyPay>("SOL");
  const [input, setInput] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [expired, setExpired] = useState(false);
  const [step, setStep] = useState<SellStep | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [wantConnect, setWantConnect] = useState(false);

  const parsed = parseBuyAmount(input, pay);
  const decimals = snapshot.decimals;
  const readiness = buyReadiness({
    pay,
    amountRaw: parsed.ok ? parsed.raw : 0n,
    balance: balance.balance,
    loading: balance.loading,
  });

  useQuoteExpiry(quote, () => {
    setQuote(null);
    setExpired(true);
  });

  function edit(next: { pay?: BuyPay; input?: string }) {
    if (next.pay) setPay(next.pay);
    if (next.input !== undefined) setInput(next.input);
    setQuote(null);
    setExpired(false);
    setError(null);
    setResult(null);
  }

  const amountProblem = parsed.ok
    ? null
    : parsed.reason === "empty"
      ? t("buy.err.empty")
      : parsed.reason === "invalid"
        ? t("buy.err.invalid", { pay, digits: BUY_PAY[pay].decimals })
        : t("buy.err.tooLarge", {
            max: fmt(toUiAmount(BUY_PAY[pay].maxRaw, BUY_PAY[pay].decimals), 2),
            pay,
          });

  async function requestQuote(taker: string, amount: string) {
    setStep("ordering");
    const expiresAt = Date.now() + QUOTE_TTL_MS;
    const order = await buyOrder({ address: snapshot.address, taker, payWith: pay, amount });
    setStep(null);
    if (!order.ok) setError(order.error);
    else if (!isUsableBuyOrder(order)) setError({ kind: "orderFailed" });
    else if (expiresAt <= Date.now()) setExpired(true);
    else setQuote({ ...order, expiresAt });
  }

  /** 見せた見積もりと同じ取引を、ウォレットで署名して実行する。 */
  async function signAndExecute(current: Quote, wallet: Wallet, account: WalletAccount) {
    setQuote(null);
    if (Date.now() >= current.expiresAt) return setExpired(true);
    const res = await executeReviewedSell(
      { execute: sellExecute, sign: (tx) => signTransaction(wallet, account, tx) },
      current,
      setStep,
    );
    setStep(null);
    if (!res.ok) return setError(res.error);
    setResult(res.explorerUrl);
    setInput("");
    balance.refresh();
  }

  async function press() {
    if (step) return;
    if (!connected) return setWantConnect(true);
    if (!supported || !parsed.ok || decimals === null) return;
    setError(null);
    setExpired(false);
    setResult(null);
    if (quote) await signAndExecute(quote, connected.wallet, connected.account);
    else await requestQuote(connected.account.address, parsed.text);
  }

  const sol = (lamports: bigint) => fmt(toUiAmount(lamports, 9), 3);
  const readyText =
    readiness.kind === "loading"
      ? t("ready.loading")
      : readiness.kind === "unknown"
        ? t("ready.unknown")
        : readiness.kind === "solShort"
          ? t("ready.solShort", {
              need: sol(readiness.need ?? 0n),
              have: sol(balance.balance?.lamports ?? 0n),
            })
          : t("ready.okBuy", { sol: sol(balance.balance?.lamports ?? 0n) });
  const canPress =
    step === null &&
    (!connected ||
      (supported && parsed.ok && decimals !== null && (quote !== null || canApprove(readiness))));
  const impactHigh = quote ? isHighImpact(quote.priceImpactPct) : false;

  return (
    <Stack g="15" p="25" className="c--retreat" bdrs="30">
      <Text as="p">{t("buy.body", { symbol: snapshot.symbol })}</Text>

      <Stack g="10">
        <Cluster g="10" role="group" aria-label={t("buy.pay")}>
          {PAY_ASSETS.map((a) => (
            <button
              key={a}
              type="button"
              className={a === pay ? "c--button" : "c--button c--button--sub"}
              aria-pressed={a === pay}
              disabled={step !== null}
              onClick={() => edit({ pay: a })}
            >
              {a}
            </button>
          ))}
        </Cluster>
        <label className="c--field">
          <span className="c--field_label">
            {t("buy.amount")}（{pay}）
          </span>
          <input
            className="c--input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder={BUY_PAY[pay].example}
            value={input}
            disabled={step !== null}
            aria-invalid={input !== "" && !parsed.ok}
            onChange={(e) => edit({ input: e.target.value })}
          />
        </label>
        {input !== "" && amountProblem && (
          <Text as="p" fz="s" role="alert">
            {amountProblem}
          </Text>
        )}
      </Stack>

      {connected && supported && parsed.ok && (
        <Text as="p" fz="s" aria-live="polite" role={canApprove(readiness) ? undefined : "alert"}>
          {readyText}
        </Text>
      )}
      {expired && <p role="status">{t("trade.expired")}</p>}

      {quote && decimals !== null && (
        <div className="c--quote" role="status">
          <dl className="c--quote_rows">
            <dt>{t("buy.receiving")}</dt>
            <dd>
              <strong>
                ≈ {fmt(toUiAmount(BigInt(quote.outAmount), decimals), 6)} {snapshot.symbol}
              </strong>
            </dd>
            <dt>{t("buy.minReceive")}</dt>
            <dd>
              {quote.minOutAmount && /^\d+$/.test(quote.minOutAmount)
                ? `${fmt(toUiAmount(BigInt(quote.minOutAmount), decimals), 6)} ${snapshot.symbol}`
                : t("buy.unknown")}
            </dd>
            <dt>{t("buy.impact")}</dt>
            <dd data-warn={impactHigh}>
              {quote.priceImpactPct === null ? t("buy.unknown") : pct(quote.priceImpactPct)}
            </dd>
            <dt>{t("buy.slippage")}</dt>
            <dd>{quote.slippageBps === null ? t("buy.unknown") : pct(quote.slippageBps / 100)}</dd>
          </dl>
          {impactHigh && (
            <Text as="p" fz="s" role="alert">
              {t("buy.impactHigh")}
            </Text>
          )}
        </div>
      )}

      {result ? (
        <Text as="p">
          {t("buy.bought", { symbol: snapshot.symbol })}{" "}
          <a href={result} target="_blank" rel="noopener noreferrer">
            {t("retreat.viewTx")}
          </a>
        </Text>
      ) : null}

      {connected && !supported && (
        <Text as="p" fz="s" role="alert">
          {t("wallet.unsupported", { network: t("network.mainnet") })}
        </Text>
      )}
      {connected && supported && (
        <Text as="p" fz="s" c="text-2">
          {connected.wallet.name}（{shorten(connected.account.address)}）
        </Text>
      )}

      <Cluster g="15">
        <button className="c--button" type="button" disabled={!canPress} onClick={press}>
          {t(quote ? "buy.confirm" : "buy.button")}
        </button>
        {quote && (
          <button
            className="c--button c--button--sub"
            type="button"
            disabled={step !== null}
            onClick={() => setQuote(null)}
          >
            {t("trade.cancel")}
          </button>
        )}
      </Cluster>

      {!connected && wantConnect && (
        <Stack g="10" role="status">
          {wallets.length > 0 ? (
            <>
              <Text as="p" fz="s">
                {t("buy.connectFirst")}
              </Text>
              <WalletPicker />
            </>
          ) : (
            <Text as="p" fz="s" c="text-2">
              {t("retreat.noWallet")}
            </Text>
          )}
        </Stack>
      )}

      <TradeStatus step={step && (step === "executing" ? "executingBuy" : step)} error={error} />
    </Stack>
  );
}
