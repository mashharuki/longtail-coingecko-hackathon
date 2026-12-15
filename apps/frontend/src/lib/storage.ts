import { type TokenSnapshot, tokenSnapshotSchema } from "core";
import { z } from "zod";
import { type Gesture, type ReplayRecord, replayRecordSchema } from "./demo.ts";

const KEY = "oshi-scout:v1";
const stored = z.object({
  baseline: tokenSnapshotSchema,
  others: z.array(tokenSnapshotSchema).default([]),
});

/** 従来の1人分の保存データは others がない。登録時の基準値は更新時にも維持する。 */
export function loadRoster(storage: Pick<Storage, "getItem">): TokenSnapshot[] {
  try {
    const { baseline, others } = stored.parse(JSON.parse(storage.getItem(KEY) ?? "null"));
    return [baseline, ...others].filter(
      (item, i, all) => all.findIndex((x) => x.address === item.address) === i,
    );
  } catch {
    return [];
  }
}

export function saveRoster(
  storage: Pick<Storage, "setItem" | "removeItem">,
  members: TokenSnapshot[],
) {
  const [baseline, ...others] = members;
  if (baseline) storage.setItem(KEY, JSON.stringify({ baseline, others }));
  else storage.removeItem(KEY);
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

const REPLAY_KEY = "oshi-scout:replays:v1:";
const replayRecordsSchema = z.array(replayRecordSchema);

export function loadReplayRecords(
  storage: Pick<Storage, "getItem">,
  address: string,
): ReplayRecord[] {
  try {
    const raw = storage.getItem(REPLAY_KEY + address);
    if (!raw) return [];
    const parsed = replayRecordsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function saveReplayRecord(
  storage: Pick<Storage, "getItem" | "setItem">,
  address: string,
  record: ReplayRecord,
): boolean {
  try {
    const records = loadReplayRecords(storage, address);
    storage.setItem(REPLAY_KEY + address, JSON.stringify([record, ...records]));
    return true;
  } catch {
    return false;
  }
}

// 結果を表示したあと、一度だけ同じ記録に会話を追加する。
export function saveGesture(
  storage: Pick<Storage, "getItem" | "setItem">,
  address: string,
  finishedAt: string,
  gesture: Gesture,
) {
  const records = loadReplayRecords(storage, address);
  const latest = records[0];
  if (!latest || latest.finishedAt !== finishedAt || latest.gesture) return false;
  try {
    storage.setItem(
      REPLAY_KEY + address,
      JSON.stringify([{ ...latest, gesture }, ...records.slice(1)]),
    );
    return true;
  } catch {
    return false;
  }
}
