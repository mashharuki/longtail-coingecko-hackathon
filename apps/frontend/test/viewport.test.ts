import { describe, expect, it } from "vitest";
import { keyboardInset } from "../src/lib/viewport.ts";

describe("keyboardInset", () => {
  it("キーボードが出ていなければ 0", () => {
    expect(keyboardInset(800, { height: 800, offsetTop: 0, scale: 1 })).toBe(0);
  });

  it("見える範囲が縮んだぶんが、キーボードの高さ", () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 0, scale: 1 })).toBe(300);
  });

  it("見える範囲が上にずれているときは、そのぶんを引く", () => {
    expect(keyboardInset(800, { height: 500, offsetTop: 100, scale: 1 })).toBe(200);
  });

  it("ピンチで拡大しているときは、キーボードではないので 0", () => {
    expect(keyboardInset(800, { height: 400, offsetTop: 0, scale: 2 })).toBe(0);
  });

  it("負の値にはならない", () => {
    expect(keyboardInset(800, { height: 820, offsetTop: 0, scale: 1 })).toBe(0);
  });
});
