import { describe, expect, test } from "vitest";
import { seededRng } from "../src/core/rng.ts";
import { Drawing, slotX, sortPosition } from "../src/machine/drawing.ts";
import { BALL, GLOBE, Globe } from "../src/machine/physics.ts";

const frame = 1 / 60;
const inside = (g: Globe) => Math.max(...g.balls.map((b) => Math.hypot(b.x, b.y, b.z)));
const deepest = (g: Globe) => {
  let worst = 0;
  g.balls.forEach((a, i) => g.balls.slice(i + 1).forEach((b) => {
    worst = Math.max(worst, 2 * BALL - Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
  }));
  return worst;
};
const height = (g: Globe) => g.balls.reduce((s, b) => s + b.y, 0) / g.balls.length;

describe("유리통 물리", () => {
  test("처음에는 공 45개가 바닥에 쌓여 있다", () => {
    const g = new Globe(seededRng(1));
    expect(g.balls.map((b) => b.number).sort((a, b) => a - b)).toEqual(Array.from({ length: 45 }, (_, i) => i + 1));
    expect(height(g)).toBeLessThan(-0.35);
    expect(deepest(g)).toBeLessThan(BALL * 0.3);
  });
  test("바람이 불면 떠오르고, 통을 벗어나거나 겹치지 않는다", () => {
    const g = new Globe(seededRng(2));
    const low = height(g);
    let top = low;
    g.fan = 1;
    for (let i = 0; i < 600; i++) {
      g.step(frame);
      top = Math.max(top, height(g));
      expect(inside(g)).toBeLessThan(GLOBE - BALL + 0.03);
      expect(deepest(g)).toBeLessThan(BALL * 0.5);
    }
    expect(top).toBeGreaterThan(low + 0.25);
    expect(g.balls.every((b) => Number.isFinite(b.x) && Math.abs(Math.hypot(...b.q) - 1) < 1e-6)).toBe(true);
  });
  test("바람을 끄면 다시 가라앉는다", () => {
    const g = new Globe(seededRng(3));
    g.fan = 1;
    for (let i = 0; i < 180; i++) g.step(frame);
    g.fan = 0;
    for (let i = 0; i < 300; i++) g.step(frame);
    expect(height(g)).toBeLessThan(-0.35);
  });
});

describe("추첨 순서", () => {
  const numbers = [1, 22, 25, 34, 35, 43];
  const play = (seed: number) => {
    const d = new Drawing(numbers, seededRng(seed));
    const seen: number[][] = [];
    let t = 0;
    while (d.phase !== "done" && t < 30) {
      d.step(frame);
      t += frame;
      if (d.drawn.length !== (seen.at(-1)?.length ?? 0)) seen.push([...d.drawn]);
    }
    return { d, seen, t };
  };
  test("정해진 번호 6개가 하나씩 나오고 14초 안에 끝난다", () => {
    for (let seed = 0; seed < 25; seed++) {
      const { d, seen, t } = play(seed);
      expect(d.phase).toBe("done");
      expect(seen.map((s) => s.length)).toEqual([1, 2, 3, 4, 5, 6]);
      expect([...d.drawn].sort((a, b) => a - b)).toEqual(numbers);
      expect(t).toBeGreaterThan(7);
      expect(t).toBeLessThan(14);
    }
  });
  test("끝나면 작은 번호부터 놓이고 숫자가 앞을 본다", () => {
    const { d } = play(4);
    numbers.forEach((n, i) => {
      const b = d.globe.balls.find((x) => x.number === n)!;
      expect(b.x).toBeCloseTo(slotX(i), 3);
      expect(Math.abs(b.q[3])).toBeGreaterThan(0.98);
    });
  });
  test("나오는 순서는 매번 다르다", () => {
    const orders = new Set([1, 2, 3, 4, 5].map((s) => String(play(s).d.drawn)));
    expect(orders.size).toBeGreaterThan(1);
  });
  test("자리를 바꿀 때 공끼리 뚫고 지나가지 않는다", () => {
    const permute = (a: number[]): number[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    let closest = Infinity;
    for (const p of permute([0, 1, 2, 3, 4, 5]))
      for (let t = 0; t <= 1; t += 0.02) {
        const at = p.map((to, from) => sortPosition(from, to, t));
        for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++)
          closest = Math.min(closest, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]));
      }
    expect(closest).toBeGreaterThan(BALL * 2 * 0.85);
  });
});
