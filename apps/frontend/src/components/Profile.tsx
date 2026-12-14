import type { TokenSnapshot } from "core";
import { Cluster, Lism, Stack, Text } from "lism-css/react";
import type { ReactNode } from "react";
import type { I18n } from "../i18n/i18n.ts";
import type { MessageKey } from "../i18n/messages.ts";
import { useI18n } from "../i18n/react.tsx";
import { formatEvidence } from "../lib/evidence.ts";
import type { Report } from "../lib/report.ts";

interface Actions {
  watching: boolean;
  onToggleWatch: () => void;
  onReplay: () => void;
  disabled?: boolean;
  notifications?: ReactNode;
}

interface Props {
  report: Report;
  comparison: TokenSnapshot | null;
  actions?: Actions;
  notice?: ReactNode;
}

const liquidityAmount = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

function marketRows(snapshot: TokenSnapshot, i18n: I18n) {
  const { liquidityUsd, priceChange, top10HolderPct } = snapshot;
  const noData = i18n.t("value.noData");
  return {
    liquidity: liquidityUsd === null ? noData : liquidityAmount.format(liquidityUsd),
    move: priceChange.h24 === null ? noData : i18n.signedPct(priceChange.h24),
    concentration: top10HolderPct === null ? noData : i18n.pct(top10HolderPct),
  } as const;
}

function profileCue({ snapshot, mood, personality }: Report, peer: TokenSnapshot | null) {
  if (mood.health !== "ok") return "alert";
  if (peer) {
    const { liquidityUsd, priceChange, top10HolderPct } = snapshot;
    if (
      liquidityUsd !== null &&
      peer.liquidityUsd !== null &&
      peer.liquidityUsd > 0 &&
      liquidityUsd <= peer.liquidityUsd / 2
    )
      return "shallower";
    if (
      priceChange.h24 !== null &&
      peer.priceChange.h24 !== null &&
      Math.abs(priceChange.h24) >= Math.abs(peer.priceChange.h24) + 10
    )
      return "largerMove";
    if (
      top10HolderPct !== null &&
      peer.top10HolderPct !== null &&
      top10HolderPct >= peer.top10HolderPct + 10
    )
      return "moreConcentrated";
  }
  const { shy, moody, selfish } = personality.traits;
  if (shy >= 0.7) return "thin";
  if (moody >= 0.7) return "volatile";
  if (selfish >= 0.7) return "concentrated";
  return "watch";
}

export function Profile({ report, comparison, actions, notice }: Props) {
  const i18n = useI18n();
  const { t } = i18n;
  const { personality, snapshot } = report;
  const current = marketRows(snapshot, i18n);
  const previous = comparison ? marketRows(comparison, i18n) : null;
  const cue = profileCue(report, comparison);
  const marketKeys = ["liquidity", "move", "concentration"] as const;
  const ticker = (token: TokenSnapshot) =>
    comparison?.symbol === snapshot.symbol
      ? `${token.symbol} · ${token.address.slice(-4)}`
      : token.symbol;

  const watch = {
    label: t(actions?.watching ? "button.release" : "profile.watch"),
    onClick: actions?.onToggleWatch,
  };
  const replay = {
    label: t("profile.practice"),
    onClick: actions?.onReplay,
  };
  const buttons = cue === "watch" && !actions?.watching ? [watch, replay] : [replay, watch];
  const cueKey: MessageKey =
    cue === "watch" && actions?.watching ? "profile.watching" : `profile.cue.${cue}`;

  return (
    <Stack
      as="section"
      aria-labelledby="profile-heading"
      className="c--profile"
      g="15"
      p="25"
      bdrs="30"
      bgc="base"
    >
      <Lism id="profile-heading" as="h2" fz="l" fw="bold">
        {t(actions ? "profile.title" : "profile.replay")}
      </Lism>
      <div className="c--ticker">
        <strong>
          {snapshot.symbol} {snapshot.priceUsd !== null && i18n.price(snapshot.priceUsd)}
        </strong>
        <span data-status={report.mood.health}>{t(`health.${report.mood.health}`)}</span>
      </div>
      {notice}
      <table className="c--profile_table" aria-labelledby="profile-heading">
        {comparison && (
          <thead>
            <tr>
              <th scope="col">{t("profile.metric")}</th>
              <th scope="col">{ticker(snapshot)}</th>
              <th scope="col">{ticker(comparison)}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {marketKeys.map((metric) => (
            <tr key={metric}>
              <th scope="row">{t(`profile.metric.${metric}`)}</th>
              <td>
                <strong>{current[metric]}</strong>
              </td>
              {previous && <td>{previous[metric]}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      {actions && (
        <>
          <Text>{t(cueKey, { peer: comparison ? ticker(comparison) : "" })}</Text>
          <Cluster g="10">
            {buttons.map(({ label, onClick }, i) => (
              <button
                key={label}
                className={i === 0 ? "c--button" : "c--button c--button--sub"}
                type="button"
                disabled={actions.disabled}
                onClick={onClick}
              >
                {label}
              </button>
            ))}
          </Cluster>
          {actions.notifications}
          {!comparison && (
            <Text fz="xs" c="text-2">
              {t("profile.compareHint")}
            </Text>
          )}
        </>
      )}

      <Stack g="10" className="c--traits">
        <strong>{t("browse.traits")}</strong>
        {personality.evidence.map((e) => {
          const known = e.values.some((v) => v !== null);
          const label = t(`trait.${e.trait}.name`);
          return (
            <div key={e.trait} className="c--trait" data-trait={e.trait}>
              <strong>{label}</strong>
              {known ? (
                <>
                  <meter min={0} max={1} value={e.score} aria-label={label} />
                  <b>{i18n.ratio(e.score)}</b>
                </>
              ) : (
                <span>—</span>
              )}
              <small>
                {t(`trait.${e.trait}.label`)} · {formatEvidence(e, i18n)}
              </small>
            </div>
          );
        })}
      </Stack>
      <details className="c--profile_details">
        <summary>{t("profile.details")}</summary>
        <Stack as="ul" g="15" mt="15">
          {personality.evidence.map((e) => (
            <Stack as="li" key={e.trait} g="5">
              <Text fz="s" fw="bold">
                {t(`trait.${e.trait}.name`)}
              </Text>
              <Lism as="code" fz="2xs" c="text-2" className="c--profile_source">
                {e.source}
              </Lism>
            </Stack>
          ))}
        </Stack>
        <Text mt="15" fz="xs" c="text-2">
          {t("profile.fetched", { time: i18n.dateTime(snapshot.fetchedAt) })}
        </Text>
        {comparison && (
          <Text fz="xs" c="text-2">
            {t("profile.peerFetched", {
              peer: ticker(comparison),
              time: i18n.dateTime(comparison.fetchedAt),
            })}
          </Text>
        )}
      </details>
    </Stack>
  );
}
