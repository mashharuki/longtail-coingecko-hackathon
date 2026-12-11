import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  categorize,
  computeMood,
  computePersonality,
  hueFromAddress,
  moodSchema,
  parseLamports,
  personalitySchema,
  sellAmountRaw,
  sumTokenAccounts,
  type TokenSnapshot,
  tokenSnapshotSchema,
  toSnapshot,
  toUiAmount,
} from "../src/index.ts";
import tsla from "./fixtures/frozen/tslax.json";

const snap = (over: Partial<TokenSnapshot> = {}): TokenSnapshot => ({
  address: "So11111111111111111111111111111111111111112",
  name: "Test",
  symbol: "TST",
  decimals: 6,
  imageUrl: null,
  coingeckoCoinId: null,
  category: "other",
  fetchedAt: "2026-12-10T00:00:00Z",
  priceUsd: 1,
  liquidityUsd: 1_000_000,
  volume24hUsd: 1_000_000,
  top10HolderPct: 40,
  holderCount: 1000,
  priceChange: { h1: 0, h6: 0, h24: 0 },
  trades1h: { buys: 50, sells: 50 },
  poolCreatedAt: "2026-01-01T00:00:00Z",
  ...over,
});

describe("toSnapshot (TSLAx 実データ)", () => {
  const s = toSnapshot(tsla);

  it("スキーマを満たす", () => {
    expect(tokenSnapshotSchema.parse(s)).toEqual(s);
  });

  it("実データの値を拾う", () => {
    expect(s.symbol).toBe("TSLAx");
    expect(s.category).toBe("tokenized_stock");
    expect(s.liquidityUsd).toBeCloseTo(2_015_870.11, 1);
    expect(s.top10HolderPct).toBeCloseTo(65.9416, 4);
    expect(s.priceChange.h24).toBe(-2.98);
    expect(s.trades1h).toEqual({ buys: 188, sells: 279 });
  });

  it("形が違えば例外にする", () => {
    expect(() => toSnapshot({ ...tsla, token: { data: {} } } as never)).toThrow();
  });
});

describe("computePersonality", () => {
  it("同じ入力なら同じ結果（純粋）", () => {
    const s = toSnapshot(tsla);
    expect(computePersonality(s)).toEqual(computePersonality(s));
  });

  it("TSLAx：保有が偏り、出来高は多く、流動性は中程度", () => {
    const p = computePersonality(toSnapshot(tsla));
    expect(personalitySchema.parse(p)).toEqual(p);
    expect(p.traits.selfish).toBeGreaterThan(0.7);
    expect(p.traits.popular).toBeGreaterThan(0.7);
    expect(p.traits.shy).toBeLessThan(0.3);
    expect(p.traits.newborn).toBe(0);
    expect(p.evidence).toHaveLength(5);
    expect(p.evidence.find((e) => e.trait === "selfish")?.values).toEqual([65.9416]);
  });

  it("流動性が浅いほど人見知り", () => {
    const shy = (liq: number) => computePersonality(snap({ liquidityUsd: liq })).traits.shy;
    expect(shy(5_000)).toBe(1);
    expect(shy(100_000)).toBeGreaterThan(shy(1_000_000));
    expect(shy(50_000_000)).toBe(0);
  });

  it("作成日が新しいほど生まれたて", () => {
    const nb = (created: string) =>
      computePersonality(snap({ poolCreatedAt: created })).traits.newborn;
    expect(nb("2026-12-10T00:00:00Z")).toBe(1);
    expect(nb("2026-11-25T00:00:00Z")).toBeCloseTo(0.5, 1);
    expect(nb("2026-01-01T00:00:00Z")).toBe(0);
  });

  it("値動きは1時間と24時間の大きい方で決まる", () => {
    const moody = (h1: number, h24: number) =>
      computePersonality(snap({ priceChange: { h1, h6: 0, h24 } })).traits.moody;
    expect(moody(-20, 0)).toBe(1);
    expect(moody(0, 1000)).toBe(1);
    expect(moody(0, 30)).toBeGreaterThan(moody(0, 10));
    expect(moody(0, 2)).toBe(0);
  });

  it("値が取れないときは0にして、表示は null", () => {
    const p = computePersonality(
      snap({ liquidityUsd: null, top10HolderPct: null, poolCreatedAt: null }),
    );
    expect(p.traits.shy).toBe(0);
    expect(p.traits.selfish).toBe(0);
    expect(p.traits.newborn).toBe(0);
    expect(p.evidence.find((e) => e.trait === "shy")?.values).toEqual([null]);
  });

  it("色相は 0〜360 で、アドレスごとに固定", () => {
    const h = hueFromAddress("abc");
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(360);
    expect(hueFromAddress("abc")).toBe(h);
    expect(hueFromAddress("abd")).not.toBe(h);
  });
});

