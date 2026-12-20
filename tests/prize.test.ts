import { describe, expect, test } from "vitest";
import { checkGame, targetDraw } from "../src/core/prize.ts";
import { draws } from "./helpers.ts";

const last = draws.at(-1)!; // 1255회 4 14 16 23 31 45 + 27

describe("어느 회차 번호인지", () => {
  test.each([
    ["토요일 판매 마감 직전", "2026-12-19T19:59:59+09:00", 1255, "2026-12-19"],
    ["토요일 판매 마감 뒤", "2026-12-19T20:00:00+09:00", 1256, "2026-12-26"],
    ["일요일 새벽", "2026-12-20T00:10:00+09:00", 1256, "2026-12-26"],
    ["다음 토요일 낮", "2026-12-26T12:00:00+09:00", 1256, "2026-12-26"],
  ])("%s", (_n, at, no, date) => expect(targetDraw(new Date(at))).toEqual({ no, date }));
  test("실제 모든 회차의 날짜와 맞는다", () => {
    for (const d of draws) expect(targetDraw(new Date(`${d.date}T12:00:00+09:00`))).toEqual({ no: d.no, date: d.date });
  });
});

describe("당첨 확인", () => {
  test.each([
    ["1등", [4, 14, 16, 23, 31, 45], 1, 2038660849, [4, 14, 16, 23, 31, 45]],
    ["2등은 보너스도 맞은 번호다", [4, 14, 16, 23, 27, 31], 2, 65162676, [4, 14, 16, 23, 27, 31]],
    ["3등", [4, 14, 16, 23, 31, 44], 3, 1456484, [4, 14, 16, 23, 31]],
    ["4등이면 보너스는 세지 않는다", [4, 14, 16, 23, 27, 44], 4, 50000, [4, 14, 16, 23]],
    ["5등", [1, 2, 3, 4, 14, 16], 5, 5000, [4, 14, 16]],
    ["2개는 낙첨", [1, 2, 3, 4, 14, 27], 0, 0, [4, 14]],
  ])("%s", (_n, numbers, rank, prize, hits) => expect(checkGame(numbers, last)).toEqual({ rank, prize, hits }));
  test("당첨금을 모르면 비워 둔다", () => {
    expect(checkGame(last.numbers, { ...last, prizes: undefined }).prize).toBeUndefined();
    expect(checkGame(last.numbers, { ...last, winners: [0, 73, 1, 1, 1], prizes: [0, 1, 1, 1, 1] }).prize).toBeUndefined();
  });
});
