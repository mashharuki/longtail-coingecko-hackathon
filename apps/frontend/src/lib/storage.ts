import { type TokenSnapshot, tokenSnapshotSchema } from "core";
import { z } from "zod";

const KEY = "oshi-scout:v1";
const stored = z.object({ baseline: tokenSnapshotSchema });

/** 推しは1体だけ。登録時の TokenSnapshot を比較の基準として持つ。 */
export function loadOshi(storage: Pick<Storage, "getItem">): TokenSnapshot | null {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  try {
    const parsed = stored.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.baseline : null;
  } catch {
    return null;
  }
}

export function saveOshi(storage: Pick<Storage, "setItem">, baseline: TokenSnapshot): void {
  storage.setItem(KEY, JSON.stringify({ baseline }));
}

export function clearOshi(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(KEY);
}

const WALLET_KEY = "oshi-scout:wallet";

/** 最後につないだウォレットの名前。次に開いたとき、確認なしでつなぎ直すのに使う（アドレスは保存しない）。 */
export function loadWalletName(storage: Pick<Storage, "getItem">): string | null {
  return storage.getItem(WALLET_KEY) || null;
}

export function saveWalletName(storage: Pick<Storage, "setItem">, name: string): void {
  storage.setItem(WALLET_KEY, name);
}

export function clearWalletName(storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(WALLET_KEY);
}
