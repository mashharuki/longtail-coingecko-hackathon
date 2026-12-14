import { type CharacterInput, characterCss } from "character";
import type { TokenSnapshot } from "core";
import { Cluster, Flex, Lism, Stack, Text, WithSide } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { HeaderMenu } from "./components/HeaderMenu.tsx";
import { PageBackdrop } from "./components/PageBackdrop.tsx";
import { Profile } from "./components/Profile.tsx";
import { PushNoticePanel } from "./components/PushNoticePanel.tsx";
import { ReplayJournal, ReplayPanel } from "./components/ReplayPanel.tsx";
import { RetreatPanel } from "./components/RetreatPanel.tsx";
import { ScoutForm } from "./components/ScoutForm.tsx";
import { Stage } from "./components/Stage.tsx";
import { WalletChip } from "./components/WalletChip.tsx";
import { WelcomeStage } from "./components/WelcomeStage.tsx";
import { IDLE_PARAMS, stageParams } from "./gl/params.ts";
import type { Lang } from "./i18n/i18n.ts";
import { useI18n } from "./i18n/react.tsx";
import { healthCheck, requestReplayDialogue, scout } from "./lib/api.ts";
import { demoReports, type Replay, type ReplayChoice, replayRecord } from "./lib/demo.ts";
import { DEVNET_USDC_DECIMALS } from "./lib/devnetSwap.ts";
import { introLines, moodLines, replayLines } from "./lib/dialogue.ts";
import { type AppError, errorKey } from "./lib/errors.ts";
import { prefersReducedMotion } from "./lib/motion.ts";
import { readPushNotice } from "./lib/push-notice.ts";
import { type Report, toCharacterInput } from "./lib/report.ts";
import {
  clearOshi,
  loadOshi,
  loadReplayRecords,
  saveOshi,
  saveReplayRecord,
} from "./lib/storage.ts";
import { watchKeyboardInset } from "./lib/viewport.ts";
import { useNetwork } from "./network/react.tsx";
import { usePushWatch } from "./push/usePushWatch.ts";
import { useWallet } from "./wallet/react.tsx";
import { useBalance } from "./wallet/useBalance.ts";

const POLL_MS = 60_000;

const REPLAY_REACTIONS = {
  wait: { expression: "shy", pose: "hand-over-heart" },
  half: { expression: "normal", pose: "reach-out" },
  exit: { expression: "smile", pose: "wave" },
} satisfies Record<ReplayChoice, Pick<CharacterInput, "expression" | "pose">>;

interface GeneratedReply {
  replay: Replay;
  lang: Lang;
  previousChoice: ReplayChoice | null;
  line: string | null;
}

