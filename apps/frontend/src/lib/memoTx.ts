import { base58Decode } from "./base58.ts";

/** SPL Memo v2。署名した人と、書いた文字列を、取引の記録に残すだけで、トークンも SOL も動かさない。 */
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

function key32(text: string, what: string): Uint8Array {
  const bytes = base58Decode(text);
  if (bytes.length !== 32) throw new Error(`${what} must be 32 bytes, got ${bytes.length}`);
  return bytes;
}

/** compact-u16（Solana の長さの表し方）。この取引で使う小さい値だけ。 */
function compactU16(n: number): number[] {
  if (n < 0 || n >= 0x4000) throw new Error(`length out of range: ${n}`);
  return n < 0x80 ? [n] : [(n & 0x7f) | 0x80, n >> 7];
}

/**
 * 署名前の legacy 取引（バイト列）。手数料を払う署名者は `payer` の 1 人だけ。
 * 署名の欄は 0 で埋めてあり、ウォレットが署名して置き換える。
 */
export function buildMemoTransaction(input: {
  payer: string;
  blockhash: string;
  memo: string;
}): Uint8Array {
  const payer = key32(input.payer, "payer");
  const program = key32(MEMO_PROGRAM, "memo program");
  const blockhash = key32(input.blockhash, "blockhash");
  const data = new TextEncoder().encode(input.memo);

  const message = [
    // ヘッダー：署名が必要な数 1、読み取り専用の署名者 0、読み取り専用の署名なし 1（Memo プログラム）
    1,
    0,
    1,
    ...compactU16(2),
    ...payer,
    ...program,
    ...blockhash,
    ...compactU16(1), // 命令は 1 つ
    1, // プログラムの番号（アカウント一覧の 1 番目 = Memo）
    ...compactU16(1),
    0, // 渡すアカウントは、署名者（payer）だけ
    ...compactU16(data.length),
    ...data,
  ];
  return Uint8Array.from([...compactU16(1), ...new Array<number>(64).fill(0), ...message]);
}
