import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { base58Decode, base58Encode } from "../src/lib/base58.ts";
import { buildMemoTransaction, MEMO_PROGRAM } from "../src/lib/memoTx.ts";

const PAYER = "AHzD1qr4c1EUppf55kxLTXf5zPdRLE9RpRwYxwwQMpnU";
// 1..32 の 32 バイトを blockhash の代わりにする（形だけ合っていればよい）
const BLOCKHASH = base58Encode(Uint8Array.from({ length: 32 }, (_, i) => i + 1));

/** 公式ライブラリが、同じ Memo 命令から作る署名前の取引 */
function reference(memo: string): Uint8Array {
  const payer = new PublicKey(PAYER);
  const tx = new Transaction({ feePayer: payer, recentBlockhash: BLOCKHASH });
  tx.add(
    new TransactionInstruction({
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      programId: new PublicKey(MEMO_PROGRAM),
      data: Buffer.from(memo),
    }),
  );
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false });
}

describe("base58", () => {
  it("公式ライブラリの PublicKey と同じ変換になる", () => {
    for (const address of [PAYER, MEMO_PROGRAM, "11111111111111111111111111111111"]) {
      const expected = new PublicKey(address).toBytes();
      expect(base58Decode(address)).toEqual(Uint8Array.from(expected));
      expect(base58Encode(Uint8Array.from(expected))).toBe(address);
    }
  });

  it("先頭の 0 バイトは「1」になり、往復して戻る（64 バイトの署名も）", () => {
    expect(base58Encode(Uint8Array.from([0, 0, 1]))).toBe("112");
    expect(base58Decode("112")).toEqual(Uint8Array.from([0, 0, 1]));
    const signature = Uint8Array.from({ length: 64 }, (_, i) => (i * 37 + 11) % 256);
    expect(base58Decode(base58Encode(signature))).toEqual(signature);
  });

  it("使えない文字は例外にする", () => {
    expect(() => base58Decode("0OIl")).toThrow("invalid base58 character");
  });
});

describe("buildMemoTransaction", () => {
  it("公式ライブラリが作る取引と、1 バイトも違わない", () => {
    for (const memo of [
      "oshi-scout:retreat:TSLAx",
      "x",
      "推しスカウト：テスト撤退",
      "a".repeat(200),
    ]) {
      const ours = buildMemoTransaction({ payer: PAYER, blockhash: BLOCKHASH, memo });
      expect(Buffer.from(ours).toString("hex"), memo).toBe(
        Buffer.from(reference(memo)).toString("hex"),
      );
    }
  });

  it("署名の欄は 0 で埋まっている（ウォレットが署名して置き換える）", () => {
    const tx = buildMemoTransaction({ payer: PAYER, blockhash: BLOCKHASH, memo: "hi" });
    expect(tx[0]).toBe(1);
    expect([...tx.slice(1, 65)].every((b) => b === 0)).toBe(true);
  });

  it("公式ライブラリで読み戻せて、署名者・プログラム・文字列が合っている", () => {
    const tx = Transaction.from(
      buildMemoTransaction({ payer: PAYER, blockhash: BLOCKHASH, memo: "back" }),
    );
    expect(tx.feePayer?.toBase58()).toBe(PAYER);
    expect(tx.recentBlockhash).toBe(BLOCKHASH);
    expect(tx.instructions).toHaveLength(1);
    expect(tx.instructions[0]?.programId.toBase58()).toBe(MEMO_PROGRAM);
    expect(Buffer.from(tx.instructions[0]?.data ?? []).toString("utf8")).toBe("back");
  });

  it("32 バイトでないアドレスや blockhash は例外にする", () => {
    expect(() => buildMemoTransaction({ payer: "abc", blockhash: BLOCKHASH, memo: "x" })).toThrow(
      "payer must be 32 bytes",
    );
    expect(() => buildMemoTransaction({ payer: PAYER, blockhash: "abc", memo: "x" })).toThrow(
      "blockhash must be 32 bytes",
    );
  });

  it("長すぎる文字列は例外にする（長さの表し方の範囲外）", () => {
    expect(() =>
      buildMemoTransaction({ payer: PAYER, blockhash: BLOCKHASH, memo: "a".repeat(20_000) }),
    ).toThrow("length out of range");
  });
});
