import { expect, test, vi } from "vitest";
import { cryptoRng, randomInt, seededRng } from "../src/core/rng.ts";

test("같은 시드는 같은 수열을 낸다", () => {
  const a = seededRng(7), b = seededRng(7);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
});
test("cryptoRng는 0 이상 1 미만이다", () => {
  for (let i = 0; i < 1000; i++) { const v = cryptoRng(); expect(v >= 0 && v < 1).toBe(true); }
});
test("cryptoRng는 난수를 묶어서 받는다", () => {
  const ask = vi.spyOn(crypto, "getRandomValues");
  const seen = new Set(Array.from({ length: 5000 }, cryptoRng));
  expect(ask.mock.calls.length).toBeLessThan(10);
  expect(seen.size).toBeGreaterThan(4990);
  ask.mockRestore();
});
test("randomInt는 범위 전체를 고르게 낸다", () => {
  const r = seededRng(1), c = Array(45).fill(0);
  for (let i = 0; i < 45000; i++) c[randomInt(r, 45)]++;
  expect(Math.min(...c)).toBeGreaterThan(850);
  expect(Math.max(...c)).toBeLessThan(1150);
});
