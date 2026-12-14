import { z } from "zod";

const BASE_URL = "https://api.jup.ag/swap/v2";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export class JupiterError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const orderSchema = z.object({
  requestId: z.string(),
  transaction: z.string().nullable(),
  outAmount: z.string().nullish(),
  error: z.string().nullish(),
});
const executeSchema = z.object({
  status: z.string(),
  code: z.number(),
  signature: z.string().nullish(),
  inputAmountResult: z.string().nullish(),
  outputAmountResult: z.string().nullish(),
  error: z.string().nullish(),
});
type Order = z.infer<typeof orderSchema> & { transaction: string };
type ExecuteResult = z.infer<typeof executeSchema>;

export interface JupiterClient {
  /** トークンを USDC に替える取引を作る。署名はユーザーのウォレットが行う。 */
  order(p: { inputMint: string; amount: bigint; taker: string }): Promise<Order>;
  execute(p: { signedTransaction: string; requestId: string }): Promise<ExecuteResult>;
}

export function createJupiterClient({
  apiKey,
  fetcher = fetch,
}: {
  apiKey: string;
  fetcher?: typeof fetch;
}): JupiterClient {
  async function call(path: string, init?: RequestInit): Promise<unknown> {
    const res = await fetcher(`${BASE_URL}${path}`, {
      ...init,
      headers: { "x-api-key": apiKey, accept: "application/json", ...init?.headers },
    });
    if (!res.ok) {
      // 上流の本文はそのまま返さない
      throw new JupiterError(
        res.status,
        `Jupiter returned ${res.status} for ${path.split("?")[0]}`,
      );
    }
    return res.json();
  }

  return {
    async order({ inputMint, amount, taker }) {
      const q = new URLSearchParams({
        inputMint,
        outputMint: USDC_MINT,
        amount: amount.toString(),
        taker,
      });
      const raw = await call(`/order?${q}`);
      if (z.object({ error: z.literal("Insufficient funds") }).safeParse(raw).success) {
        throw new JupiterError(422, "insufficient funds");
      }
      const o = orderSchema.parse(raw);
      if (o.error || !o.transaction) throw new JupiterError(422, "Jupiter could not build a route");
      return { ...o, transaction: o.transaction };
    },

    async execute({ signedTransaction, requestId }) {
      return executeSchema.parse(
        await call("/execute", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ signedTransaction, requestId }),
        }),
      );
    },
  };
}
