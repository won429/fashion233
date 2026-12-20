import type { Rng } from "./types.ts";

// 하나씩 요청하면 후보 10,000개를 만들 때 대부분의 시간을 쓴다.
const pool = new Uint32Array(4096);
let used = pool.length;

export const cryptoRng: Rng = () => {
  if (used === pool.length) {
    crypto.getRandomValues(pool);
    used = 0;
  }
  return pool[used++] / 2 ** 32;
};

/** mulberry32. 검증 결과를 재현할 때만 쓴다. */
export function seededRng(seed: number): Rng {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function randomInt(rng: Rng, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}
