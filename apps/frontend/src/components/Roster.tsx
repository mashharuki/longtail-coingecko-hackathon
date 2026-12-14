import { Flex, Lism, Stack, Text } from "lism-css/react";
import { useI18n } from "../i18n/react.tsx";
import { toCharacterInput } from "../lib/report.ts";
import type { Member } from "../lib/useRoster.ts";
import { IdolPortrait } from "./Stage.tsx";

interface Props {
  members: Member[];
  selected: string | undefined;
  target: string | undefined;
  busy: boolean;
  onSelect: (address: string) => void;
  onAdd: () => void;
  onRetry: (address: string) => void;
}

export function Roster({ members, selected, target, busy, onSelect, onAdd, onRetry }: Props) {
  const { t, price, signedPct, dateTime } = useI18n();
  return (
    <Stack as="section" g="10" aria-labelledby="lineup">
      <Flex ai="center" jc="between" fxw="wrap" g="10">
        <Lism as="h2" id="lineup" fw="bold">
          {t("roster.title")} · {members.length}
        </Lism>
        <Text fz="xs" c="text-2">
          {t("roster.hint")}
        </Text>
      </Flex>
      <div className="c--roster">
        {members.map(({ baseline, report, failed }) => {
          const { address, symbol } = baseline;
          const snapshot = report?.snapshot;
          const move = snapshot?.priceChange.h24;
          return (
            <button
              className="c--member"
              key={address}
              type="button"
              disabled={busy || (!report && !failed)}
              aria-pressed={selected === address}
              title={snapshot ? `${address} · ${dateTime(snapshot.fetchedAt)}` : address}
              onClick={() =>
                failed && selected === address ? onRetry(address) : onSelect(address)
              }
            >
              <span className="c--member_face" aria-hidden="true">
                {report ? (
                  <IdolPortrait portrait={toCharacterInput(report)} label="" />
                ) : (
                  symbol.slice(0, 1)
                )}
              </span>
              <span className="c--member_stats">
                <strong>{symbol}</strong>
                <small>
                  {address.slice(0, 4)}…{address.slice(-4)}
                </small>
                {failed ? (
                  <span>
                    {t("roster.failed")}
                    {selected === address && ` · ${t("roster.retry")}`}
                  </span>
                ) : report && snapshot ? (
                  <>
                    <span>{snapshot.priceUsd === null ? "—" : price(snapshot.priceUsd)}</span>
                    <b data-trend={move ? (move > 0 ? "up" : "down") : undefined}>
                      {move == null ? "—" : signedPct(move)}
                    </b>
                    <span data-status={report.mood.health}>
                      {t(`health.${report.mood.health}`)}
                    </span>
                  </>
                ) : (
                  t("roster.loading")
                )}
              </span>
              {target === address && (
                <span className="c--member_bell" role="img" aria-label={t("roster.notified")}>
                  🔔
                </span>
              )}
            </button>
          );
        })}
        <button type="button" className="c--member c--member--add" disabled={busy} onClick={onAdd}>
          <span aria-hidden="true">＋</span>
          {t("roster.add")}
        </button>
      </div>
    </Stack>
  );
}
