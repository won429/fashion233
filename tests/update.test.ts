import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fetchDraws, MIRROR_URL, parseMirror, parseOfficial } from "../scripts/sources.ts";
import { runUpdate } from "../scripts/update.ts";
import { validateDraws } from "../scripts/validate.ts";
import type { Draw } from "../src/core/types.ts";
import { draws } from "./helpers.ts";

const last = draws.at(-1)!;
const today = new Date("2026-12-20T00:00:00Z");
const official = (list: Draw[]) => ({
  data: {
    list: list.map((d) => ({
      ltEpsd: d.no, ltRflYmd: d.date.replaceAll("-", ""), bnsWnNo: d.bonus, wholEpsdSumNtslAmt: d.sales,
      ...Object.fromEntries(d.numbers.map((n, i) => [`tm${i + 1}WnNo`, n])),
      ...Object.fromEntries(d.winners.map((n, i) => [`rnk${i + 1}WnNope`, n])),
      ...Object.fromEntries((d.prizes ?? []).map((n, i) => [`rnk${i + 1}WnAmt`, n])),
    })),
  },
});
const mirror = (list: Draw[]) =>
  list.map((d) => ({ draw_no: d.no, date: `${d.date}T00:00:00Z`, numbers: d.numbers, bonus_no: d.bonus, total_sales_amount: d.sales, divisions: d.winners.map((winners, i) => ({ winners, prize: d.prizes?.[i] })) }));
const server = (o: unknown, m: unknown) =>
  vi.fn(async (url: string | URL | Request) => {
    const body = String(url) === MIRROR_URL ? m : o;
    if (body instanceof Error) throw body;
    return new Response(typeof body === "string" ? body : JSON.stringify(body));
  }) as unknown as typeof fetch;

describe("파서", () => {
  test("두 출처를 같은 값으로 바꾼다", () => {
    const want = { no: 1255, date: "2026-12-19", numbers: [4, 14, 16, 23, 31, 45], bonus: 27, sales: 118753945000, winners: [14, 73, 3266, 165982, 2604574], prizes: [2038660849, 65162676, 1456484, 50000, 5000] };
    expect(parseOfficial(official([last]))).toEqual([want]);
    expect(parseMirror(mirror([last]))).toEqual([want]);
  });
  test("순서가 뒤집혀 와도 회차순으로 정렬하고, 빈 당첨자 수는 0으로 둔다", () => {
    expect(parseOfficial(official([...draws.slice(0, 3)].reverse())).map((d) => d.no)).toEqual([1, 2, 3]);
    expect(parseMirror([{ ...mirror([last])[0], divisions: [{}, { winners: 1 }] }])[0].winners).toEqual([0, 1, 0, 0, 0]);
  });
});

test("지난 회차에는 당첨금을 붙이지 않는다", () => {
  expect(parseOfficial({ data: { list: [{ ...official([draws[99]]).data.list[0], rnk1WnAmt: 5 }] } })[0]).not.toHaveProperty("prizes");
});

describe("출처 선택", () => {
  test("공식 출처를 먼저 쓴다", async () => {
    const f = server(official(draws), new Error("부르면 안 됨"));
    expect(await fetchDraws(f, today, draws)).toEqual(draws);
    expect(String(vi.mocked(f).mock.calls[0][0])).toContain("srchEndLtEpsd=1255");
  });
  test("공식 출처의 연결이 한 번 끊기면 다시 시도한다", async () => {
    const f = vi.fn().mockRejectedValueOnce(new Error("연결 시간 초과")).mockResolvedValue(new Response(JSON.stringify(official(draws))));
    expect(await fetchDraws(f as unknown as typeof fetch, today, draws)).toEqual(draws);
    expect(f.mock.calls.every(([url]) => String(url).includes("dhlottery"))).toBe(true);
  });
  test("공식 출처가 뒤처지면 더 최신인 예비 출처를 쓴다", async () => {
    expect(await fetchDraws(server(official(draws.slice(0, -1)), mirror(draws)), today, draws.slice(0, -1))).toEqual(draws);
  });
  test("공식 출처가 HTML을 주면 예비 출처를 쓴다", async () => {
    expect(await fetchDraws(server("<html></html>", mirror(draws)), today, draws)).toEqual(draws);
  });
  test("공식 데이터가 검사를 통과하지 못하면 예비 출처를 쓴다", async () => {
    expect(await fetchDraws(server(official(draws.slice(1)), mirror(draws)), today, draws)).toEqual(draws);
  });
});

