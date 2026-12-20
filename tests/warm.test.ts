// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { keepWarm } from "../src/machine/warm.ts";

const setup = (load?: () => Promise<never>) => {
  const views: { render: ReturnType<typeof vi.fn>; resize: ReturnType<typeof vi.fn>; dispose: ReturnType<typeof vi.fn> }[] = [];
  const create = vi.fn((host: HTMLElement) => {
    host.append(document.createElement("canvas"));
    const view = { render: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
    views.push(view);
    return view;
  });
  const loader = vi.fn(load ?? (async () => create));
  return { warm: keepWarm(loader), loader, create, views };
};
const host = () => document.createElement("div");

test("미리 준비하면 한 번 그려 두고, 추첨할 때 그대로 쓴다", async () => {
  const { warm, loader, create, views } = setup();
  await warm.prepare();
  expect(views[0].render).toHaveBeenCalledOnce();
  const a = host(), b = host();
  const first = (await warm.load3d())(a);
  expect(a.querySelector("canvas")).not.toBeNull();
  first.dispose();
  expect(a.querySelector("canvas")).toBeNull();
  (await warm.load3d())(b);
  expect(b.querySelector("canvas")).not.toBeNull();
  expect([loader.mock.calls.length, create.mock.calls.length, views[0].dispose.mock.calls.length]).toEqual([1, 1, 0]);
});
test("늦게 정리해도 새 추첨의 화면을 떼지 않는다", async () => {
  const { warm } = setup();
  const a = host(), b = host();
  const first = (await warm.load3d())(a);
  (await warm.load3d())(b);
  first.dispose();
  expect(b.querySelector("canvas")).not.toBeNull();
});
test("그래픽 장치가 끊기면 버리고 다음에 새로 만든다", async () => {
  const { warm, create, views } = setup();
  (await warm.load3d())(host()).discard!("lost");
  expect(views[0].dispose).toHaveBeenCalledOnce();
  (await warm.load3d())(host());
  expect(create).toHaveBeenCalledTimes(2);
});
test("쉬는 동안 끊겨도 다음에 새로 만든다", async () => {
  const { warm, create, views } = setup();
  await warm.prepare();
  create.mock.calls[0][0].querySelector("canvas")!.dispatchEvent(new Event("webglcontextlost"));
  expect(views[0].dispose).toHaveBeenCalledOnce();
  (await warm.load3d())(host());
  expect(create).toHaveBeenCalledTimes(2);
});
test("느린 기기로 확인되면 다시 3D를 쓰지 않는다", async () => {
  const { warm } = setup();
  (await warm.load3d())(host()).discard!("slow");
  await expect(warm.load3d()).rejects.toThrow();
});
test("미리 준비하다 실패해도 조용히 넘어가고 다음에 다시 시도한다", async () => {
  const { warm, loader } = setup(async () => { throw new Error("끊김"); });
  await warm.prepare();
  await expect(warm.load3d()).rejects.toThrow("끊김");
  expect(loader).toHaveBeenCalledTimes(2);
});
