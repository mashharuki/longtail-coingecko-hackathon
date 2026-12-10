import createClient from "openapi-fetch";
import type { components, paths } from "./schema";

export type { components, paths };
export type CharacterReport = components["schemas"]["CharacterReport"];
export type TokenSnapshot = components["schemas"]["TokenSnapshot"];
export type Personality = components["schemas"]["Personality"];
export type Mood = components["schemas"]["Mood"];

/** `baseUrl` は Vercel の環境変数 `VITE_API_BASE_URL`。 */
export function createApiClient(baseUrl: string, fetch?: (request: Request) => Promise<Response>) {
  return createClient<paths>({ baseUrl, ...(fetch ? { fetch } : {}) });
}
