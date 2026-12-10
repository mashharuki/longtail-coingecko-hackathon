const CENTER_X2 = 240;

/** Mirrors an absolute M/L/Q/C/Z path across the character's vertical center line. */
export function mirrorX(d: string): string {
  if (/[^MLQCZ\d\s.-]/.test(d)) throw new Error(`mirrorX supports absolute M/L/Q/C/Z only: ${d}`);
  return d.replace(/([MLQCZ])([^MLQCZ]*)/g, (_, cmd: string, args: string) => {
    const nums = args.trim() === "" ? [] : args.trim().split(/\s+/).map(Number);
    const flipped = nums.map((n, i) => (i % 2 === 0 ? CENTER_X2 - n : n));
    return `${cmd}${flipped.join(" ")} `;
  });
}

/** A left-side path plus its mirror image. */
export function both(left: string): string {
  return `${left} ${mirrorX(left)}`.trim();
}

/** Filled shape with a soft colored outline, the sheet's default line style. */
export function shape(d: string, fill: string, stroke: string, width = 2): string {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" style="stroke-width: ${width}; stroke-linejoin: round"></path>`;
}

/** Thin detail line (pleats, hair strands). */
export function lines(d: string, stroke: string, width = 1.4, opacity = 0.6): string {
  return `<path d="${d}" fill="none" stroke="${stroke}" style="stroke-width: ${width}; stroke-linecap: round; opacity: ${opacity}"></path>`;
}

export function sleeves(fill: string, stroke: string): string {
  return [86, 154]
    .map(
      (cx) =>
        `<ellipse cx="${cx}" cy="199" rx="16" ry="13" fill="${fill}" stroke="${stroke}" style="stroke-width: 2"></ellipse>`,
    )
    .join("");
}
