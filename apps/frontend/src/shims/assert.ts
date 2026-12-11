/**
 * Node の `assert` の代わり。Orca の SDK が `import assert from "assert"` と書いているが、
 * ブラウザには Node の標準モジュールがなく、バンドラーが空の部品にして、呼ぶと落ちるため。
 * vite.config.ts で、`assert` をこれに差し替えている。
 */
export default function assert(value: unknown, message?: string | Error): asserts value {
  if (value) return;
  throw message instanceof Error ? message : new Error(message ?? "Assertion failed");
}
