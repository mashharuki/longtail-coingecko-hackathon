import { Cluster, Flex, Lism, Stack, Text } from "lism-css/react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/react.tsx";
import { scout } from "../lib/api.ts";
import { moodLines } from "../lib/dialogue.ts";
import { picks, practice } from "../lib/discovery.ts";
import { type Report, toCharacterInput } from "../lib/report.ts";
import type { Member } from "../lib/useRoster.ts";
import { ScoutForm } from "./ScoutForm.tsx";
import { IdolPortrait } from "./Stage.tsx";

const cache = new Map<string, { report: Report; loaded: number }>();
function recent(address: string) {
  const entry = cache.get(address);
  return entry && Date.now() - entry.loaded < 60_000 ? entry.report : undefined;
}

function usePicks(members: Member[]) {
  // 登録済み銘柄は見守りの定期取得を共有し、カード側での二重取得を避ける。
  const watched = useRef(members);
  useEffect(() => {
    watched.current = members;
  }, [members]);
  const [results, setResults] = useState<Record<string, Report | null>>({});
  const [requests, setRequests] = useState(() => [...picks]);
  useEffect(() => {
    let stopped = false;
    const queue = [...requests];
    async function worker() {
      while (!stopped) {
        const item = queue.shift();
        if (!item) return;
        const address = item[1];
        if (watched.current.some((m) => m.baseline.address === address)) continue;
        let report = recent(address);
        if (!report) {
          const res = await scout(address);
          if (res.ok && res.report.snapshot.address === address) {
            report = res.report;
            cache.set(address, { report, loaded: Date.now() });
          }
        }
        if (!stopped) setResults((prev) => ({ ...prev, [address]: report ?? null }));
      }
    }
    const timer = setTimeout(() => {
      void worker();
      void worker();
    }, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [requests]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setRequests([...picks]);
    };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return {
    results,
    retry: () => {
      setRequests(picks.filter(([, address]) => !results[address]));
    },
  };
}

function Practice() {
  const i18n = useI18n();
  const { t } = i18n;
  const [selected, setSelected] = useState<Report>(practice[1]);
  return (
    <Stack g="20">
      <Text className="c--demoBanner">{t("browse.simulated")}</Text>
      <div className="c--samples">
        {practice.map((r) => (
          <button
            key={r.snapshot.address}
            type="button"
            className="c--pick"
            aria-pressed={r === selected}
            onClick={() => setSelected(r)}
          >
            <div className="c--pick_art">
              <IdolPortrait portrait={toCharacterInput(r)} label="" />
            </div>
            <strong>{r.snapshot.symbol}</strong>
            <span data-status={r.mood.health}>{t(`health.${r.mood.health}`)}</span>
            <span>{i18n.signedPct(r.snapshot.priceChange.h24 ?? 0)}</span>
          </button>
        ))}
      </div>
      <Stack className="c--profile" p="20" g="10" bgc="base" bdrs="30" aria-live="polite">
        <strong>
          {selected.snapshot.symbol} · {t(`health.${selected.mood.health}`)}
        </strong>
        {moodLines(selected, i18n).map((line) => (
          <Text key={line}>{line}</Text>
        ))}
      </Stack>
    </Stack>
  );
}

interface Props {
  training: boolean;
  members: Member[];
  busy: boolean;
  onScout: (q: string) => void;
  onOpen: (report: Report) => void;
  onAdd: (report: Report) => void;
}

function Picks({ members, busy, onScout, onOpen, onAdd }: Props) {
  const { t, price, signedPct } = useI18n();
  const { results, retry } = usePicks(members);
  return (
    <Stack g="20">
      <Flex ai="center" fxw="wrap" jc="between" g="10">
        <Text fz="s">{t("browse.hint")}</Text>
        <ScoutForm busy={busy} onScout={onScout} />
      </Flex>
      <div className="c--picks">
        {picks.map(([symbol, address]) => {
          const member = members.find((m) => m.baseline.address === address);
          const r = member ? (member.failed ? null : member.report) : results[address];
          if (!r)
            return (
              <div key={address} className="c--pick c--pick--pending">
                <strong>{symbol}</strong>
                <span>{t(r === null ? "roster.failed" : "roster.loading")}</span>
                {r === null && (
                  <button
                    className="c--button c--button--sub"
                    type="button"
                    onClick={() => (member ? onScout(address) : retry())}
                  >
                    {t("roster.retry")}
                  </button>
                )}
              </div>
            );
          const s = r.snapshot;
          const move = s.priceChange.h24;
          return (
            <article key={address} className="c--pick">
              <button
                type="button"
                disabled={busy}
                className="c--pick_view"
                onClick={() => onOpen(r)}
                title={address}
              >
                <div className="c--pick_art">
                  <IdolPortrait portrait={toCharacterInput(r)} label="" />
                  <span data-status={r.mood.health}>{t(`health.${r.mood.health}`)}</span>
                </div>
                <strong>{s.symbol}</strong>
                <small>{s.name}</small>
                <small>
                  {address.slice(0, 4)}…{address.slice(-4)}
                </small>
                <span className="c--pick_quote">
                  {s.priceUsd === null ? "—" : price(s.priceUsd)}{" "}
                  <b data-trend={move ? (move > 0 ? "up" : "down") : undefined}>
                    {move == null ? "—" : signedPct(move)}
                  </b>
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                className={member ? "c--button c--button--sub" : "c--button"}
                onClick={() => (member ? onOpen(r) : onAdd(r))}
              >
                {member ? "✓ " : "＋ "}
                {t(member ? "browse.saved" : "roster.add")}
              </button>
            </article>
          );
        })}
      </div>
    </Stack>
  );
}

export function Discovery(props: Props) {
  const { t } = useI18n();
  return (
    <Stack as="main" g="20">
      <Flex jc="between" ai="center" fxw="wrap" g="10">
        <Lism as="h2" fz="xl" fw="bold">
          {t(props.training ? "browse.training" : "browse.title")}
        </Lism>
        <Cluster g="10">
          <a className="c--button c--button--sub" href={props.training ? "#discover" : "#practice"}>
            {t(props.training ? "browse.title" : "browse.training")}
          </a>
          <a className="c--button" href="#home">
            {props.members.length
              ? `${t("roster.title")} · ${props.members.length}`
              : t("browse.home")}
          </a>
        </Cluster>
      </Flex>
      {props.training ? <Practice /> : <Picks {...props} />}
    </Stack>
  );
}
