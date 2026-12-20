import { randomInt } from "./rng.ts";
import type { Constraints, Rng } from "./types.ts";

export const MAX_NUMBER = 45;
export const PICK = 6;
export const MAX_FIXED = 5;

/** 고정하거나 빼지 않은 번호 */
export function freeNumbers(c: Constraints): number[] {
  const used = new Set([...c.fixed, ...c.excluded]);
  const free: number[] = [];
  for (let n = 1; n <= MAX_NUMBER; n++) if (!used.has(n)) free.push(n);
  return free;
}

export function constraintError(c: Constraints): string | null {
  const both = c.fixed.find((n) => c.excluded.includes(n));
  if (both !== undefined) return `${both}번이 고정할 번호와 뺄 번호에 모두 있어요.`;
  if (c.fixed.length > MAX_FIXED) return "고정할 번호는 5개까지 고를 수 있어요.";
  if (c.fixed.length + freeNumbers(c).length < PICK) return "번호가 6개 이상 남아야 해요.";
  return null;
}

export function countCombos(c: Constraints): number {
  const n = freeNumbers(c).length;
  const k = PICK - c.fixed.length;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

const ascending = (a: number, b: number) => a - b;

function pickFrom(free: number[], c: Constraints, rng: Rng): number[] {
  const k = PICK - c.fixed.length;
  for (let i = 0; i < k; i++) {
    const j = i + randomInt(rng, free.length - i);
    [free[i], free[j]] = [free[j], free[i]];
  }
  return [...c.fixed, ...free.slice(0, k)].sort(ascending);
}

export function randomCombo(c: Constraints, rng: Rng): number[] {
  return pickFrom(freeNumbers(c), c, rng);
}

function allCombos(c: Constraints): number[][] {
  const free = freeNumbers(c);
  const out: number[][] = [];
  const walk = (start: number, picked: number[]) => {
    if (picked.length === PICK) {
      out.push([...picked].sort(ascending));
      return;
    }
    for (let i = start; i < free.length; i++) walk(i + 1, [...picked, free[i]]);
  };
  walk(0, c.fixed);
  return out;
}

/** 서로 다른 후보 조합. 가능한 조합이 size 이하면 전부 돌려준다. */
export function candidates(c: Constraints, rng: Rng, size = 10_000): number[][] {
  if (countCombos(c) <= size) return allCombos(c);
  const free = freeNumbers(c);
  const seen = new Map<string, number[]>();
  for (let i = 0; i < size; i++) {
    const n = pickFrom(free, c, rng);
    seen.set(n.join(), n);
  }
  return [...seen.values()];
}

export const oddCount = (n: number[]) => n.filter((v) => v % 2 === 1).length;
export const sumOf = (n: number[]) => n.reduce((a, b) => a + b, 0);
export const zoneCount = (n: number[]) => new Set(n.map((v) => Math.floor((v - 1) / 10))).size;

/** 한 줄 7칸인 로또 용지에서 같은 가로줄이나 세로줄에 몰린 최대 개수 */
export function maxInLine(n: number[]): number {
  const rows = Array(7).fill(0);
  const cols = Array(7).fill(0);
  for (const v of n) {
    rows[Math.floor((v - 1) / 7)]++;
    cols[(v - 1) % 7]++;
  }
  return Math.max(...rows, ...cols);
}

export function isBalanced(n: number[]): boolean {
  const odd = oddCount(n);
  const sum = sumOf(n);
  return odd >= 2 && odd <= 4 && sum >= 100 && sum <= 175 && zoneCount(n) >= 3;
}

export const isSpread = (n: number[]) => zoneCount(n) >= 3 && maxInLine(n) <= 3;
