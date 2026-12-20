import { METHOD_LABELS, reasons, recommend, type Result } from "../core/methods.ts";
import type { Constraints, Game, MethodId, Rng } from "../core/types.ts";
import type { playMachine } from "../machine/index.ts";
import type { AppData } from "./data.ts";
import { ball, banner, emoji, h, segments, toast, type EmojiName } from "./dom.ts";
import { openPicker } from "./picker.ts";

export type RecommendOptions = { rng: Rng; play: typeof playMachine; notice?: string };
export type Screen = { stop(): void };
/** 탭을 오가도 남아 있어야 하는 선택과 결과 */
export type RecommendState = { row: MethodId | "stat"; stat: "hot" | "cold"; count: number; limits: Constraints; last: { method: MethodId; result: Result } | null };

type Row = { id: MethodId | "stat"; icon: EmojiName; name: string; about: string };
const ROWS: Row[] = [
  { id: "unpopular", icon: "shush", name: "비인기 조합형", about: "남들이 덜 고르는 번호로 뽑아요" },
  { id: "analysis", icon: "chart", name: "전체 분석형", about: "지금까지 나온 번호를 모두 분석해요" },
  { id: "stat", icon: "fire", name: "통계형", about: "자주 또는 오래 안 나온 번호로 뽑아요" },
  { id: "balanced", icon: "scale", name: "균형형", about: "홀짝과 합계를 고르게 맞춰요" },
  { id: "random", icon: "dice", name: "완전 랜덤", about: "아무 규칙 없이 뽑아요" },
];
const ORDINALS = ["첫", "두", "세", "네", "다섯", "여섯"];
const MAX_GAMES = 5;
export const initialState = (): RecommendState => ({ row: "unpopular", stat: "hot", count: MAX_GAMES, limits: { fixed: [], excluded: [] }, last: null });

export const formatCopy = (m: MethodId, games: Game[]) =>
  [METHOD_LABELS[m], ...games.map((g) => g.numbers.join(", "))].join("\n");

