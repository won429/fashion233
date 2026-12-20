// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { fitPopularity } from "../src/core/popularity.ts";
import { seededRng } from "../src/core/rng.ts";
import { startApp, type AppOptions } from "../src/ui/app.ts";
import { isStale } from "../src/ui/data.ts";
import { formatCopy } from "../src/ui/recommend.ts";
import { draws } from "./helpers.ts";

const derived = {
  lastDraw: 1255, popularity: fitPopularity(draws), leastPopularRatio: 0.9182,
  backtest: (["unpopular", "analysis", "hot", "cold", "balanced", "random"] as const).map((method) => ({ method, games: 100, avgMatches: 0.8031, threePlusRate: 0.02429 })),
};
const okFetch = (async (u: string) => new Response(JSON.stringify(String(u).includes("draws") ? draws : derived))) as unknown as typeof fetch;
let root: HTMLElement;
const start = async (o: Partial<AppOptions> = {}) => {
  await startApp(root, { fetchFn: okFetch, rng: seededRng(5), now: new Date("2026-12-20T03:00:00Z"), play: async () => "done", prepare: () => {}, ...o });
};
const text = () => root.textContent ?? "";
const button = (name: string | RegExp) => {
  const all = [...document.querySelectorAll<HTMLButtonElement>("button")];
  const hit = all.find((b) => { const t = (b.getAttribute("aria-label") ?? b.textContent ?? "").trim(); return typeof name === "string" ? t === name : name.test(t); });
  if (!hit) throw new Error(`버튼 없음: ${name}`);
  return hit;
};
const click = async (name: string | RegExp) => { button(name).click(); for (let i = 0; i < 20; i++) await Promise.resolve(); };
const games = () => [...root.querySelectorAll(".game")].map((g) => [...g.querySelectorAll(".ball")].map((b) => Number(b.textContent)));

beforeEach(() => { document.body.innerHTML = "<div id=app></div>"; root = document.getElementById("app")!; history.replaceState(null, ""); });
afterEach(() => vi.unstubAllGlobals());

describe("추천", () => {
  test("처음에는 비인기 조합형과 5게임이다", async () => {
    await start();
    expect(button(/^비인기 조합형/).getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("5게임");
    expect(text().split("어떤 방식이든 당첨 확률은 같아요")).toHaveLength(2);
  });
  test("통계형을 고를 때만 세부 선택이 보인다", async () => {
    await start();
    expect(text()).not.toContain("오래 안 나온 번호 위주");
    expect(root.querySelector(".stat-kind")).toBeNull();
    await click(/^통계형/);
    expect(root.querySelector(".stat-kind")).not.toBeNull();
    await click("오래 안 나온");
    await click("번호 뽑기");
    expect(text()).toContain("안 나온 기간:");
  });
  test("게임 수는 1에서 5까지다", async () => {
    await start();
    expect(button("게임 수 늘리기").disabled).toBe(true);
    for (let i = 0; i < 4; i++) await click("게임 수 줄이기");
    expect(button("게임 수 줄이기").disabled).toBe(true);
    await click("번호 뽑기");
    expect(games()).toHaveLength(1);
  });
  test("추첨기에는 첫 게임을 넘기고, 끝나면 결과를 보여준다", async () => {
    let finish!: (v: "done") => void;
    const play = vi.fn((_h: HTMLElement, _n: number[], o: { onDraw: (n: number, order: number) => void }) => { o.onDraw(34, 0); return new Promise<"done">((r) => (finish = r)); });
    await start({ play });
    await click("번호 뽑기");
    expect(text()).toContain("첫 번째 공은 34번");
    finish("done");
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(games()).toHaveLength(5);
    expect(games()[0]).toEqual(play.mock.calls[0][1]);
    expect(text()).toContain("덜 고르는 번호:");
    expect(text()).not.toContain("홀짝");
  });
  test("건너뛰기를 누르면 신호를 보낸다", async () => {
    const play: AppOptions["play"] = (_h, _n, o) => new Promise((r) => o.signal!.addEventListener("abort", () => r("skipped")));
    await start({ play });
    await click("번호 뽑기");
    await click("건너뛰기");
    expect(games()).toHaveLength(5);
  });
  test("추첨 중에 통계로 가면 추첨기를 멈춘다", async () => {
    let aborted = false;
    const play: AppOptions["play"] = (_h, _n, o) => new Promise((r) => o.signal!.addEventListener("abort", () => { aborted = true; r("skipped"); }));
    await start({ play });
    await click("번호 뽑기");
    await click("통계");
    expect(aborted).toBe(true);
    expect(text()).toContain("숫자로 보는 로또");
  });
  test("동작 줄이기를 켰으면 추첨기를 건너뛴다", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const play = vi.fn();
    await start({ play });
    await click("번호 뽑기");
    expect(play).not.toHaveBeenCalled();
    expect(games()).toHaveLength(5);
  });
  test("첫 화면이 뜨면 추첨기를 미리 준비한다", async () => {
    vi.useFakeTimers();
    const prepare = vi.fn(() => expect(text()).toContain("번호 뽑기"));
    await start({ prepare });
    expect(prepare).not.toHaveBeenCalled();
    vi.runAllTimers();
    vi.useRealTimers();
    expect(prepare).toHaveBeenCalledOnce();
  });
  test("동작 줄이기를 켰으면 추첨기를 준비하지 않는다", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.useFakeTimers();
    const prepare = vi.fn();
    await start({ prepare });
    vi.runAllTimers();
    vi.useRealTimers();
    expect(prepare).not.toHaveBeenCalled();
  });
  test("결과에서 방식을 바꾸러 돌아간다", async () => {
    await start();
    await click("번호 뽑기");
    await click("방식 바꾸기");
    expect(text()).toContain("어떤 번호로");
  });
});

