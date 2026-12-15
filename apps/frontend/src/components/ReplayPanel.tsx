import { Cluster, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useRef } from "react";
import type { I18n } from "../i18n/i18n.ts";
import { useI18n } from "../i18n/react.tsx";
import {
  REPLAY_CHOICES,
  REPLAY_DECISION_USD,
  REPLAY_START_USD,
  type Replay,
  type ReplayChoice,
  type ReplayRecord,
  replayMarketMove,
  replayQuote,
} from "../lib/demo.ts";

function resultText(record: ReplayRecord, { t, usd }: I18n) {
  const sign = record.pnlUsd > 0 ? "+" : "";
  return t("replay.result", {
    cash: usd(record.cashUsd),
    holdings: usd(record.holdingsUsd),
    pnl: sign + usd(record.pnlUsd),
  });
}

interface ReplayPanelProps {
  replay: Replay;
  replyPending: boolean;
  onAdvance: () => void;
  onChoice: (choice: ReplayChoice) => void;
}

export function ReplayPanel({ replay, replyPending, onAdvance, onChoice }: ReplayPanelProps) {
  const i18n = useI18n();
  const { t, usd, ratio } = i18n;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (replay.phase === "reply") return; // この場面では立ち絵と台詞にフォーカスする
    heading.current?.focus({ preventScroll: replay.phase !== "opening" });
  }, [replay.phase]);

  const title = t(replay.phase === "outcome" ? "replay.outcome" : "replay.title");
  return (
    <Stack
      as="section"
      aria-labelledby="replay-title"
      className="c--dialog"
      g="15"
      p="25"
      bdrs="30"
    >
      <h2 id="replay-title" ref={heading} tabIndex={-1} className="-fz:l -fw:bold">
        {title}
      </h2>
      {replay.phase === "opening" && (
        <Text>{t("replay.start", { value: usd(REPLAY_START_USD) })}</Text>
      )}
      {replay.phase === "decision" && (
        <>
          <Text>{t("replay.decision", { value: usd(REPLAY_DECISION_USD) })}</Text>
          <Text fz="s" c="text-2">
            {t("replay.estimate")}
          </Text>
          <Cluster g="10">
            {REPLAY_CHOICES.map((choice) => {
              const quote = replayQuote(choice);
              return (
                <button
                  key={choice}
                  className="c--button c--button--sub"
                  type="button"
                  onClick={() => onChoice(choice)}
                >
                  {t(`replay.choice.${choice}`)}
                  <br />
                  <small>
                    {t("replay.quote", {
                      cash: usd(quote.cashUsd),
                      remaining: ratio(quote.remaining),
                    })}
                  </small>
                </button>
              );
            })}
          </Cluster>
        </>
      )}
      {(replay.phase === "opening" || replay.phase === "reply") && (
        <Cluster g="10">
          <button className="c--button" type="button" disabled={replyPending} onClick={onAdvance}>
            {t(replay.phase === "opening" ? "replay.advance" : "replay.reveal")}
          </button>
        </Cluster>
      )}
      {replay.phase === "outcome" && (
        <Stack g="10" role="status">
          <Text>
            {t("replay.marketMove", { move: i18n.signedPct(replayMarketMove(replay.scenario)) })}
          </Text>
          <Text>{t("replay.selected", { choice: t(`replay.choice.${replay.choice}`) })}</Text>
          <Text fw="bold">{resultText(replay.record, i18n)}</Text>
          <Text fz="s">{t(replay.saved ? "replay.saved" : "replay.saveFailed")}</Text>
        </Stack>
      )}
    </Stack>
  );
}

export function ReplayJournal({ name, records }: { name: string; records: ReplayRecord[] }) {
  const i18n = useI18n();
  const { t, dateTime } = i18n;
  if (records.length === 0) return null;

  return (
    <Stack as="details" className="c--dialog" p="25" bdrs="30">
      <Lism as="summary" fw="bold">
        {t("replay.journal", { name, count: records.length })}
      </Lism>
      <Stack as="ul" g="15" mt="15">
        {records.map((record) => (
          <li key={record.finishedAt}>
            <Text fz="s">
              {t("replay.entry", {
                time: dateTime(record.finishedAt),
                choice: t(`replay.choice.${record.choice}`),
              })}
            </Text>
            <Text>{resultText(record, i18n)}</Text>
            {record.line && <Text className="c--albumLine">♡ {record.line}</Text>}
            {record.gesture && (
              <Text fz="s">
                {t(`bond.action.${record.gesture}`)} · {t(`bond.reply.${record.gesture}`)}
              </Text>
            )}
            <Text fz="s" c="text-2">
              {t(`replay.line.${record.scenario}.${record.choice}`)}
            </Text>
          </li>
        ))}
      </Stack>
    </Stack>
  );
}
