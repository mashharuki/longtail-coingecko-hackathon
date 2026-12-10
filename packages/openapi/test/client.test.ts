import { expect, it } from "vitest";
import { createApiClient } from "../src/index.ts";

it("scout は q をクエリに付けて GET する", async () => {
  const seen: string[] = [];
  const client = createApiClient("https://api.example.test", async (req) => {
    seen.push(`${req.method} ${req.url}`);
    return Response.json({ error: "token not found" }, { status: 404 });
  });
  const { data, error, response } = await client.GET("/scout", {
    params: { query: { q: "TSLAx" } },
  });
  expect(seen).toEqual(["GET https://api.example.test/scout?q=TSLAx"]);
  expect(data).toBeUndefined();
  expect(error).toEqual({ error: "token not found" });
  expect(response.status).toBe(404);
});

it("health-check は previous を JSON で POST する", async () => {
  let body = "";
  const client = createApiClient("https://api.example.test", async (req) => {
    body = await req.text();
    return Response.json({ error: "x" }, { status: 502 });
  });
  await client.POST("/health-check", {
    body: { address: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", previous: null },
  });
  expect(JSON.parse(body)).toEqual({
    address: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
    previous: null,
  });
});