describe("화면 이동", () => {
  test("통계를 보고 와도 뽑은 번호와 설정이 남아 있다", async () => {
    await start();
    await click(/^균형형/);
    await click("게임 수 줄이기");
    await click("번호 뽑기");
    const before = games();
    await click("통계");
    await click("추천");
    expect(games()).toEqual(before);
    await click("방식 바꾸기");
    expect(button(/^균형형/).getAttribute("aria-checked")).toBe("true");
    expect(text()).toContain("4게임");
  });
  test("지금 보는 탭을 다시 눌러도 결과가 사라지지 않는다", async () => {
    await start();
    await click("번호 뽑기");
    const before = games();
    await click("추천");
    expect(games()).toEqual(before);
  });
  test("통계에서 뒤로 가면 추천으로 돌아온다", async () => {
    await start();
    await click("번호 뽑기");
    await click("통계");
    dispatchEvent(new PopStateEvent("popstate"));
    expect(root.querySelector("main")!.textContent).toContain("번호가 나왔어요");
  });
  test("뒤로 가면 첫 화면 제목에 초점이 간다", async () => {
    await start();
    await click("번호 뽑기");
    dispatchEvent(new PopStateEvent("popstate"));
    expect(document.activeElement?.textContent).toContain("어떤 번호로");
  });
  test("게임 수가 끝에 닿으면 반대쪽 버튼으로 초점이 간다", async () => {
    await start();
    for (let i = 0; i < 4; i++) await click("게임 수 줄이기");
    expect(document.activeElement).toBe(button("게임 수 늘리기"));
  });
});

describe("번호 고르기", () => {
  test("적용하면 창을 닫은 뒤 바꾸기 버튼에 초점이 간다", async () => {
    await start();
    await click("고르기");
    let openAtFocus = true;
    root.addEventListener("focusin", () => { openAtFocus = document.querySelector("dialog") !== null; });
    await click("7번");
    await click("적용하기");
    expect(document.activeElement).toBe(button("바꾸기"));
    expect(openAtFocus).toBe(false);
  });
  test("고정과 제외는 서로 겹치지 않고 결과에 반영된다", async () => {
    await start();
    await click("고르기");
    await click("7번");
    await click(/^뺄 번호/);
    await click("13번");
    expect(button(/^고정할 번호/).textContent).toContain("1");
    await click("7번, 고정함");
    expect(button(/^고정할 번호/).textContent).not.toContain("1");
    await click(/^고정할 번호/);
    await click("7번, 뺌");
    await click("적용하기");
    expect(text()).toContain("고정 1개, 제외 1개");
    await click("번호 뽑기");
    expect(games().every((g) => g.includes(7) && !g.includes(13))).toBe(true);
  });
  test("고정할 번호는 5개까지다", async () => {
    await start();
    await click("고르기");
    for (const n of [1, 2, 3, 4, 5, 6]) await click(`${n}번`);
    expect(document.body.textContent).toContain("고정할 번호는 5개까지 고를 수 있어요.");
    expect(button("6번")).toBeTruthy();
  });
  test("번호가 모자라면 적용하지 않고 이유를 알린다", async () => {
    await start();
    await click("고르기");
    await click(/^뺄 번호/);
    for (let n = 1; n <= 40; n++) await click(`${n}번`);
    await click("적용하기");
    expect(document.body.textContent).toContain("번호가 6개 이상 남아야 해요.");
    expect(document.querySelector("dialog")).not.toBeNull();
  });
});

