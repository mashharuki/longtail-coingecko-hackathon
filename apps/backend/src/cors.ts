/**
 * 許可する Origin のパターン。`*` は1つの英数字ラベル（またはポート番号）に一致する。
 * 例: `https://*.vercel.app`、`http://localhost:*`
 */
export function isAllowedOrigin(origin: string, patterns: readonly string[]): boolean {
  return patterns.some((p) => {
    const re = p
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join("[A-Za-z0-9-]+");
    return new RegExp(`^${re}$`).test(origin);
  });
}

export function parseOrigins(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
