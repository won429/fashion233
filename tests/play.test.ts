// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { playMachine, type View } from "../src/machine/index.ts";

const numbers = [1, 22, 25, 34, 35, 43];
let frames: FrameRequestCallback[] = [];
let now = 0;
const view = () => ({ render: vi.fn(), resize: vi.fn(), dispose: vi.fn() }) satisfies View;
const run = async (ms: number, max = 2000) => {
  for (let i = 0; i < max && frames.length; i++) {
    now += ms;
    frames.splice(0).forEach((f) => f(now));
    await Promise.resolve();
  }
};
const ready = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

beforeEach(() => {
  frames = [];
  now = 0;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => { frames = []; });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
});
afterEach(() => vi.unstubAllGlobals());

test("공이 나올 때마다 알리고 끝나면 정리한다", async () => {
  const v3 = view(), v2 = view(), seen: number[] = [];
  const done = playMachine(document.createElement("div"), [numbers], { onDraw: (n) => seen.push(n), load3d: async () => () => v3, load2d: () => v2 });
  await ready();
  await run(16);
  expect(await done).toBe("done");
  expect([...seen].sort((a, b) => a - b)).toEqual(numbers);
  expect(v2.render).not.toHaveBeenCalled();
  expect(v3.dispose).toHaveBeenCalledOnce();
});
test("3D를 쓸 수 없으면 2D로 보여준다", async () => {
  const v2 = view();
  const done = playMachine(document.createElement("div"), [numbers], { onDraw() {}, load3d: async () => { throw new Error("WebGL 없음"); }, load2d: () => v2 });
  await ready();
  await run(16);
  expect(await done).toBe("done");
  expect(v2.render).toHaveBeenCalled();
});
test("3D가 버벅이면 이어서 2D로 보여준다", async () => {
  const v3 = view(), v2 = view(), seen: number[] = [];
  const done = playMachine(document.createElement("div"), [numbers], { onDraw: (n) => seen.push(n), load3d: async () => () => v3, load2d: () => v2 });
  await ready();
  await run(90);
  expect(await done).toBe("done");
  expect(v3.dispose).toHaveBeenCalledOnce();
  expect(v2.render).toHaveBeenCalled();
  expect(seen).toHaveLength(6);
});
test("건너뛰면 바로 멈추고 정리한다", async () => {
  const v3 = view(), stop = new AbortController();
  const done = playMachine(document.createElement("div"), [numbers], { onDraw() {}, signal: stop.signal, load3d: async () => () => v3, load2d: view });
  await ready();
  await run(16, 5);
  stop.abort();
  expect(await done).toBe("skipped");
  expect(v3.dispose).toHaveBeenCalledOnce();
});
test("3D를 받는 중에 건너뛰면 나중에 받아도 화면을 만들지 않는다", async () => {
  const stop = new AbortController(), create = vi.fn(view), load2d = vi.fn(view);
  let arrive!: (c: typeof create) => void;
  const done = playMachine(document.createElement("div"), [numbers], { onDraw() {}, signal: stop.signal, load3d: () => new Promise((r) => (arrive = r)), load2d });
  stop.abort();
  expect(await done).toBe("skipped");
  arrive(create);
  await ready();
  expect(create).not.toHaveBeenCalled();
  expect(load2d).not.toHaveBeenCalled();
});
test("3D를 받는 중에 건너뛰어도 멈춘다", async () => {
  const stop = new AbortController();
  const done = playMachine(document.createElement("div"), [numbers], { onDraw() {}, signal: stop.signal, load3d: () => new Promise(() => {}), load2d: view });
  stop.abort();
  expect(await done).toBe("skipped");
});
test("게임마다 시작, 공, 완성을 차례로 알린다", async () => {
  const v3 = view(), log: string[] = [], second = [2, 3, 4, 5, 6, 7];
  const balls: number[][] = [[], []];
  const done = playMachine(document.createElement("div"), [numbers, second], {
    onStart: (g) => log.push(`시작 ${g}`),
    onDraw: (n, order, g) => { expect(order).toBe(balls[g].length); balls[g].push(n); },
    onComplete: (g) => log.push(`완성 ${g} ${balls[g].length}`),
    load3d: async () => () => v3, load2d: view,
  });
  await ready();
  await run(16);
  expect(await done).toBe("done");
  expect(log).toEqual(["시작 0", "완성 0 6", "시작 1", "완성 1 6"]);
  expect(balls.map((b) => [...b].sort((x, y) => x - y))).toEqual([numbers, second]);
  expect(v3.dispose).toHaveBeenCalledOnce();
});
