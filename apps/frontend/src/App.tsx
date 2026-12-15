import { type CharacterInput, characterCss } from "character";
import type { TokenSnapshot } from "core";
import { Cluster, Flex, Lism, Stack, Text, WithSide } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { AfterScene, BondBar } from "./components/Bond.tsx";
import { Discovery } from "./components/Discovery.tsx";
import { HeaderMenu } from "./components/HeaderMenu.tsx";
import { PageBackdrop } from "./components/PageBackdrop.tsx";
import { Profile } from "./components/Profile.tsx";
import { PushNoticePanel } from "./components/PushNoticePanel.tsx";
import { ReplayJournal, ReplayPanel } from "./components/ReplayPanel.tsx";
import { RetreatPanel } from "./components/RetreatPanel.tsx";
import { Roster } from "./components/Roster.tsx";
import { Stage } from "./components/Stage.tsx";
import { TradePanel } from "./components/TradePanel.tsx";
import { WalletChip } from "./components/WalletChip.tsx";
import { WelcomeStage } from "./components/WelcomeStage.tsx";
import { IDLE_PARAMS, stageParams } from "./gl/params.ts";
import type { Lang } from "./i18n/i18n.ts";
import { useI18n } from "./i18n/react.tsx";
import { requestReplayDialogue, scout } from "./lib/api.ts";
import { bondFrom, resultOf } from "./lib/bond.ts";
import {
  demoReports,
  type Gesture,
  type Replay,
  type ReplayChoice,
  replayRecord,
} from "./lib/demo.ts";
import { DEVNET_USDC_DECIMALS } from "./lib/devnetSwap.ts";
import { introLines, moodLines, replayLines } from "./lib/dialogue.ts";
import { type AppError, errorKey } from "./lib/errors.ts";
import { prefersReducedMotion } from "./lib/motion.ts";
import { readPushNotice } from "./lib/push-notice.ts";
import { type Report, toCharacterInput } from "./lib/report.ts";
import { loadReplayRecords, saveGesture, saveReplayRecord } from "./lib/storage.ts";
import { useRoster } from "./lib/useRoster.ts";
import { watchKeyboardInset } from "./lib/viewport.ts";
import { useNetwork } from "./network/react.tsx";
import { usePushWatch } from "./push/usePushWatch.ts";
import { useWallet } from "./wallet/react.tsx";
import { useBalance } from "./wallet/useBalance.ts";

