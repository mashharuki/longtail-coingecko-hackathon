/** 環境変数の値があればそれを、なければ SSM Parameter Store の SecureString から読む。どちらも無ければ null。 */
export async function resolveSecret(opts: {
  value: string | undefined;
  paramName: string | undefined;
  getParameter: (name: string) => Promise<string | undefined>;
}): Promise<string | null> {
  if (opts.value) return opts.value;
  if (!opts.paramName) return null;
  return (await opts.getParameter(opts.paramName)) ?? null;
}
