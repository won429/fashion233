import { MAX_NUMBER } from "./combos.ts";
import type { Draw } from "./types.ts";

// 번호별 배열은 번호를 그대로 색인으로 쓴다. 0번 칸은 비워 둔다.
const perNumber = () => Array<number>(MAX_NUMBER + 1).fill(0);

export function frequency(draws: Draw[]): number[] {
  const f = perNumber();
  for (const d of draws) for (const n of d.numbers) f[n]++;
  return f;
}

/** 마지막으로 나온 뒤 지난 회차 수. 나온 적이 없으면 전체 회차 수 */
export function gaps(draws: Draw[]): number[] {
  const g = perNumber().fill(draws.length);
  g[0] = 0;
  draws.forEach((d, i) => d.numbers.forEach((n) => (g[n] = draws.length - 1 - i)));
  return g;
}

/** [작은 번호][큰 번호]가 함께 나온 횟수 */
export function pairCounts(draws: Draw[]): number[][] {
  const p = Array.from({ length: MAX_NUMBER + 1 }, perNumber);
  for (const { numbers: n } of draws)
    for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) p[n[i]][n[j]]++;
  return p;
}
