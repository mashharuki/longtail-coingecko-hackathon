import { writeFileSync } from "node:fs";
import { createApp } from "../src/app.ts";

const doc = createApp({ client: null }).getOpenAPI31Document({
  openapi: "3.1.0",
  info: {
    title: "推しスカウト API",
    version: "0.1.0",
    description: "CoinGecko のデータから、銘柄ごとのキャラ（性格・機嫌）を作る。",
  },
});
const out = new URL("../../../packages/openapi/openapi.json", import.meta.url);
writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`wrote ${out.pathname}`);
