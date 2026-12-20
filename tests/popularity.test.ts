import { expect, test } from "vitest";
import { fitPopularity, leastPopularThirdRatio } from "../src/core/popularity.ts";
import { draws } from "./helpers.ts";

test("인기도는 기준 계산과 같다", () => {
  const p = fitPopularity(draws);
  expect(p[29]).toBeCloseTo(-0.032, 3);
  expect(p[45]).toBeCloseTo(-0.026, 3);
  expect(p[7]).toBeCloseTo(0.028, 3);
});
test("인기도 낮은 1/3의 1등 당첨자 비율", () => {
  expect(leastPopularThirdRatio(draws)).toBeCloseTo(0.918, 3);
});
test("88회 전 데이터만 있으면 인기도는 모두 0이다", () => {
  expect(fitPopularity(draws.slice(0, 87)).every((v) => v === 0)).toBe(true);
});