describe("복사", () => {
  test("방식과 번호만 복사한다", () => {
    expect(formatCopy("random", [{ numbers: [1, 2, 3, 4, 5, 6] }])).toBe("완전 랜덤\n1, 2, 3, 4, 5, 6");
  });
  test.each([["없을 때", undefined], ["막혔을 때", { writeText: () => Promise.reject(new Error("막힘")) }]])("클립보드가 %s 직접 복사할 글을 보여준다", async (_n, clipboard) => {
    vi.stubGlobal("navigator", { clipboard });
    await start();
    await click("번호 뽑기");
    await click("복사하기");
    expect(text()).toContain("직접 복사해 주세요");
    expect(root.querySelector("textarea")!.value).toBe(formatCopy("unpopular", games().map((numbers) => ({ numbers }))));
  });
  test("복사하면 알린다", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await start();
    await click("번호 뽑기");
    await click("복사하기");
    expect(writeText).toHaveBeenCalledOnce();
    expect(document.body.textContent).toContain("번호를 복사했어요");
  });
});

describe("데이터", () => {
  test("받지 못하면 다시 시도할 수 있다", async () => {
    let fail = true;
    await start({ fetchFn: (async (u: string) => { if (fail) throw new Error("끊김"); return okFetch(u); }) as unknown as typeof fetch });
    expect(text()).toContain("당첨번호를 불러오지 못했어요");
    fail = false;
    await click("다시 시도하기");
    for (let i = 0; i < 50; i++) await Promise.resolve();
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain("어떤 번호로"));
  });
  test("응답이 없으면 기다리기를 멈추고 다시 시도하게 한다", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    await start({ fetchFn: ((u: string, init?: RequestInit) => { signals.push(init?.signal); return okFetch(u); }) as unknown as typeof fetch });
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s instanceof AbortSignal)).toBe(true);
  });
  test("추첨일이 8일 넘게 지나면 오래된 데이터다", async () => {
    expect(isStale("2026-12-19", new Date("2026-12-27T14:59:00Z"))).toBe(false);
    expect(isStale("2026-12-19", new Date("2026-12-27T15:00:00Z"))).toBe(true);
    await start({ now: new Date("2027-01-10T00:00:00Z") });
    expect(text()).toContain("데이터가 오래됐어요. 1255회까지만 반영했어요");
  });
});

describe("통계", () => {
  const open = async () => { await start(); await click("통계"); };
  const cell = (n: number) => root.querySelector(`[data-number="${n}"]`)!.textContent;
  test("최근 당첨번호는 3회를 보여주고 7회를 더 펼친다", async () => {
    await open();
    expect(text()).toContain("1255회까지 반영했어요");
    expect(root.querySelectorAll(".draw")).toHaveLength(3);
    expect(root.querySelector(".draw")!.textContent).toContain("1255회");
    expect(root.querySelector(".draw .ball:last-child")!.getAttribute("aria-label")).toBe("보너스 27번");
    await click("7회 더 보기");
    expect(root.querySelectorAll(".draw")).toHaveLength(10);
  });
  test("번호판 값과 제목이 선택에 맞게 바뀐다", async () => {
    await open();
    expect(cell(34)).toBe("34188");
    expect(text()).toContain("34번이 가장 많이 나왔어요");
    await click("최근 100회");
    expect(cell(27)).toBe("2720");
    expect(text()).toContain("16번, 27번이 가장 많이 나왔어요");
    await click("안 나온 기간");
    expect(cell(17)).toBe("1729");
    expect(text()).toContain("17번이 가장 오래 안 나왔어요");
    expect(root.querySelectorAll("[data-number]")).toHaveLength(45);
  });
  test("검증 표와 이론값", async () => {
    await open();
    const rows = [...root.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent));
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual(["비인기 조합형", "0.80개", "2.43%"]);
    expect(rows[6]).toEqual(["이론값", "0.80개", "2.38%"]);
    expect(text()).toContain("방식별 차이는 우연이에요");
    expect(text()).toContain("기대치의 92%");
  });
});
