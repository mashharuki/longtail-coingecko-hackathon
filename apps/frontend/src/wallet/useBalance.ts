import { useCallback, useEffect, useState } from "react";
import { type Balance, fetchBalance } from "../lib/balance.ts";
import type { Network } from "../lib/network.ts";

const POLL_MS = 60_000;

export interface BalanceState {
  /** 確認できたときだけ。失敗したら null（古い値を残さない） */
  balance: Balance | null;
  loading: boolean;
  failed: boolean;
  refresh: () => void;
}

/** つないだウォレットの残高。つないだとき、ネットワークや銘柄を切り替えたとき、1 分ごとに取り直す。 */
export function useBalance(owner: string | null, network: Network, mint: string | null) {
  const [state, setState] = useState<Omit<BalanceState, "refresh">>({
    balance: null,
    loading: false,
    failed: false,
  });
  const [tick, setTick] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick は「いま取り直す」の合図
  useEffect(() => {
    if (!owner) {
      setState({ balance: null, loading: false, failed: false });
      return;
    }
    let cancelled = false;
    const run = async () => {
      setState((s) => ({ ...s, loading: true }));
      const res = await fetchBalance({ network, owner, mint });
      if (cancelled) return;
      setState(
        res.ok
          ? { balance: res.balance, loading: false, failed: false }
          : { balance: null, loading: false, failed: true },
      );
    };
    setState({ balance: null, loading: true, failed: false });
    void run();
    const timer = setInterval(run, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [owner, network, mint, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, refresh } satisfies BalanceState;
}
