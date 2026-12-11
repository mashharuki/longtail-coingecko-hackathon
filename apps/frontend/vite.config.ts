import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: "serve",
  },
  plugins: [react()],
  resolve: {
    // Orca の SDK が使う Node の `assert` を、ブラウザで動く同じ働きの部品に差し替える
    alias: { assert: fileURLToPath(new URL("./src/shims/assert.ts", import.meta.url)) },
  },
});