describe("검사", () => {
  const edit = (patch: Partial<Draw>) => [...draws.slice(0, -1), { ...last, ...patch }];
  test("정상 데이터는 통과한다", () => expect(() => validateDraws(draws, draws)).not.toThrow());
  test.each([
    ["회차 누락", draws.filter((d) => d.no !== 500)],
    ["빈 목록", []],
    ["중복 번호", edit({ numbers: [4, 4, 16, 23, 31, 45] })],
    ["범위 밖", edit({ numbers: [4, 14, 16, 23, 31, 46] })],
    ["숫자가 아님", edit({ numbers: [4, 14, 16, 23, 31, NaN] })],
    ["보너스 겹침", edit({ bonus: 4 })],
    ["기존 번호 변경", edit({ numbers: [5, 14, 16, 23, 31, 45] })],
    ["기존보다 적음", draws.slice(0, -1)],
    ["판매액 없음", edit({ sales: 0 })],
    ["5등 없음", edit({ winners: [14, 73, 3266, 165982, 0] })],
    ["당첨금 없음", edit({ prizes: undefined })],
    ["당첨자가 있는데 당첨금이 빔", edit({ prizes: [0, 65162676, 1456484, 50000, 5000] })],
    ["날짜 이상", edit({ date: "2026-13-99" })],
  ])("%s이면 막는다", (_n, next) => expect(() => validateDraws(next as Draw[], draws)).toThrow());
});

test("1등이 없으면 1등 당첨금이 비어도 통과한다", () => {
  const next = [...draws.slice(0, -1), { ...last, winners: [0, 73, 3266, 165982, 2604574], prizes: [0, 65162676, 1456484, 50000, 5000] }];
  expect(() => validateDraws(next, draws)).not.toThrow();
});

describe("runUpdate", () => {
  let dir: string;
  const read = (f: string) => readFileSync(join(dir, f), "utf8");
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "lotto-"));
    writeFileSync(join(dir, "draws.json"), JSON.stringify(draws));
    writeFileSync(join(dir, "derived.json"), JSON.stringify({ lastDraw: 1255 }));
  });
  test("두 출처가 모두 실패하면 파일을 그대로 둔다", async () => {
    const before = [read("draws.json"), read("derived.json")];
    await expect(runUpdate(dir, server("<html>", new Error("끊김")), today)).rejects.toThrow();
    expect([read("draws.json"), read("derived.json")]).toEqual(before);
  });
  test("새 회차가 없으면 쓰지 않는다", async () => {
    const before = read("derived.json");
    expect(await runUpdate(dir, server(official(draws), ""), today)).toBe("unchanged");
    expect(read("derived.json")).toBe(before);
  });
  test("나왔어야 할 회차가 없으면 실패로 알린다", async () => {
    const before = read("draws.json");
    await expect(runUpdate(dir, server(official(draws), mirror(draws)), new Date("2026-12-27T00:00:00Z"))).rejects.toThrow("1256회");
    expect(read("draws.json")).toBe(before);
    // 토요일 낮에는 아직 추첨 전이다.
    expect(await runUpdate(dir, server(official(draws), mirror(draws)), new Date("2026-12-26T05:00:00Z"))).toBe("unchanged");
  });
  test("회차 수가 같아도 당첨 정보가 채워졌으면 다시 쓴다", async () => {
    const short = draws.slice(0, 103);
    const early = [...short.slice(0, -1), { ...short[102], winners: [0, ...short[102].winners.slice(1)] }];
    writeFileSync(join(dir, "draws.json"), JSON.stringify(early));
    writeFileSync(join(dir, "derived.json"), JSON.stringify({ lastDraw: 103 }));
    expect(await runUpdate(dir, server(official(short), ""), new Date("2004-11-21T00:00:00Z"))).toBe("updated");
    expect(JSON.parse(read("draws.json"))).toEqual(short);
  });
  test("새 회차가 있으면 두 파일을 새로 쓴다", async () => {
    const short = draws.slice(0, 103);
    writeFileSync(join(dir, "draws.json"), JSON.stringify(short.slice(0, -1)));
    expect(await runUpdate(dir, server(official(short), ""), new Date("2004-11-21T00:00:00Z"))).toBe("updated");
    expect(JSON.parse(read("draws.json"))).toEqual(short);
    const derived = JSON.parse(read("derived.json"));
    expect(derived.lastDraw).toBe(103);
    expect(derived.popularity).toHaveLength(46);
    expect(derived.backtest).toHaveLength(6);
  });
});