const SELECTED_KEY = "oshi-scout:selected";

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
  const roster = useRoster();
  const push = usePushWatch(lang, roster.members[0]?.baseline.address);
  const [notice, setNotice] = useState(() => readPushNotice(location.search));
  const [selected, setSelected] = useState(() => {
    const saved = localStorage.getItem(SELECTED_KEY);
    return (
      notice?.address ??
      roster.members.find((m) => m.baseline.address === saved)?.baseline.address ??
      roster.members[0]?.baseline.address
    );
  });
  const member = roster.members.find((m) => m.baseline.address === selected);
  const baseline = member?.baseline;
  const notified = baseline && push.target === baseline.address;
  const [preview, setPreview] = useState<Report | null>(null);
  const report = member?.report ?? preview;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const [introSnapshot, setIntroSnapshot] = useState<TokenSnapshot | null>(null);
  const [comparison, setComparison] = useState<TokenSnapshot | null>(null);
  const peer =
    roster.members.find((m) => m.baseline.address === comparison?.address)?.report?.snapshot ??
    comparison ??
    roster.members.find((m) => m.baseline.address !== selected)?.report?.snapshot ??
    null;
  const justScouted = report !== null && report.snapshot === introSnapshot;
  const [demo, setDemo] = useState<Replay | null>(null);
  const [generatedReply, setGeneratedReply] = useState<GeneratedReply | null>(null);
  const [burstAt, setBurstAt] = useState<number | null>(null);
  const [page, setPage] = useState(location.hash);
  const browsing = page === "#discover" || page === "#practice";
  useEffect(() => {
    function navigate() {
      setPage(location.hash);
      setError(null);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const stageRef = useRef<HTMLDivElement>(null);

  // スマホで画面下に固定した部品が、画面キーボードに隠れないように、その高さを `--kb` に入れる
  useEffect(() => watchKeyboardInset(), []);

  // つないだウォレットの残高。mainnet は推しのトークンの数量も、devnet はテストの受け取り先（devUSDC）を見る
  const { connected } = useWallet();

  const replayFrame = demo?.phase === "opening" ? 0 : demo?.phase === "outcome" ? 2 : 1;
  const shown = demo ? demo.steps[replayFrame] : report;
  const journal = shown ? loadReplayRecords(localStorage, shown.snapshot.address) : [];
  const bond = bondFrom(journal);
  const previousReplay = journal[0];
  const lastGesture = previousReplay?.gesture ?? null;
  const lastResult = previousReplay ? resultOf(previousReplay) : null;
  const outcome = demo?.phase === "outcome" ? demo : null;
  const celebrate = !!outcome?.saved && bond.unlocked;
  const moodPose: Partial<CharacterInput> = outcome
    ? outcome.record.gesture === "stars"
      ? { expression: "shy", pose: "hand-over-heart" }
      : outcome.record.gesture === "tea"
        ? { expression: "smile" }
        : resultOf(outcome.record) === "profit"
          ? { expression: "smile", pose: "wave" }
          : resultOf(outcome.record) === "protected"
            ? { expression: "shy", pose: "hand-over-heart" }
            : { expression: outcome.record.pnlUsd <= -25 ? "teary" : "anxious" }
    : {};
  const previousChoice = previousReplay?.choice ?? null;
  const reply =
    generatedReply?.replay === demo &&
    generatedReply.lang === lang &&
    generatedReply.previousChoice === previousChoice
      ? generatedReply
      : null;
  const replyPending = demo?.phase === "reply" && reply === null;
  const reaction = demo?.phase === "reply" && !replyPending ? demo.choice : undefined;

  const registered = baseline !== undefined && shown?.snapshot.address === baseline.address;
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

  // 登録済みなら一覧の定期取得を共有する。
  useEffect(() => {
    if (!notice || baseline) return;
    let active = true;
    void scout(notice.address).then((res) => {
      if (!active) return;
      if (res.ok) setPreview(res.report);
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
        relationship: { affection: bond.score, memories: bond.count, lastGesture, lastResult },
      },
      controller.signal,
    ).then((line) => {
      if (!controller.signal.aborted)
        setGeneratedReply({ replay: demo, lang, previousChoice, line });
    });
    return () => controller.abort();
  }, [demo, lang, previousChoice, bond.score, bond.count, lastGesture, lastResult]);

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
      const record = {
        ...replayRecord(demo.choice, demo.scenario, new Date().toISOString()),
        line: reply?.line ?? t(`replay.reply.${demo.choice}`),
      };
      const saved = saveReplayRecord(localStorage, demo.steps[0].snapshot.address, record);
      setDemo({ ...demo, phase: "outcome", record, saved });
      if (saved) setBurstAt(performance.now());
      stageRef.current?.scrollIntoView({
        block: "start",
        behavior: prefersReducedMotion() ? "instant" : "smooth",
      });
    }
  }

  function spendTime(gesture: Gesture) {
    if (
      !outcome?.saved ||
      !saveGesture(
        localStorage,
        outcome.steps[0].snapshot.address,
        outcome.record.finishedAt,
        gesture,
      )
    )
      return false;
    setDemo({ ...outcome, record: { ...outcome.record, gesture } });
    setBurstAt(performance.now());
    stageRef.current?.scrollIntoView({
      block: "start",
      behavior: prefersReducedMotion() ? "instant" : "smooth",
    });
    return true;
  }

  function clearNotice() {
    if (notice) {
      setNotice(null);
      history.replaceState(null, "", location.pathname + location.hash);
    }
  }

  function select(address: string) {
    clearNotice();
    setError(null);
    if (report && report.snapshot.address !== address) setComparison(report.snapshot);
    setSelected(address);
    setPreview(null);
    setIntroSnapshot(null);
    localStorage.setItem(SELECTED_KEY, address);
  }

  async function onScout(query: string) {
    if (busy || push.busy) return;
    setBusy(true);
    setError(null);
    setDemo(null);
    clearNotice();
    const from = location.hash;
    const res = await scout(query);
    setBusy(false);
    if (location.hash !== from) return;
    if (!res.ok) return setError(res.error);
    openReport(res.report);
  }

  function openReport(found: Report) {
    clearNotice();
    setDemo(null);
    if (browsing) location.hash = "";
    const next = found.snapshot;
    if (report && report.snapshot.address !== next.address) setComparison(report.snapshot);
    setSelected(next.address);
    if (roster.members.some((m) => m.baseline.address === next.address)) {
      roster.update(found);
      localStorage.setItem(SELECTED_KEY, next.address);
      setPreview(null);
      setIntroSnapshot(null);
    } else {
      setPreview(found);
      setIntroSnapshot(next);
    }
    setBurstAt(performance.now());
  }

  function register() {
    if (!report) return;
    roster.add(report);
    localStorage.setItem(SELECTED_KEY, report.snapshot.address);
    setPreview(null);
  }

  async function release() {
    if (!baseline || (notified && !(await push.disable()))) return;
    clearNotice();
    roster.remove(baseline.address);
    const next = roster.members.find((m) => m.baseline.address !== baseline.address);
    if (next) select(next.baseline.address);
    else {
      localStorage.removeItem(SELECTED_KEY);
      setPreview(report);
    }
  }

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
      if (outcome)
        lines = outcome.record.gesture
          ? [t(`bond.reply.${outcome.record.gesture}`)]
          : [t(`bond.emotion.${resultOf(outcome.record)}`), ...lines];
      if (demo.phase === "opening" && previousReplay) lines.unshift(t(`bond.greet.${bond.stage}`));
      if (demo.phase === "reply" && reply && !reply.line && previousReplay)
        lines.unshift(t(`bond.greet.${bond.stage}`));
    } else {
      lines = moodLines(shown, i18n, watching);
      if (previousReplay && shown.mood.health === "ok")
        lines.unshift(t(lastGesture ? `bond.remember.${lastGesture}` : `bond.greet.${bond.stage}`));
      else if (justScouted) lines.unshift(...introLines(shown, i18n));
    }
  }

  // 台詞を打ち直すのは、話の中身が変わったときだけ（銘柄、導入か状況か、体調、デモの進み）。
  // 言語の切り替えや、変化のない定期確認では打ち直さない
  const animationKey = shown
    ? `${shown.snapshot.address}|${demo ? `replay:${demo.phase}` : justScouted ? "intro" : "status"}|${shown.mood.health}|${shown.mood.alerts.length}|${replyPending}|${outcome?.record.gesture ?? ""}`
    : "";

  return (
    <Stack
      className="c--app"
      data-browsing={browsing ? "" : undefined}
      data-welcome={shown || browsing ? undefined : ""}
      g="30"
      p="30"
    >
      <style>{characterCss}</style>
      <PageBackdrop
        params={shown && !browsing ? stageParams(shown) : IDLE_PARAMS}
        burstAt={burstAt}
      />
      <Flex as="header" jc="between" ai="center" fxw="wrap" g="20">
        <Lism as="h1" fz="xl" fw="bold">
          {t("app.title")}
        </Lism>
        <Cluster g="20">
          {!browsing && !demo && shown && (
            <a className="c--button" href="#discover">
              {t("browse.title")}
            </a>
          )}
          {!browsing && <WalletChip token={tokenView} state={balance} />}
          <HeaderMenu />
        </Cluster>
      </Flex>

      {error && (
        <Text as="p" role="alert" className="c--error">
          {t(errorKey(error), { code: error.code ?? "" })}
        </Text>
      )}

      {browsing ? (
        <Discovery
          training={page === "#practice"}
          members={roster.members}
          busy={busy || push.busy}
          onScout={onScout}
          onOpen={openReport}
          onAdd={(found) => {
            setDemo(null);
            roster.add(found);
            select(found.snapshot.address);
          }}
        />
      ) : (
        <>
          {!demo && roster.members.length > 0 && (
            <Roster
              members={roster.members}
              selected={selected}
              target={push.target}
              busy={busy || push.busy}
              onSelect={select}
              onAdd={() => {
                location.hash = "discover";
              }}
              onRetry={onScout}
            />
          )}
          {network === "devnet" && !demo && <RetreatPanel network="devnet" balance={balance} />}

          {!demo && member?.failed && (
            <Flex ai="center" g="10">
              <Text role="alert">
                {t("roster.failed")}
                {report && ` · ${i18n.dateTime(report.snapshot.fetchedAt)}`}
              </Text>
              <button
                type="button"
                className="c--button c--button--sub"
                disabled={busy || push.busy}
                onClick={() => onScout(member.baseline.address)}
              >
                {t("roster.retry")}
              </button>
              {!report && (
                <button
                  type="button"
                  className="c--button c--button--sub"
                  disabled={busy || push.busy}
                  onClick={release}
                >
                  {t("button.release")}
                </button>
              )}
            </Flex>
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
                  <BondBar
                    key={shown.snapshot.address}
                    report={shown}
                    bond={bond}
                    celebrate={celebrate}
                  />
                  <Stage
                    key={animationKey}
                    canCheer={!demo && shown.mood.health === "ok"}
                    character={{
                      ...toCharacterInput(shown),
                      ...(reaction && REPLAY_REACTIONS[reaction]),
                      ...moodPose,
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
                {outcome?.saved && (
                  <AfterScene bond={bond} record={outcome.record} onGesture={spendTime} />
                )}
                {demo && (
                  <Cluster g="10">
                    {outcome && report && (
                      <button
                        type="button"
                        className="c--button"
                        onClick={() => startReplay(report.snapshot)}
                      >
                        {t("bond.again")}
                      </button>
                    )}
                    <button className="c--button" type="button" onClick={() => setDemo(null)}>
                      {t("button.demoEnd")}
                    </button>
                  </Cluster>
                )}
              </Stack>
              <Stack isSide g="20">
                <Profile
                  report={shown}
                  comparison={demo || peer?.address === selected ? null : peer}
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
                          disabled: push.busy || busy,
                          notifications: (
                            <>
                              {registered && baseline && (
                                <Stack g="5">
                                  {push.available || notified ? (
                                    <button
                                      type="button"
                                      className="c--button c--button--sub"
                                      disabled={busy || push.busy || (push.denied && !notified)}
                                      onClick={() =>
                                        notified ? void push.disable() : push.enable(baseline)
                                      }
                                    >
                                      {t(
                                        notified
                                          ? "push.disable"
                                          : push.target
                                            ? "roster.switch"
                                            : "push.enable",
                                      )}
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
                {!member?.failed &&
                  !demo &&
                  shown.snapshot.address !== "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" && (
                    <TradePanel
                      key={`${shown.snapshot.address}|${connected?.account.address}`}
                      snapshot={shown.snapshot}
                      network={network}
                      suggestRetreat={shown.mood.suggestRetreat}
                      balance={balance}
                    />
                  )}
                <ReplayJournal name={shown.snapshot.name} records={journal} />
              </Stack>
            </WithSide>
          ) : member?.failed ? null : member ? (
            <Text role="status">{t("roster.loading")}</Text>
          ) : (
            <WelcomeStage />
          )}
        </>
      )}
      <Text as="p" fz="xs" c="text-2" className="c--app_end">
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
          Data provided by CoinGecko
        </a>
      </Text>
    </Stack>
  );
}
