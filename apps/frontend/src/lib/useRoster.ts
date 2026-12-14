import { computeMood, type TokenSnapshot } from "core";
import { useEffect, useRef, useState } from "react";
import { healthCheck } from "./api.ts";
import type { Report } from "./report.ts";
import { loadRoster, saveRoster } from "./storage.ts";

export interface Member {
  baseline: TokenSnapshot;
  report?: Report;
  failed?: boolean;
}

function withBaseline(report: Report, baseline: TokenSnapshot): Report {
  return { ...report, mood: computeMood(report.personality, baseline, report.snapshot) };
}

export function useRoster() {
  const [members, setMembers] = useState<Member[]>(() =>
    loadRoster(localStorage).map((baseline) => ({ baseline })),
  );
  const baselines = useRef(members.map((m) => m.baseline));

  // 登録の増減や選択では全員を再取得しない。同時に問い合わせる銘柄は2つまで。
  useEffect(() => {
    let stopped = false;
    let running = false;
    async function refresh() {
      if (running || document.hidden) return;
      running = true;
      const pending = [...baselines.current];
      async function worker() {
        while (!stopped) {
          const baseline = pending.shift();
          if (!baseline) return;
          if (!baselines.current.includes(baseline)) continue;
          const res = await healthCheck(baseline);
          if (stopped) return;
          setMembers((list) =>
            list.map((m) =>
              m.baseline !== baseline
                ? m
                : res.ok && res.report.snapshot.address === baseline.address
                  ? { baseline, report: res.report }
                  : { ...m, failed: true },
            ),
          );
        }
      }
      try {
        await Promise.all([worker(), worker()]);
      } finally {
        running = false;
      }
    }
    const initial = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function persist(next: TokenSnapshot[]) {
    saveRoster(localStorage, next);
    baselines.current = next;
  }

  function add(report: Report) {
    const baseline = report.snapshot;
    if (baselines.current.some((b) => b.address === baseline.address)) return;
    persist([...baselines.current, baseline]);
    setMembers((list) => [...list, { baseline, report: withBaseline(report, baseline) }]);
  }

  function remove(address: string) {
    persist(baselines.current.filter((b) => b.address !== address));
    setMembers((list) => list.filter((m) => m.baseline.address !== address));
  }

  function update(report: Report) {
    setMembers((list) =>
      list.map((m) =>
        m.baseline.address === report.snapshot.address
          ? { baseline: m.baseline, report: withBaseline(report, m.baseline) }
          : m,
      ),
    );
  }
  return { members, add, remove, update };
}
