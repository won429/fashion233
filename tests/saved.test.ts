// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from "vitest";
import { addSaved, loadSaved, removeSaved } from "../src/ui/saved.ts";

const a = [[1, 2, 3, 4, 5, 6]], b = [[7, 8, 9, 10, 11, 12], [13, 14, 15, 16, 17, 18]];
beforeEach(() => localStorage.clear());

test("저장한 번호를 최근 것부터 돌려준다", () => {
  expect(addSaved("random", a, new Date("2026-12-20T14:05:00Z"))).toBe(true);
  expect(addSaved("hot", b, new Date("2026-12-21T01:00:00Z"))).toBe(true);
  expect(loadSaved().map(({ method, games, at }) => ({ method, games, at }))).toEqual([
    { method: "hot", games: b, at: "2026-12-21T01:00:00.000Z" },
    { method: "random", games: a, at: "2026-12-20T14:05:00.000Z" },
  ]);
});
test("고른 것만 지운다", () => {
  const at = new Date();
  addSaved("random", a, at);
  addSaved("random", a, at);
  expect(removeSaved(loadSaved()[0].id)).toBe(true);
  expect(loadSaved()).toHaveLength(1);
});
test.each(["{", "null", "3", '{"a":1}'])("저장된 글이 깨졌으면 비어 있는 것으로 본다: %s", (raw) => {
  localStorage.setItem("lotto.saved", raw);
  expect(loadSaved()).toEqual([]);
  expect(addSaved("random", a)).toBe(true);
  expect(loadSaved()).toHaveLength(1);
});
test("모양이 맞지 않는 기록은 건너뛴다", () => {
  addSaved("random", a);
  const good = JSON.parse(localStorage.getItem("lotto.saved")!)[0];
  localStorage.setItem("lotto.saved", JSON.stringify([
    good, null, { ...good, method: "없는 방식" }, { ...good, at: "어제" }, { ...good, games: [] }, { ...good, games: [[1, 2, 3]] }, { ...good, games: [[1, 2, 3, 4, 5, 46]] }, { ...good, id: 3 },
  ]));
  expect(loadSaved()).toEqual([good]);
});
test("기기가 저장을 막으면 실패를 알린다", () => {
  const block = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("가득 참", "QuotaExceededError"); });
  expect(addSaved("random", a)).toBe(false);
  block.mockRestore();
});
