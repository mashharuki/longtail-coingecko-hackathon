import { useEffect, useState } from "react";
import { swapAvailable } from "./api.ts";

/** 売買が使えるか。確認中と確認できなかったときは null（止めずに、取引の側で失敗を伝える）。 */
export function useSwapAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void swapAvailable().then((v) => {
      if (active) setAvailable(v);
    });
    return () => {
      active = false;
    };
  }, []);
  return available;
}
