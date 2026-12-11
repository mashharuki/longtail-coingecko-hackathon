import { describe, expect, it } from "vitest";
import {
  approach,
  BURST_MS,
  burstProgress,
  IDLE_PARAMS,
  type StageParams,
  stageParams,
} from "../src/gl/params.ts";
import { demoReports } from "../src/lib/demo.ts";
import { CHARS_PER_SEC, revealedChars, totalChars, typedLines } from "../src/lib/typing.ts";
import { personality, report, snapshot } from "./helpers.ts";

describe("stageParams", () => {
  it("すべて 0..1 に収まり、データから決まる", () => {
    const p = stageParams(report);
    for (const [key, value] of Object.entries(p)) {
      expect(value, key).toBeGreaterThanOrEqual(0);
      expect(value, key).toBeLessThanOrEqual(1);
    }
    expect(p.hue).toBeCloseTo(personality.hue / 360);
    // TSLAx は出来高が多い（人気者が強い）ので、きらめきが多い
    expect(p.density).toBeGreaterThan(0.6);
    // 値動きは小さいので、動きはゆっくり
    expect(p.energy).toBeLessThan(0.4);
  });

  it("同じ入力なら同じ値（純粋）", () => {
    expect(stageParams(report)).toEqual(stageParams(report));
  });

  it("不調になるほどくすみ、暗くなり、critical だけ縁が鼓動する", () => {
    const [ok, warning, critical] = demoReports(snapshot).map(stageParams);
    if (!ok || !warning || !critical) throw new Error("demo frames");
    expect(ok.calm).toBe(0);
    expect(warning.calm).toBeGreaterThan(ok.calm);
    expect(critical.calm).toBeGreaterThan(warning.calm);
    expect(critical.dim).toBeGreaterThan(warning.dim);
    expect([ok.pulse, warning.pulse, critical.pulse]).toEqual([0, 0, 1]);
  });

  it("情緒不安定・人気者が強い銘柄ほど、速く・多くなる", () => {
    const wild = {
      ...report,
      personality: { ...personality, traits: { ...personality.traits, moody: 1, popular: 1 } },
    };
    const calm = {
      ...report,
      personality: { ...personality, traits: { ...personality.traits, moody: 0, popular: 0 } },
    };
    expect(stageParams(wild).energy).toBeGreaterThan(stageParams(calm).energy);
    expect(stageParams(wild).density).toBeGreaterThan(stageParams(calm).density);
  });
});

describe("burstProgress", () => {
  it("始まりが 1、終わりが 0、途中は下がっていく", () => {
    expect(burstProgress(1000, 1000)).toBe(1);
    expect(burstProgress(1000 + BURST_MS / 2, 1000)).toBeCloseTo(0.5);
    expect(burstProgress(1000 + BURST_MS, 1000)).toBe(0);
  });

  it("まだ起きていない・過去すぎるときは 0", () => {
    expect(burstProgress(1000, null)).toBe(0);
    expect(burstProgress(500, 1000)).toBe(0);
    expect(burstProgress(1000 + BURST_MS * 5, 1000)).toBe(0);
  });
});

describe("typing", () => {
  const lines = ["はじめまして", "Hello", ""];

  it("経過時間から文字数を決める", () => {
    expect(revealedChars(0)).toBe(0);
    expect(revealedChars(1000)).toBe(CHARS_PER_SEC);
    expect(revealedChars(-5)).toBe(0);
  });

  it("行をまたいで順番に出る", () => {
    expect(typedLines(lines, 0)).toEqual([
      { shown: "", rest: "はじめまして" },
      { shown: "", rest: "Hello" },
      { shown: "", rest: "" },
    ]);
    expect(typedLines(lines, 3)[0]).toEqual({ shown: "はじめ", rest: "まして" });
    expect(typedLines(lines, 8)).toEqual([
      { shown: "はじめまして", rest: "" },
      { shown: "He", rest: "llo" },
      { shown: "", rest: "" },
    ]);
  });

  it("全部出すと、元の文章と同じ。出ていない部分と合わせても元の文章になる", () => {
    const all = typedLines(lines, Number.POSITIVE_INFINITY);
    expect(all.map((l) => l.shown)).toEqual(lines);
    for (const count of [0, 4, 9, 11]) {
      expect(typedLines(lines, count).map((l) => l.shown + l.rest)).toEqual(lines);
    }
  });

  it("文字数は文字単位で数える", () => {
    expect(totalChars(lines)).toBe(11);
  });
});

describe("approach", () => {
  const sick: StageParams = { hue: 0.2, energy: 1, density: 0, calm: 0.75, dim: 0.4, pulse: 1 };

  it("時間をかけて目標に近づき、行き過ぎない", () => {
    let p = IDLE_PARAMS;
    for (let i = 0; i < 60; i++) p = approach(p, sick, 1 / 60);
    // 1 秒たっても、まだ途中
    expect(p.calm).toBeGreaterThan(0);
    expect(p.calm).toBeLessThan(sick.calm);
    for (let i = 0; i < 60 * 5; i++) p = approach(p, sick, 1 / 60);
    // 数秒でほぼ着く
    expect(p.calm).toBeCloseTo(sick.calm, 2);
    expect(p.pulse).toBeCloseTo(1, 2);
    expect(p.density).toBeCloseTo(0, 2);
  });

  it("目標と同じなら動かない。時間が 0 でも動かない", () => {
    expect(approach(sick, sick, 0.5)).toEqual(sick);
    expect(approach(IDLE_PARAMS, sick, 0)).toEqual(IDLE_PARAMS);
  });

  it("フレームの刻みが違っても、同じ時間なら同じところに着く", () => {
    let fine = IDLE_PARAMS;
    for (let i = 0; i < 120; i++) fine = approach(fine, sick, 1 / 120);
    const coarse = approach(IDLE_PARAMS, sick, 1);
    expect(fine.calm).toBeCloseTo(coarse.calm, 5);
    expect(fine.hue).toBeCloseTo(coarse.hue, 5);
  });

  it("色相は近い向きにまわる（0.95 から 0.05 へは 0 をまたぐ）", () => {
    const from = { ...IDLE_PARAMS, hue: 0.95 };
    const to = { ...IDLE_PARAMS, hue: 0.05 };
    const mid = approach(from, to, 0.3);
    // 遠回り（0.5 付近を通る）ではなく、0.95 → 1.0/0.0 → 0.05 の向き
    expect(mid.hue > 0.95 || mid.hue < 0.05).toBe(true);
    expect(mid.hue).toBeGreaterThanOrEqual(0);
    expect(mid.hue).toBeLessThan(1);
  });
});
