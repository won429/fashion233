import { MAX_NUMBER, PICK } from "./combos.ts";
import type { Draw } from "./types.ts";

const COMBOS = 8_145_060;
const WAYS = { first: 1, fifth: 182_780 };
/** 88회부터 한 게임이 1,000원이라 판매 게임 수를 계산할 수 있다. */
const FIRST_USABLE_DRAW = 88;
const RIDGE = 2;

const usable = (draws: Draw[]) => draws.filter((d) => d.no >= FIRST_USABLE_DRAW);
const expected = (d: Draw, ways: number) => ((d.sales / 1000) * ways) / COMBOS;

/** 부분 피벗 가우스 소거 */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k;
    [m[i], m[p]] = [m[p], m[i]];
    for (let k = i + 1; k < n; k++) {
      const f = m[k][i] / m[i][i];
      for (let j = i; j <= n; j++) m[k][j] -= f * m[i][j];
    }
  }
  const x = Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i][n];
    for (let j = i + 1; j < n; j++) s -= m[i][j] * x[j];
    x[i] = s / m[i][i];
  }
  return x;
}

/**
 * 5등 당첨자 수로 번호별 인기도를 추정한다.
 * 인기 있는 번호가 나온 회차는 판매량으로 예상한 것보다 5등이 많다.
 */
export function fitPopularity(draws: Draw[]): number[] {
  const rows = usable(draws);
  const result = Array<number>(MAX_NUMBER + 1).fill(0);
  if (rows.length === 0) return result;
  const y = rows.map((d) => Math.log(d.winners[4] / expected(d, WAYS.fifth)));
  const mean = y.reduce((a, b) => a + b, 0) / y.length;
  const a = Array.from({ length: MAX_NUMBER }, (_, i) => Array.from({ length: MAX_NUMBER }, (_, j) => (i === j ? RIDGE : 0)));
  const b = Array<number>(MAX_NUMBER).fill(0);
  rows.forEach((d, r) => {
    const v = Array<number>(MAX_NUMBER).fill(-PICK / MAX_NUMBER);
    for (const n of d.numbers) v[n - 1] += 1;
    for (let i = 0; i < MAX_NUMBER; i++) {
      b[i] += v[i] * (y[r] - mean);
      for (let j = 0; j < MAX_NUMBER; j++) a[i][j] += v[i] * v[j];
    }
  });
  solve(a, b).forEach((x, i) => (result[i + 1] = x));
  return result;
}

export const popularitySum = (p: number[], n: number[]) => n.reduce((s, v) => s + p[v], 0);

/** 8구간 교차 검증으로 잰, 인기도 낮은 1/3 회차의 1등 당첨자 수 / 기대치 */
export function leastPopularThirdRatio(draws: Draw[]): number {
  const rows = usable(draws);
  const scored: { score: number; draw: Draw }[] = [];
  for (let k = 0; k < 8; k++) {
    const from = Math.floor((rows.length * k) / 8);
    const to = Math.floor((rows.length * (k + 1)) / 8);
    const p = fitPopularity([...rows.slice(0, from), ...rows.slice(to)]);
    for (const draw of rows.slice(from, to)) scored.push({ score: popularitySum(p, draw.numbers), draw });
  }
  const low = scored.sort((a, b) => a.score - b.score).slice(0, Math.floor(rows.length / 3));
  const won = low.reduce((s, r) => s + r.draw.winners[0], 0);
  return won / low.reduce((s, r) => s + expected(r.draw, WAYS.first), 0);
}
