import { expect, it } from "vitest";
import { picks, practice } from "../src/lib/discovery.ts";

it("一覧は重複しないミント、練習は売買に使えない架空の識別子", () => {
  const mints = picks.map(([, address]) => address);
  expect(new Set(mints).size).toBe(mints.length);
  for (const mint of mints) expect(mint).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
  for (const { snapshot } of practice) expect(snapshot.address).toMatch(/^practice:/);
});
it("リプレイの指標で元気・注意・危険を再現する", () => {
  expect(practice.map((r) => r.mood.health)).toEqual(["ok", "warning", "critical"]);
  expect(practice.map((r) => r.snapshot.priceChange.h24)).toEqual([0, -14, -40]);
  expect(new Set(practice.map((r) => r.mood.expression)).size).toBe(3);
});
