/** 直近の blockhash。取引が有効な期間の起点になる。失敗したら例外。 */
export async function fetchLatestBlockhash(
  rpcUrl: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const res = await fetcher(rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getLatestBlockhash",
      params: [{ commitment: "confirmed" }],
    }),
  });
  if (!res.ok) throw new Error(`RPC returned ${res.status}`);
  const body = (await res.json()) as {
    result?: { value?: { blockhash?: string } };
    error?: { message?: string };
  };
  const blockhash = body.result?.value?.blockhash;
  if (!blockhash) throw new Error(body.error?.message ?? "no blockhash in the RPC response");
  return blockhash;
}
