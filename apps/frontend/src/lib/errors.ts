import type { MessageKey } from "../i18n/messages.ts";

/** 画面に出す文言は持たない。種別だけを返し、言語ごとの文言は UI が辞書から引く。 */
type ErrorKind =
  | "funds"
  | "network"
  | "notFound"
  | "scoutFailed"
  | "noRoute"
  | "rateLimited"
  | "config"
  | "badInput"
  | "orderFailed"
  | "executeFailed"
  | "swapFailed"
  | "rejected"
  | "testTxFailed"
  | "devnetSolShort"
  | "noTestPool"
  | "walletConnect";

export interface AppError {
  kind: ErrorKind;
  /** swapFailed のときの Jupiter の失敗コード */
  code?: string;
}

export const errorKey = (e: AppError): MessageKey => `err.${e.kind}`;

/** 売却の注文が失敗したときの HTTP ステータスから種別を決める。 */
export function orderError(status: number): AppError {
  const kinds: Record<number, ErrorKind> = {
    400: "badInput",
    422: "noRoute",
    429: "rateLimited",
    500: "config",
  };
  return { kind: kinds[status] ?? "orderFailed" };
}

/** 売却の実行が失敗したとき。サーバーは「swap failed (code -1004)」の形でコードを返す。 */
export function executeError(status: number, serverMessage: string | undefined): AppError {
  const code = serverMessage?.match(/code (-?\d+)/)?.[1];
  if (code) return { kind: "swapFailed", code };
  if (status === 429) return { kind: "rateLimited" };
  if (status === 500) return { kind: "config" };
  return { kind: "executeFailed" };
}
