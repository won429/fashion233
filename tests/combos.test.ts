import { expect, test } from "vitest";
import { candidates, constraintError, countCombos, isBalanced, isSpread, maxInLine, oddCount, sumOf, zoneCount } from "../src/core/combos.ts";
import { seededRng } from "../src/core/rng.ts";
import { none, range } from "./helpers.ts";

test("제약 오류", () => {
  expect(constraintError(none)).toBeNull();
  expect(constraintError({ fixed: [7], excluded: [7] })).toBe("7번이 고정할 번호와 뺄 번호에 모두 있어요.");
  expect(constraintError({ fixed: [1, 2, 3, 4, 5, 6], excluded: [] })).toBe("고정할 번호는 5개까지 고를 수 있어요.");
  expect(constraintError({ fixed: [], excluded: range(1, 40) })).toBe("번호가 6개 이상 남아야 해요.");
});
test("조합 수", () => {
  expect(countCombos(none)).toBe(8145060);
  expect(countCombos({ fixed: [1, 2, 3, 4, 5], excluded: [] })).toBe(40);
});
test("10,000개 이하면 전부 나열한다", () => {
  const all = candidates({ fixed: [1, 2, 3, 4], excluded: [] }, seededRng(1));
  expect(all).toHaveLength(820);
  expect(new Set(all.map(String)).size).toBe(820);
});
test("후보는 제약을 지킨다", () => {
  const all = candidates({ fixed: [7], excluded: [1, 45] }, seededRng(2));
  expect(all.length).toBeGreaterThan(9900);
  for (const n of all) {
    expect(new Set(n).size).toBe(6);
    expect(n).toEqual([...n].sort((a, b) => a - b));
    expect(n.includes(7) && !n.includes(1) && !n.includes(45)).toBe(true);
  }
});
test("조합 모양", () => {
  const n = [8, 9, 18, 35, 39, 45];
  expect([oddCount(n), sumOf(n), zoneCount(n)]).toEqual([4, 154, 4]);
  expect(maxInLine([1, 8, 15, 22, 30, 40])).toBe(4);
  expect(maxInLine([1, 2, 3, 4, 20, 40])).toBe(4);
  expect(isSpread([1, 2, 3, 4, 20, 40])).toBe(false);
});
test("균형형 비율은 62.6%다", () => {
  const all = candidates(none, seededRng(3));
  expect(all.filter(isBalanced).length / all.length).toBeCloseTo(0.626, 1);
});
