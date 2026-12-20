import { describe, expect, test } from "vitest";
import { candidates, isBalanced, isSpread } from "../src/core/combos.ts";
import { ANALYSIS_WEIGHTS, buildPool, methodWeights, reasons, recommend, type Context } from "../src/core/methods.ts";
import { fitPopularity, popularitySum } from "../src/core/popularity.ts";
import { seededRng } from "../src/core/rng.ts";
import { gaps } from "../src/core/stats.ts";
import type { MethodId } from "../src/core/types.ts";
import { draws, none, range } from "./helpers.ts";

const ctx: Context = { draws, popularity: fitPopularity(draws) };
const ids: MethodId[] = ["unpopular", "analysis", "hot", "cold", "balanced", "random"];

test.each(ids)("%s: 제약을 지키는 서로 다른 5게임", (m) => {
  const { games } = recommend(m, ctx, { fixed: [7], excluded: [1, 2] }, 5, seededRng(1));
  expect(games).toHaveLength(5);
  expect(new Set(games.map((g) => String(g.numbers))).size).toBe(5);
  for (const { numbers: n } of games) {
    expect(new Set(n).size).toBe(6);
    expect(n).toEqual([...n].sort((a, b) => a - b));
    expect(n.every((v) => v >= 1 && v <= 45)).toBe(true);
    expect(n.includes(7) && !n.includes(1) && !n.includes(2)).toBe(true);
  }
});
test.each(ids)("%s: 조합이 2개뿐이면 2게임과 안내", (m) => {
  const keep = [3, 12, 24, 33, 41, 18, 28];
  const c = { fixed: [3, 12, 24, 33, 41], excluded: range(1, 45).filter((n) => !keep.includes(n)) };
  const r = recommend(m, ctx, c, 5, seededRng(1));
  expect(r.games).toHaveLength(2);
  expect(r.notices).toContain("가능한 조합이 부족해 2게임만 뽑았어요");
});
test("비인기 조합형은 인기도 낮은 1/3이고 몰리지 않는다", () => {
  const pool = buildPool("unpopular", ctx, none, 5, seededRng(2)).games;
  const all = candidates(none, seededRng(9)).filter(isSpread).map((n) => popularitySum(ctx.popularity, n)).sort((a, b) => a - b);
  expect(pool.every((g) => isSpread(g.numbers))).toBe(true);
  expect(Math.max(...pool.map((g) => popularitySum(ctx.popularity, g.numbers)))).toBeCloseTo(all[Math.floor(all.length / 3)], 2);
});
test("균형형은 조건을 지킨다", () => {
  expect(buildPool("balanced", ctx, none, 5, seededRng(2)).games.every((g) => isBalanced(g.numbers))).toBe(true);
});
test("조건을 만족할 수 없으면 생략하고 알린다", () => {
  const c = { fixed: [1, 2, 3, 4, 5], excluded: [] };
  for (const m of ["unpopular", "balanced"] as const) {
    const r = recommend(m, ctx, c, 1, seededRng(1));
    expect(r.games).toHaveLength(1);
    expect(r.notices).toContain("고른 번호 때문에 일부 조건을 뺐어요");
  }
});
test("맞는 조합이 드물어도 있으면 모두 채운다", () => {
  const c = { fixed: [], excluded: range(22, 45) };
  for (let seed = 0; seed < 8; seed++) {
    const r = recommend("balanced", ctx, c, 5, seededRng(seed));
    expect(r.games).toHaveLength(5);
    expect(r.notices).toEqual([]);
    expect(r.games.every((g) => isBalanced(g.numbers))).toBe(true);
  }
});
test("전체 분석형은 상위 1%이고 과거 1등 조합을 뺀다", () => {
  expect(ANALYSIS_WEIGHTS).toEqual({ frequency: 0.4, shape: 0.4, pair: 0.2 });
  const size = buildPool("analysis", ctx, none, 5, seededRng(3)).games.length;
  expect(size).toBeGreaterThanOrEqual(99);
  expect(size).toBeLessThanOrEqual(100);
  const games = buildPool("analysis", ctx, { fixed: [4, 14, 16, 23, 31], excluded: [] }, 40, seededRng(3)).games;
  expect(games).toHaveLength(39);
  expect(games.map((g) => String(g.numbers))).not.toContain("4,14,16,23,31,45");
});
test("유일한 조합이 과거 1등이면 게임 없이 알린다", () => {
  const win = [4, 14, 16, 23, 31, 45];
  const r = recommend("analysis", ctx, { fixed: win.slice(0, 5), excluded: range(1, 45).filter((n) => !win.includes(n)) }, 5, seededRng(1));
  expect(r.games).toEqual([]);
  expect(r.notices).toContain("과거 1등 번호만 남아서 뽑을 수 없어요");
});
test("통계형 가중치", () => {
  expect(methodWeights("hot", draws)[27]).toBe(21);
  expect(methodWeights("cold", draws)[30]).toBe(gaps(draws)[30] + 1);
});
describe("고른 이유", () => {
  const g = { numbers: [3, 16, 27, 29, 34, 45], score: 87 };
  test.each([
    ["unpopular", ["덜 고르는 번호: 29, 45"]],
    ["analysis", ["분석 점수 87점", "자주 나온 번호: 16, 27, 34, 45"]],
    ["hot", ["최근 100회: 16번 20회, 27번 20회, 3번 14회"]],
    ["cold", ["안 나온 기간: 3번 25회, 34번 6회, 27번 5회"]],
    ["balanced", ["홀짝 4:2 · 합계 154"]],
    ["random", []],
  ] as [MethodId, string[]][])("%s", (m, expected) => expect(reasons(m, g, ctx)).toEqual(expected));
});
