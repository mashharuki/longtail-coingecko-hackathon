import { describe, expect, it } from "vitest";
import { CATEGORIES, type CharacterInput, EXPRESSIONS, renderCharacterSvg } from "./index.ts";
import { POSES } from "./parts/accessories.ts";

const base: CharacterInput = {
  seed: "So11111111111111111111111111111111111111112",
  category: "meme",
  hue: 330,
  traits: { shy: 0.2, selfish: 0.1, moody: 0.3, newborn: 0.4, popular: 0.5 },
  expression: "normal",
};

describe("renderCharacterSvg", () => {
  it("returns the same SVG for the same input", () => {
    expect(renderCharacterSvg({ ...base })).toBe(renderCharacterSvg({ ...base }));
  });

  it("changes with the seed", () => {
    expect(renderCharacterSvg({ ...base, seed: "another-token" })).not.toBe(
      renderCharacterSvg(base),
    );
  });

  const cases = CATEGORIES.flatMap((category) =>
    EXPRESSIONS.map((expression) => [category, expression] as const),
  );
  it.each(cases)("renders %s × %s", (category, expression) => {
    const svg = renderCharacterSvg({ ...base, category, expression });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
  });

  it("makes the ahoge wobble only when moody reaches 0.6", () => {
    const calm = renderCharacterSvg(base);
    const moody = renderCharacterSvg({ ...base, traits: { ...base.traits, moody: 0.6 } });
    expect(calm).not.toContain("oshi-ahoge--wobbly");
    expect(moody).toContain("oshi-ahoge--wobbly");
  });

  it.each(["hand-over-heart", "reach-out", "wave"] as const)(
    "uses the %s gesture in place of the trait's pose",
    (pose) => {
      const input = { ...base, traits: { ...base.traits, shy: 0.9 } };
      expect(renderCharacterSvg(input)).toContain(POSES.chest.front);
      const reaction = renderCharacterSvg({ ...input, pose });
      expect(reaction).not.toContain(POSES.chest.front);
      expect(reaction).toContain(POSES[pose].front);
    },
  );
});

describe("aria-label", () => {
  const input = {
    seed: "x",
    category: "meme",
    hue: 10,
    expression: "normal",
    traits: { shy: 0, selfish: 0, moody: 0, newborn: 0, popular: 0 },
  } as const;

  it("言語は呼び出し側が決められる", () => {
    expect(renderCharacterSvg(input, "Oshi Scout character")).toContain(
      'aria-label="Oshi Scout character"',
    );
  });

  it("省略したら表情の名前になり、属性を壊す文字は無害化する", () => {
    expect(renderCharacterSvg(input)).toContain('aria-label="normal"');
    const svg = renderCharacterSvg(input, 'a"><script>');
    expect(svg).not.toContain("<script>");
  });
});