export function App() {
  const i18n = useI18n();
  const { network } = useNetwork();
  const { lang, t } = i18n;
  const push = usePushWatch(lang);
  const [notice, setNotice] = useState(() => readPushNotice(location.search));
  const [report, setReport] = useState<Report | null>(null);
  const [baseline, setBaseline] = useState<TokenSnapshot | null>(() => loadOshi(localStorage));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [introSnapshot, setIntroSnapshot] = useState<TokenSnapshot | null>(null);
  const [comparison, setComparison] = useState<TokenSnapshot | null>(null);
  const justScouted = report !== null && report.snapshot === introSnapshot;
  const [demo, setDemo] = useState<Replay | null>(null);
  const [generatedReply, setGeneratedReply] = useState<GeneratedReply | null>(null);
  const [burstAt, setBurstAt] = useState<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  // スマホで画面下に固定した部品が、画面キーボードに隠れないように、その高さを `--kb` に入れる
  useEffect(() => watchKeyboardInset(), []);

  // つないだウォレットの残高。mainnet は推しのトークンの数量も、devnet はテストの受け取り先（devUSDC）を見る
  const { connected } = useWallet();

  const replayFrame = demo?.phase === "opening" ? 0 : demo?.phase === "outcome" ? 2 : 1;
  const shown = demo ? demo.steps[replayFrame] : report;
  const journal = shown ? loadReplayRecords(localStorage, shown.snapshot.address) : [];
  const previousReplay = journal[0];
  const previousChoice = previousReplay?.choice ?? null;
  const reply =
    generatedReply?.replay === demo &&
    generatedReply.lang === lang &&
    generatedReply.previousChoice === previousChoice
      ? generatedReply
      : null;
  const replyPending = demo?.phase === "reply" && reply === null;
  const reaction = demo?.phase === "reply" && !replyPending ? demo.choice : undefined;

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
  const polling =
    baseline !== null && demo === null && (notice === null || baseline.address === notice.address);
  useEffect(() => {
    if (!polling || baseline === null) return;
    let cancelled = false;
    const check = async () => {
      const res = await healthCheck(baseline);
      if (cancelled || !res.ok) return;
      setReport((current) =>
        current && current.snapshot.address !== baseline.address ? current : res.report,
      );
    };
    void check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [polling, baseline]);

  useEffect(() => {
    if (!notice) return;
    let active = true;
    const request =
      baseline?.address === notice.address ? healthCheck(baseline) : scout(notice.address);
    void request.then((res) => {
      if (!active) return;
      if (res.ok) setReport(res.report);
      else setError(res.error);
    });
    return () => {
      active = false;
    };
  }, [notice, baseline]);

  useEffect(() => {
    if (demo?.phase !== "reply") return;
    const controller = new AbortController();
    void requestReplayDialogue(
      {
        lang,
        traits: demo.steps[1].personality.traits,
        choice: demo.choice,
        previousChoice,
      },
      controller.signal,
    ).then((line) => {
      if (!controller.signal.aborted)
        setGeneratedReply({ replay: demo, lang, previousChoice, line });
    });
    return () => controller.abort();
  }, [demo, lang, previousChoice]);

  function startReplay(snapshot: TokenSnapshot) {
    const scenario = previousReplay?.scenario === "decline" ? "recovery" : "decline";
    setDemo({ phase: "opening", steps: demoReports(snapshot, scenario), scenario });
  }

  function chooseReplay(choice: ReplayChoice) {
    if (demo?.phase !== "decision") return;
    setDemo({ ...demo, phase: "reply", choice });
    stageRef.current?.focus({ preventScroll: true });
    stageRef.current?.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
  }

  function advanceReplay() {
    if (demo?.phase === "opening") {
      setDemo({ ...demo, phase: "decision" });
    }
    if (demo?.phase === "reply" && !replyPending) {
      const record = replayRecord(demo.choice, demo.scenario, new Date().toISOString());
      const saved = saveReplayRecord(localStorage, demo.steps[0].snapshot.address, record);
      setDemo({ ...demo, phase: "outcome", record, saved });
    }
  }

  async function onScout(query: string) {
    setBusy(true);
    setError(null);
    setDemo(null);
    if (notice) {
      setNotice(null);
      history.replaceState(null, "", location.pathname + location.hash);
    }
    const res = await scout(query);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (report && report.snapshot.address !== res.report.snapshot.address) {
      setComparison(report.snapshot);
    }
    setReport(res.report);
    setIntroSnapshot(res.report.snapshot);
    setBurstAt(performance.now());
  }

  async function register() {
    if (!report || !(await push.follow(report.snapshot))) return;
    saveOshi(localStorage, report.snapshot);
    setBaseline(report.snapshot);
  }

  async function release() {
    if (!(await push.disable())) return;
    clearOshi(localStorage);
    setBaseline(null);
  }

  // 見守っているのは、登録していて、デモ再生ではないときだけ（そのときだけ 60 秒ごとの確認が動く）
  const watching = registered && demo === null;

  // 言語を切り替えても台詞が追従するよう、文章は描画のたびに作る
  let lines: string[] = [];
  if (shown) {
    if (demo) {
      lines = replyPending
        ? [t("replay.reply.pending")]
        : reply?.line
          ? [reply.line]
          : replayLines(demo, shown, i18n, previousReplay);
    } else {
      lines = moodLines(shown, i18n, watching);
      if (justScouted) lines.unshift(...introLines(shown, i18n));
    }
  }

  // 台詞を打ち直すのは、話の中身が変わったときだけ（銘柄、導入か状況か、体調、デモの進み）。
  // 言語の切り替えや、変化のない定期確認では打ち直さない
  const animationKey = shown
    ? `${shown.snapshot.address}|${demo ? `replay:${demo.phase}` : justScouted ? "intro" : "status"}|${shown.mood.health}|${shown.mood.alerts.length}|${replyPending}`
    : "";

  return (
    <Stack className="c--app" data-welcome={shown ? undefined : ""} g="30" p="30">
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

      {network === "devnet" && !demo && <RetreatPanel network="devnet" balance={balance} />}

      {error && (
        <Text as="p" role="alert" className="c--error">
          {t(errorKey(error), { code: error.code ?? "" })}
        </Text>
      )}

      {notice && !shown && <PushNoticePanel notice={notice} />}
      {shown ? (
        <WithSide sideW="20rem" mainW="22rem" g="30">
          <Stack g="20">
            {demo && (
              <Text as="p" className="c--demoBanner" fz="s">
                {t("demo.banner")}
              </Text>
            )}
            <div className="c--stage_anchor" ref={stageRef} tabIndex={-1}>
              <Stage
                key={animationKey}
                canCheer={!demo && shown.mood.health === "ok"}
                character={{
                  ...toCharacterInput(shown),
                  ...(reaction && REPLAY_REACTIONS[reaction]),
                }}
                reaction={reaction}
                speaker={`${shown.personality.name}（${shown.personality.symbol}）`}
                health={shown.mood.health}
                lines={lines}
                animationKey={animationKey}
              />
            </div>
            {demo && (
              <ReplayPanel
                replay={demo}
                replyPending={replyPending}
                onAdvance={advanceReplay}
                onChoice={chooseReplay}
              />
            )}
            {demo && (
              <Cluster g="10">
                <button className="c--button" type="button" onClick={() => setDemo(null)}>
                  {t("button.demoEnd")}
                </button>
              </Cluster>
            )}
          </Stack>
          <Stack isSide g="20">
            <Profile
              report={shown}
              comparison={demo ? null : comparison}
              notice={
                !demo && notice?.address === shown.snapshot.address ? (
                  <PushNoticePanel notice={notice} />
                ) : undefined
              }
              actions={
                demo
                  ? undefined
                  : {
                      watching: registered,
                      onToggleWatch: registered ? release : register,
                      onReplay: () => startReplay(shown.snapshot),
                      disabled: push.busy,
                      notifications: (
                        <>
                          {registered && baseline && (
                            <Stack g="5">
                              {push.available || push.enabled ? (
                                <button
                                  type="button"
                                  className="c--button c--button--sub"
                                  disabled={push.busy || (push.denied && !push.enabled)}
                                  onClick={() =>
                                    push.enabled ? void push.disable() : push.enable(baseline)
                                  }
                                >
                                  {t(push.enabled ? "push.disable" : "push.enable")}
                                </button>
                              ) : (
                                <Text fz="xs" c="text-2">
                                  {t(push.supported ? "push.unavailable" : "push.unsupported")}
                                </Text>
                              )}
                              {push.denied && (
                                <Text fz="xs" c="text-2">
                                  {t("push.denied")}
                                </Text>
                              )}
                            </Stack>
                          )}
                          {push.failed && (
                            <Text fz="xs" role="alert">
                              {t("push.failed")}
                            </Text>
                          )}
                        </>
                      ),
                    }
              }
            />
            {network === "mainnet" &&
              !demo &&
              shown.snapshot.address !== "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" && (
                <details
                  className="c--trade"
                  key={shown.snapshot.address}
                  open={shown.mood.suggestRetreat}
                >
                  <summary>
                    {t(shown.mood.suggestRetreat ? "retreat.title" : "trade.open")} · Mainnet
                  </summary>
                  <RetreatPanel
                    key={connected?.account.address}
                    network="mainnet"
                    snapshot={shown.snapshot}
                    balance={balance}
                  />
                </details>
              )}
            <ReplayJournal name={shown.snapshot.name} records={journal} />
          </Stack>
        </WithSide>
      ) : (
        <WelcomeStage busy={busy} onScout={onScout} />
      )}

      <Text as="p" fz="xs" c="text-2" className="c--app_end">
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
          Data provided by CoinGecko
        </a>
      </Text>
    </Stack>
  );
}
