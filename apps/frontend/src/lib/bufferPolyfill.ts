import { Buffer } from "buffer/";

/** Orca の SDK が `Buffer`（Node の機能）を使う。ブラウザには無いので、補う。 */
const g = globalThis as unknown as { Buffer?: unknown };
g.Buffer ??= Buffer;
