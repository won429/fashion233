import { expect, test } from "vitest";
import { backtest } from "../src/core/backtest.ts";
import { draws } from "./helpers.ts";

test("직전 회차까지만 넘긴다", () => {
  const seen: number[] = [];
  backtest(draws, 1254, (_m, past) => { seen.push(past.at(-1)!.no); return [[1, 2, 3, 4, 5, 6]]; });
  expect(new Set(seen)).toEqual(new Set([1253, 1254]));
});
test("맞은 개수를 센다", () => {
  const rows = backtest(draws, 1255, () => [[4, 14, 16, 1, 2, 3], [1, 2, 3, 5, 6, 7]]);
  expect(rows).toHaveLength(6);
  expect(rows[0]).toMatchObject({ games: 2, avgMatches: 1.5, threePlusRate: 0.5 });
});
test("같은 데이터면 결과가 같고 회차마다 100게임이다", () => {
  const a = backtest(draws, 1253);
  expect(a).toEqual(backtest(draws, 1253));
  expect(a.every((r) => r.games === 300)).toBe(true);
});
