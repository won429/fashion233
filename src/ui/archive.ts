import { METHOD_LABELS } from "../core/methods.ts";
import { checkGame, targetDraw, type Outcome } from "../core/prize.ts";
import type { Draw } from "../core/types.ts";
import { ball, emoji, h, toast } from "./dom.ts";
import { loadSaved, removeSaved, type Saved } from "./saved.ts";

const PAGE = 20;
/** 지우기를 다시 누르기까지 기다리는 시간 */
const CONFIRM = 3000;

const when = (iso: string) => {
  const at = new Date(iso);
  const year = at.getFullYear() === new Date().getFullYear() ? undefined : "numeric";
  return at.toLocaleString("ko-KR", { year, month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
};

const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;
/** 당첨금이 이보다 크면 세금을 뗀다. */
const TAX_FREE = 2_000_000;

/** 카드 위쪽의 당첨 결과. 추첨 전이면 기다리는 회차를 알린다. */
function outcome(at: string, draw: Draw | undefined, results: Outcome[]): HTMLElement {
  if (!draw) {
    const { no, date } = targetDraw(new Date(at));
    const [, month, day] = date.split("-").map(Number);
    return h("p", { class: "waiting" }, `${no}회(${month}월 ${day}일) 추첨을 기다리고 있어요`);
  }
  const wins = results.filter((r) => r.rank > 0);
  const ranks = [1, 2, 3, 4, 5].flatMap((rank) => {
    const count = wins.filter((w) => w.rank === rank).length;
    return count === 0 ? [] : [count === 1 ? `${rank}등` : `${rank}등 ${count}게임`];
  });
  const known = wins.every((w) => w.prize !== undefined);
  return h("div", { class: wins.length > 0 ? "outcome win" : "outcome" },
    h("div", { class: "outcome-line" },
      h("strong", {}, wins.length > 0 ? `${ranks.join(", ")} 당첨` : "낙첨이에요"),
      wins.length > 0 && h("strong", {}, known ? won(wins.reduce((sum, w) => sum + w.prize!, 0)) : "당첨금 확인 중")),
    h("small", {}, `${draw.no}회 당첨번호 ${draw.numbers.join(", ")} 보너스 ${draw.bonus}`),
    wins.some((w) => (w.prize ?? 0) > TAX_FREE) && h("small", {}, "세금을 떼기 전 금액이에요"));
}

const resultBall = (n: number, hits: number[]) => {
  const hit = hits.includes(n);
  const el = ball(n, `${n}번 ${hit ? "맞음" : "틀림"}`);
  el.classList.add(hit ? "hit" : "miss");
  return el;
};

export function mountArchive(root: HTMLElement, draws: Draw[], goDraw: () => void): void {
  let shown = PAGE;

  const entry = (s: Saved) => {
    const title = `${when(s.at)} ${METHOD_LABELS[s.method]}`;
    const target = targetDraw(new Date(s.at)).no;
    const draw = draws.find((d) => d.no === target);
    const results = draw ? s.games.map((g) => checkGame(g, draw)) : [];
    let armed = false;
    const remove = h("button", {
      type: "button", class: "link erase", "aria-label": `${title} 지우기`,
      onclick: () => {
        if (armed) {
          if (!removeSaved(s.id)) return toast("sad", "지우지 못했어요");
          render();
          root.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
          return toast("box", "번호를 지웠어요");
        }
        armed = true;
        remove.textContent = "정말 지우기";
        remove.setAttribute("aria-label", "정말 지우기");
        setTimeout(() => {
          armed = false;
          remove.textContent = "지우기";
          remove.setAttribute("aria-label", `${title} 지우기`);
        }, CONFIRM);
      },
    }, "지우기");
    return h("li", { class: "card saved" },
      h("div", { class: "saved-head" }, h("div", { class: "grow" }, h("h2", {}, METHOD_LABELS[s.method]), h("p", { class: "sub" }, when(s.at))), remove),
      outcome(s.at, draw, results),
      h("ol", { class: "saved-games" }, ...s.games.map((g, i) => {
        const r = results[i];
        return h("li", { class: "game" },
          h("span", { class: "letter", "aria-hidden": "true" }, "ABCDE"[i]),
          h("div", {},
            h("div", { class: "balls" }, ...g.map((n) => (r ? resultBall(n, r.hits) : ball(n)))),
            r?.rank > 0 && h("p", { class: "sub" }, `${r.rank}등${r.prize === undefined ? "" : ` ${won(r.prize)}`}`)));
      })));
  };

  function render(): void {
    const list = loadSaved();
    root.replaceChildren(
      h("header", {}, h("h1", { tabindex: -1 }, "보관함"), h("p", { class: "sub" }, "지금 쓰는 브라우저에만 저장돼요")),
      list.length > 0
        ? h("ol", { class: "archive" }, ...list.slice(0, shown).map(entry))
        : h("section", { class: "card failed" }, emoji("box", 50), h("h2", {}, "아직 뽑은 번호가 없어요"),
          h("p", { class: "sub" }, "번호를 뽑으면 여기에 자동으로 저장돼요"), h("button", { type: "button", class: "primary", onclick: goDraw }, "번호 뽑으러 가기")),
    );
    if (list.length > shown) root.append(h("button", { type: "button", class: "secondary", onclick: () => {
      const from = shown;
      shown += PAGE;
      render();
      root.querySelectorAll<HTMLElement>(".erase")[from]?.focus({ preventScroll: true });
    } }, "더 보기"));
  }
  render();
}
