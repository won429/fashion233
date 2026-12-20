import { expect, test } from "vitest";
import { frequency, gaps, pairCounts } from "../src/core/stats.ts";
import { draws } from "./helpers.ts";

test("실제 1255회 통계", () => {
  const f = frequency(draws), r = frequency(draws.slice(-100)), g = gaps(draws), p = pairCounts(draws);
  expect([f[34], f[13], f[27], f[22], f[9]]).toEqual([188, 184, 184, 148, 138]);
  expect([r[27], r[16], r[28]]).toEqual([20, 20, 19]);
  expect([g[17], g[30], g[3], g[4]]).toEqual([29, 27, 25, 0]);
  expect([p[11][21], p[33][40]]).toEqual([34, 33]);
});
test("한 번도 안 나온 번호의 기간은 회차 수다", () => {
  expect(gaps(draws.slice(0, 1))[1]).toBe(1);
});