describe("computeMood", () => {
  const personality = (s: TokenSnapshot) => computePersonality(s);

  it("平常時は警告なし", () => {
    const s = snap();
    const m = computeMood(personality(s), s, s);
    expect(moodSchema.parse(m)).toEqual(m);
    expect(m.health).toBe("ok");
    expect(m.suggestRetreat).toBe(false);
    expect(m.expression).toBe("normal");
  });

  it("前回がなければ流動性の判定はしない", () => {
    const s = snap();
    expect(computeMood(personality(s), null, s).alerts).toEqual([]);
  });

  it("流動性が3割減ると warning、5割減ると critical で撤退提案", () => {
    const prev = snap({ liquidityUsd: 1_000_000 });
    const warn = snap({ liquidityUsd: 650_000 });
    const crit = snap({ liquidityUsd: 400_000 });
    const w = computeMood(personality(warn), prev, warn);
    expect(w.health).toBe("warning");
    expect(w.suggestRetreat).toBe(false);
    expect(w.expression).toBe("anxious");
    const c = computeMood(personality(crit), prev, crit);
    expect(c.health).toBe("critical");
    expect(c.suggestRetreat).toBe(true);
    expect(c.expression).toBe("sick");
    expect(c.alerts[0]).toMatchObject({
      kind: "liquidity_drain",
      previousUsd: 1_000_000,
      currentUsd: 400_000,
    });
    expect(c.alerts[0]).toHaveProperty("dropRatio", expect.closeTo(0.6, 5));
  });

  it("売りが偏って急落すると critical", () => {
    const prev = snap();
    const s = snap({
      trades1h: { buys: 10, sells: 90 },
      priceChange: { h1: -12, h6: -12, h24: -12 },
    });
    const m = computeMood(personality(s), prev, s);
    expect(m.alerts.map((a) => a.kind)).toEqual(["heavy_selling"]);
    expect(m.suggestRetreat).toBe(true);
    expect(m.expression).toBe("teary");
  });

  it("約定が少ないときは売り偏りを見ない", () => {
    const s = snap({ trades1h: { buys: 1, sells: 9 }, priceChange: { h1: -20, h6: 0, h24: 0 } });
    expect(computeMood(personality(s), null, s).alerts).toEqual([]);
  });

  it("上昇なら笑顔かドヤ顔、出来高が少なければ眠そう", () => {
    const up = (h24: number) => {
      const s = snap({ priceChange: { h1: 0, h6: 0, h24 } });
      return computeMood(personality(s), null, s).expression;
    };
    expect(up(15)).toBe("smile");
    expect(up(60)).toBe("smug");
    const quiet = snap({ volume24hUsd: 50_000 });
    expect(computeMood(personality(quiet), null, quiet).expression).toBe("sleepy");
  });

  it("TSLAx の実データ：売り60%・-0.31% は警告にならない", () => {
    const s = toSnapshot(tsla);
    const m = computeMood(computePersonality(s), null, s);
    expect(m.alerts).toEqual([]);
    expect(m.suggestRetreat).toBe(false);
  });
});

describe("price_drop（登録時からの値下がり）", () => {
  const personality = (s: TokenSnapshot) => computePersonality(s);
  const base = snap({ priceUsd: 1 });
  const at = (price: number | null) => {
    const curr = snap({ priceUsd: price });
    return computeMood(personality(curr), base, curr);
  };

  it("10% 下がると warning、20% 下がると critical（撤退を提案）", () => {
    const warn = at(0.88);
    expect(warn.health).toBe("warning");
    expect(warn.suggestRetreat).toBe(false);
    expect(warn.alerts[0]).toMatchObject({ kind: "price_drop", severity: "warning" });

    const crit = at(0.7);
    expect(crit.health).toBe("critical");
    expect(crit.suggestRetreat).toBe(true);
    expect(crit.expression).toBe("teary");
    expect(crit.alerts[0]).toMatchObject({
      kind: "price_drop",
      severity: "critical",
      previousUsd: 1,
      currentUsd: 0.7,
    });
    expect(crit.alerts[0]).toHaveProperty("dropRatio", expect.closeTo(0.3, 5));
  });

  it("下がっていない・少ししか下がっていないときは何も出ない", () => {
    expect(at(1).alerts).toEqual([]);
    expect(at(1.5).alerts).toEqual([]);
    expect(at(0.95).alerts).toEqual([]);
  });

  it("境界：ちょうど 10% で warning、ちょうど 20% で critical", () => {
    expect(at(0.9).alerts[0]).toMatchObject({ severity: "warning" });
    expect(at(0.8).alerts[0]).toMatchObject({ severity: "critical" });
  });

  it("基準（登録時）がなければ見ない。価格が取れないときも見ない", () => {
    const s = snap({ priceUsd: 0.1 });
    expect(computeMood(personality(s), null, s).alerts).toEqual([]);
    expect(at(null).alerts).toEqual([]);
    const noBasePrice = snap({ priceUsd: null });
    const curr = snap({ priceUsd: 0.5 });
    expect(computeMood(personality(curr), noBasePrice, curr).alerts).toEqual([]);
  });

  it("ごく小さい価格（ロングテールの銘柄）でも、割合で判定する", () => {
    const small = snap({ priceUsd: 0.000_012_3 });
    const curr = snap({ priceUsd: 0.000_009 });
    const m = computeMood(personality(curr), small, curr);
    expect(m.alerts[0]).toMatchObject({ kind: "price_drop", severity: "critical" });
  });

  it("流動性の急減と同時に起きたら、どちらも警告に出る", () => {
    const prev = snap({ priceUsd: 1, liquidityUsd: 1_000_000 });
    const curr = snap({ priceUsd: 0.7, liquidityUsd: 400_000 });
    const kinds = computeMood(personality(curr), prev, curr).alerts.map((a) => a.kind);
    expect(kinds).toEqual(["liquidity_drain", "price_drop"]);
  });
});

