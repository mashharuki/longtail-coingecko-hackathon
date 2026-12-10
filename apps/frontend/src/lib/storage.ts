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
