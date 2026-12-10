import { characterCss } from "character";
import type { TokenSnapshot } from "core";
import { Box, Cluster, Flex, Lism, Stack, Text, WithSide } from "lism-css/react";
import { useEffect, useState } from "react";
import { Profile } from "./components/Profile.tsx";
import { RetreatPanel } from "./components/RetreatPanel.tsx";
import { ScoutForm } from "./components/ScoutForm.tsx";
import { Stage } from "./components/Stage.tsx";
import { healthCheck, scout } from "./lib/api.ts";
import { demoReports } from "./lib/demo.ts";
import { introLines, moodLines } from "./lib/dialogue.ts";
import type { Report } from "./lib/report.ts";
import { clearOshi, loadOshi, saveOshi } from "./lib/storage.ts";

const POLL_MS = 60_000;
const DEMO_STEP_MS = 5_000;

interface Demo {
  steps: Report[];
  index: number;
}

export function App() {
  const [report, setReport] = useState<Report | null>(null);
  const [baseline, setBaseline] = useState<TokenSnapshot | null>(() => loadOshi(localStorage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justScouted, setJustScouted] = useState(false);
  const [demo, setDemo] = useState<Demo | null>(null);

  const shown = demo ? (demo.steps[demo.index] ?? null) : report;
  const registered = baseline !== null && shown?.snapshot.address === baseline.address;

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
    if (!res.ok) return setError(res.message);
    setReport(res.report);
    setJustScouted(true);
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

  const lines = shown
    ? justScouted && !demo
      ? [...introLines(shown), ...moodLines(shown)]
      : moodLines(shown)
    : [];

  return (
    <Stack className="c--app" g="30" p="30">
      <style>{characterCss}</style>
      <Flex as="header" jc="between" ai="center" fxw="wrap" g="20">
        <Lism as="h1" fz="xl" fw="bold">
          推しスカウト
        </Lism>
        <ScoutForm busy={busy} onScout={onScout} />
      </Flex>

      {error && (
        <Text as="p" role="alert" className="c--error">
          {error}
        </Text>
      )}

      {shown && (
        <WithSide sideW="20rem" mainW="22rem" g="30">
          <Stack g="20">
            {demo && (
              <Text as="p" className="c--demoBanner" fz="s">
                デモ用の再生データです。実際の値ではありません（{demo.index + 1} /{" "}
                {demo.steps.length}）
              </Text>
            )}
            <Stage report={shown} lines={lines} />
            {shown.mood.suggestRetreat && <RetreatPanel report={shown} demo={demo !== null} />}
            <Cluster g="10">
              {!demo && (
                <button
                  className="c--button"
                  type="button"
                  onClick={registered ? release : register}
                >
                  {registered ? "推しを解除" : "推しに登録"}
                </button>
              )}
              {demo ? (
                <button className="c--button" type="button" onClick={() => setDemo(null)}>
                  デモを終了
                </button>
              ) : (
                <button
                  className="c--button c--button--sub"
                  type="button"
                  onClick={() => setDemo({ steps: demoReports(shown.snapshot), index: 0 })}
                >
                  不調のデモを再生
                </button>
              )}
            </Cluster>
          </Stack>
          <Box isSide>
            <Profile report={shown} />
          </Box>
        </WithSide>
      )}

      <Text as="p" fz="xs" c="text-2">
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
          Data provided by CoinGecko
        </a>
      </Text>
    </Stack>
  );
}
