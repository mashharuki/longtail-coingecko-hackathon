import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { detectNetwork, type Network } from "../lib/network.ts";

const KEY = "oshi-scout:network";

interface Value {
  network: Network;
  setNetwork: (network: Network) => void;
}

const Ctx = createContext<Value | null>(null);

/** どのネットワークに出すか。選択は保存する。既定と、壊れた値は mainnet。 */
export function NetworkProvider({ children }: { children: ReactNode }) {
  const [network, setState] = useState<Network>(() => detectNetwork(localStorage.getItem(KEY)));
  const value = useMemo<Value>(
    () => ({
      network,
      setNetwork: (next) => {
        localStorage.setItem(KEY, next);
        setState(next);
      },
    }),
    [network],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNetwork(): Value {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNetwork must be used inside NetworkProvider");
  return v;
}