export const calmMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mountRecommend(root: HTMLElement, data: AppData, state: RecommendState, { rng, play, notice }: RecommendOptions): Screen {
  const ctx = { draws: data.draws, popularity: data.derived.popularity };
  let playing: AbortController | null = null;
  let stopped = false;
  let home = true;

  const method = (): MethodId => (state.row === "stat" ? state.stat : state.row);
  const show = (...children: (Node | false)[]) => {
    root.replaceChildren(...children.filter((c): c is Node => c !== false));
  };
  const focusTitle = () => {
    scrollTo?.(0, 0);
    root.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  };

  const renderHome = (focus?: string) => {
    home = true;
    state.last = null;
    const { row, stat, count, limits } = state;
    const chosen = limits.fixed.length + limits.excluded.length > 0;
    const step = (label: string, sign: string, by: number, disabled: boolean) =>
      h("button", { type: "button", class: "round", "aria-label": label, disabled, onclick: () => { state.count += by; renderHome(`[aria-label="${label}"]`); } }, sign);
    show(
      h("header", {}, h("h1", { tabindex: -1 }, "어떤 번호로", h("br"), "뽑아볼까요?"), h("p", { class: "sub" }, "어떤 방식이든 당첨 확률은 같아요")),
      notice ? banner(notice) : false,
      h("section", { class: "card methods", role: "radiogroup", "aria-label": "뽑는 방식", onkeydown: moveByArrow },
        ...ROWS.flatMap((r) => [
          h("button", {
            type: "button", role: "radio", class: "method", "data-row": r.id, "aria-checked": String(r.id === row), tabindex: r.id === row ? 0 : -1,
            onclick: () => { state.row = r.id; renderHome(`[data-row="${r.id}"]`); },
          }, emoji(r.icon, 30), h("span", {}, h("strong", {}, r.name), h("small", {}, r.about))),
          r.id === "stat" && row === "stat"
            ? segments("통계 기준", [["hot", "자주 나온"], ["cold", "오래 안 나온"]], stat, (v) => { state.stat = v; renderHome(".stat-kind [aria-pressed=true]"); }, "stat-kind")
            : null,
        ])),
      h("section", { class: "card options" },
        h("div", { class: "option" }, emoji("pin", 22),
          h("span", { class: "grow" }, "고정할 번호, 뺄 번호", chosen && h("small", {}, `고정 ${limits.fixed.length}개, 제외 ${limits.excluded.length}개`)),
          h("button", { type: "button", class: "link", onclick: () => openPicker(limits, (c) => { state.limits = c; renderHome(".link"); }) }, chosen ? "바꾸기" : "고르기")),
        h("div", { class: "option" }, h("span", { class: "grow" }, "게임 수"),
          step("게임 수 줄이기", "−", -1, count === 1), h("output", { "aria-live": "polite" }, `${count}게임`), step("게임 수 늘리기", "+", 1, count === MAX_GAMES))),
      h("button", { type: "button", class: "primary cta", onclick: draw }, "번호 뽑기"),
    );
    const target = focus ? root.querySelector<HTMLElement>(focus) : null;
    (target?.matches(":disabled") ? target.parentElement!.querySelector<HTMLElement>("button:enabled") : target)?.focus();
  };

  const moveByArrow = (e: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!by || !(e.target as HTMLElement).matches(".method")) return;
    e.preventDefault();
    const row = ROWS[(ROWS.findIndex((r) => r.id === state.row) + by + ROWS.length) % ROWS.length].id;
    state.row = row;
    renderHome(`[data-row="${row}"]`);
  };

  async function draw() {
    const m = method();
    const result = recommend(m, ctx, state.limits, state.count, rng);
    state.last = { method: m, result };
    home = false;
    // 휴대폰의 뒤로 가기를 누르면 사이트를 떠나지 않고 첫 화면으로 간다.
    if (!history.state?.away) history.pushState({ away: true }, "");
    if (result.games.length > 0 && !calmMotion()) {
      const how = await runMachine(m, result.games);
      if (how === "left") return;
    }
    renderResult(m, result);
    focusTitle();
  }

  async function runMachine(m: MethodId, games: Game[]): Promise<"ended" | "left"> {
    const control = new AbortController();
    playing = control;
    const title = h("h1", { tabindex: -1, "aria-live": "polite" }, "공을 섞고 있어요");
    const mark = h("div", { class: "mark" });
    const host = h("div", { class: "machine" });
    show(h("div", { class: "drawing" },
      h("button", { type: "button", class: "skip", onclick: () => control.abort() }, "건너뛰기"),
      mark, title, h("p", { class: "sub" }, `${METHOD_LABELS[m]}으로 뽑는 중이에요`), host,
      games.length > 1 && h("p", { class: "sub" }, `${games.length}게임 중 첫 번째`)));
    focusTitle();
    await play(host, games[0].numbers, {
      signal: control.signal,
      onDraw: (n, i) => { title.textContent = `${ORDINALS[i]} 번째 공은 ${n}번`; },
      onComplete: () => {
        title.textContent = games.length > 1 ? "첫 게임이 완성됐어요" : "번호가 완성됐어요";
        mark.append(emoji("party", 40));
      },
    });
    if (stopped || playing !== control) return "left";
    playing = null;
    return "ended";
  }

  function renderResult(m: MethodId, { games, notices }: Result) {
    const manual = h("div");
    const copy = async () => {
      const value = formatCopy(m, games);
      try {
        await navigator.clipboard.writeText(value);
        toast("clover", "번호를 복사했어요");
      } catch {
        const area = h("textarea", { readonly: true, rows: games.length + 1, "aria-label": "복사할 번호" });
        area.value = value;
        manual.replaceChildren(h("section", { class: "card manual" }, h("h2", {}, "직접 복사해 주세요"), h("p", { class: "sub" }, "아래 번호를 길게 눌러 복사할 수 있어요"), area));
        area.focus();
        area.select();
      }
    };
    show(
      h("header", {},
        games.length > 0 ? h("h1", { tabindex: -1 }, "번호가 나왔어요 ", emoji("party", 32)) : h("h1", { tabindex: -1 }, "번호를 뽑지 못했어요"),
        games.length > 0 && h("p", { class: "sub" }, `${METHOD_LABELS[m]}으로 ${games.length}게임을 뽑았어요`)),
      ...notices.map(banner),
      games.length > 0 && h("ol", { class: "card games" },
        ...games.map((g, i) => h("li", { class: "game" },
          h("span", { class: "letter", "aria-hidden": "true" }, "ABCDE"[i]),
          h("div", {}, h("div", { class: "balls" }, ...g.numbers.map((n) => ball(n))), ...reasons(m, g, ctx).map((t) => h("p", { class: "sub" }, t)))))),
      h("div", { class: "actions" },
        games.length > 0 && h("button", { type: "button", class: "secondary", onclick: copy }, "복사하기"),
        games.length > 0 && h("button", { type: "button", class: "primary", onclick: draw }, "다시 뽑기")),
      manual,
      h("button", { type: "button", class: "link back", onclick: goHome }, "방식 바꾸기"),
    );
  }

  function leaveMachine() {
    const control = playing;
    playing = null;
    control?.abort();
  }
  function goHome() {
    leaveMachine();
    renderHome();
    focusTitle();
    if (history.state?.away) history.back();
  }
  const onBack = () => {
    if (home || stopped) return;
    leaveMachine();
    renderHome();
    focusTitle();
  };
  addEventListener("popstate", onBack);
  if (state.last) {
    home = false;
    renderResult(state.last.method, state.last.result);
  } else renderHome();
  return {
    stop() {
      stopped = true;
      leaveMachine();
      removeEventListener("popstate", onBack);
    },
  };
}