describe("categorize", () => {
  it("カテゴリ名から分類する", () => {
    expect(categorize(["Tokenized Stocks"], ["tokenized-stocks"])).toBe("tokenized_stock");
    expect(categorize(["Stablecoin"], [])).toBe("stable");
    expect(categorize(["Solana Meme"], ["solana-meme"])).toBe("meme");
    expect(categorize(["Decentralized Exchange (DEX)"], [])).toBe("defi");
    expect(categorize([], [])).toBe("other");
  });
});

describe("実データ fixture（packages/core/test/fixtures/real）", () => {
  const dir = new URL("./fixtures/real/", import.meta.url);
  const files = Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), "utf8")) as unknown]),
  );

  it("10銘柄を読め、どれも範囲内の性格と機嫌になる", () => {
    const entries = Object.entries(files);
    expect(entries.length).toBeGreaterThanOrEqual(1);
    for (const [name, raw] of entries) {
      const s = toSnapshot(raw as never);
      const p = computePersonality(s);
      const m = computeMood(p, null, s);
      expect(personalitySchema.safeParse(p).success, name).toBe(true);
      expect(moodSchema.safeParse(m).success, name).toBe(true);
    }
  });
});

describe("sellAmountRaw", () => {
  it("TSLAx（小数8桁・約 $349）の $3 分を最小単位で返す", () => {
    const s = toSnapshot(tsla);
    const raw = sellAmountRaw(s, 3);
    // 3 / 348.6 ≒ 0.0086 TSLAx ≒ 860,000 最小単位
    expect(raw).toBeGreaterThan(800_000n);
    expect(raw).toBeLessThan(900_000n);
  });

  it("小数9桁でも桁を保つ", () => {
    const s = snap({ priceUsd: 0.5, decimals: 9 });
    expect(sellAmountRaw(s, 3)).toBe(6_000_000_000n);
  });

  it("価格・小数桁・金額のどれかが無ければ null", () => {
    expect(sellAmountRaw(snap({ priceUsd: null }), 3)).toBeNull();
    expect(sellAmountRaw(snap({ decimals: null }), 3)).toBeNull();
    expect(sellAmountRaw(snap(), 0)).toBeNull();
    expect(sellAmountRaw(snap({ priceUsd: 1e12 }), 3)).toBeNull();
  });
});

describe("残高（RPC の応答の読み取り）", () => {
  const acct = (amount: string, decimals = 6) => ({
    account: { data: { parsed: { info: { tokenAmount: { amount, decimals } } } } },
  });

  it("getBalance の応答から lamports を取り出す", () => {
    expect(parseLamports({ result: { value: 480434661 } })).toBe(480434661n);
    expect(parseLamports({ result: { value: 0 } })).toBe(0n);
  });

  it("口座が複数あれば合計し、無ければ 0（小数桁は不明）", () => {
    expect(sumTokenAccounts({ result: { value: [acct("1500000"), acct("500000")] } })).toEqual({
      amount: 2_000_000n,
      decimals: 6,
    });
    expect(sumTokenAccounts({ result: { value: [] } })).toEqual({ amount: 0n, decimals: null });
  });

  it("大きな数量も桁あふれせずに合計できる", () => {
    const big = "123456789012345678901234";
    expect(sumTokenAccounts({ result: { value: [acct(big, 9), acct("1", 9)] } }).amount).toBe(
      123456789012345678901235n,
    );
  });

  it("形が違う応答（エラー、負の値、数字でない数量）は例外にする", () => {
    expect(() => parseLamports({ error: { code: -32005, message: "rate limited" } })).toThrow();
    expect(() => parseLamports({ result: { value: -1 } })).toThrow();
    expect(() => sumTokenAccounts({ result: { value: [acct("12abc")] } })).toThrow();
    expect(() => sumTokenAccounts({ result: {} })).toThrow();
  });

  it("表示用の数に戻す", () => {
    expect(toUiAmount(2_500_000n, 6)).toBe(2.5);
    expect(toUiAmount(480434661n, 9)).toBeCloseTo(0.480434661, 9);
  });
});
