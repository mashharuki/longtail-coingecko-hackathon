import { characterCss } from "character";
import type { TokenSnapshot } from "core";
import { Box, Cluster, Flex, Lism, Stack, Text, WithSide } from "lism-css/react";
import { useEffect, useState } from "react";
import { HeaderMenu } from "./components/HeaderMenu.tsx";
import { PageBackdrop } from "./components/PageBackdrop.tsx";
import { Profile } from "./components/Profile.tsx";
import { RetreatPanel } from "./components/RetreatPanel.tsx";
import { ScoutForm } from "./components/ScoutForm.tsx";
import { Stage } from "./components/Stage.tsx";
import { WalletChip } from "./components/WalletChip.tsx";
import { IDLE_PARAMS, stageParams } from "./gl/params.ts";
import { useI18n } from "./i18n/react.tsx";
import { healthCheck, scout } from "./lib/api.ts";
import { demoReports } from "./lib/demo.ts";
import { DEVNET_SWAP_LAMPORTS, DEVNET_USDC_DECIMALS } from "./lib/devnetSwap.ts";
import { introLines, moodLines } from "./lib/dialogue.ts";
import { type AppError, errorKey } from "./lib/errors.ts";
import type { Report } from "./lib/report.ts";
import { clearOshi, loadOshi, saveOshi } from "./lib/storage.ts";
import { watchKeyboardInset } from "./lib/viewport.ts";
import { useNetwork } from "./network/react.tsx";
import { useWallet } from "./wallet/react.tsx";
import { useBalance } from "./wallet/useBalance.ts";

const POLL_MS = 60_000;
const DEMO_STEP_MS = 5_000;

interface Demo {
  steps: Report[];
  index: number;
}

export function App() {
  const i18n = useI18n();
  const { network } = useNetwork();
  const { t } = i18n;
  const [report, setReport] = useState<Report | null>(null);
  const [baseline, setBaseline] = useState<TokenSnapshot | null>(() => loadOshi(localStorage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [justScouted, setJustScouted] = useState(false);
  const [demo, setDemo] = useState<Demo | null>(null);
  const [burstAt, setBurstAt] = useState<number | null>(null);

  // スマホで画面下に固定した部品が、画面キーボードに隠れないように、その高さを `--kb` に入れる
  useEffect(() => watchKeyboardInset(), []);

  // つないだウォレットの残高。mainnet は推しのトークンの数量も、devnet はテストの受け取り先（devUSDC）を見る
  const { connected } = useWallet();

  const shown = demo ? (demo.steps[demo.index] ?? null) : report;
  const registered = baseline !== null && shown?.snapshot.address === baseline.address;
  const balance = useBalance(
    connected?.account.address ?? null,
    network,
    network === "mainnet" ? (shown?.snapshot.address ?? null) : null,
  );
  const tokenView =
    network === "devnet"
      ? { symbol: "devUSDC", decimals: DEVNET_USDC_DECIMALS }
      : shown
        ? { symbol: shown.snapshot.symbol, decimals: shown.snapshot.decimals ?? 0 }
        : null;

  // 起動時と、ページを開いている間のポーリング。デモ再生中は本物のデータで上書きしない。
  const polling = baseline !== null && demo === null;
  useEffect(() => {
    if (!polling || baseline === null) return;
    let cancelled = false;
    const check = async () => {
      const res = await healthCheck(baseline);
      if (cancelled || !res.ok) return;
      setReport(res.report);
      setJustScouted(false);
    };
    void check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [polling, baseline]);

  useEffect(() => {
    if (!demo || demo.index >= demo.steps.length - 1) return;
    const timer = setTimeout(() => setDemo({ ...demo, index: demo.index + 1 }), DEMO_STEP_MS);
    return () => clearTimeout(timer);
  }, [demo]);

  async function onScout(query: string) {
    setBusy(true);
    setError(null);
    setDemo(null);
    const res = await scout(query);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setReport(res.report);
    setJustScouted(true);
    setBurstAt(performance.now());
  }

  function register() {
    if (!report) return;
    saveOshi(localStorage, report.snapshot);
    setBaseline(report.snapshot);
  }

  function release() {
    clearOshi(localStorage);
    setBaseline(null);
  }

  // 見守っているのは、登録していて、デモ再生ではないときだけ（そのときだけ 60 秒ごとの確認が動く）
  const watching = registered && demo === null;

  // 言語を切り替えても台詞が追従するよう、文章は描画のたびに作る
  const lines = shown
    ? justScouted && !demo
      ? [...introLines(shown, i18n), ...moodLines(shown, i18n, watching)]
      : moodLines(shown, i18n, watching)
    : [];

  // 台詞を打ち直すのは、話の中身が変わったときだけ（銘柄、導入か状況か、体調、デモの進み）。
  // 言語の切り替えや、変化のない定期確認では打ち直さない
  const animationKey = shown
    ? `${shown.snapshot.address}|${demo ? `demo${demo.index}` : justScouted ? "intro" : "status"}|${shown.mood.health}|${shown.mood.alerts.length}`
    : "";

  return (
    <Stack className="c--app" g="30" p="30">
      <style>{characterCss}</style>
      <PageBackdrop params={shown ? stageParams(shown) : IDLE_PARAMS} burstAt={burstAt} />
      <Flex as="header" jc="between" ai="center" fxw="wrap" g="20">
        <Lism as="h1" fz="xl" fw="bold">
          {t("app.title")}
        </Lism>
        <Cluster g="20">
          <ScoutForm busy={busy} onScout={onScout} />
          <WalletChip token={tokenView} state={balance} />
          <HeaderMenu />
        </Cluster>
      </Flex>

      {network === "devnet" && (
        <Text as="p" className="c--demoBanner" fz="s">
          {t("network.banner", { sol: i18n.amount(Number(DEVNET_SWAP_LAMPORTS) / 1e9, 2) })}
        </Text>
      )}

      {error && (
        <Text as="p" role="alert" className="c--error">
          {t(errorKey(error), { code: error.code ?? "" })}
        </Text>
      )}

      {shown && (
        <WithSide sideW="20rem" mainW="22rem" g="30">
          <Stack g="20">
            {demo && (
              <Text as="p" className="c--demoBanner" fz="s">
                {t("demo.banner", { n: demo.index + 1, total: demo.steps.length })}
              </Text>
            )}
            <Stage report={shown} lines={lines} animationKey={animationKey} />
            {shown.mood.suggestRetreat && (
              <RetreatPanel key={network} report={shown} demo={demo !== null} balance={balance} />
            )}
            <Cluster g="10">
              {!demo && (
                <button
                  className="c--button"
                  type="button"
                  onClick={registered ? release : register}
                >
                  {registered ? t("button.release") : t("button.register")}
                </button>
              )}
              {demo ? (
                <button className="c--button" type="button" onClick={() => setDemo(null)}>
                  {t("button.demoEnd")}
                </button>
              ) : (
                <button
                  className="c--button c--button--sub"
                  type="button"
                  onClick={() => setDemo({ steps: demoReports(shown.snapshot), index: 0 })}
                >
                  {t("button.demo")}
                </button>
              )}
            </Cluster>
          </Stack>
          <Box isSide>
            <Profile report={shown} />
          </Box>
        </WithSide>
      )}

      <Text as="p" fz="xs" c="text-2" className="c--app_end">
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
          Data provided by CoinGecko
        </a>
      </Text>
    </Stack>
  );
}
