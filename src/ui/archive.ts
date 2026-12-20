import { METHOD_LABELS } from "../core/methods.ts";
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

export function mountArchive(root: HTMLElement, goDraw: () => void): void {
  let shown = PAGE;

  const entry = (s: Saved) => {
    const title = `${when(s.at)} ${METHOD_LABELS[s.method]}`;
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
      h("ol", { class: "saved-games" }, ...s.games.map((g, i) => h("li", { class: "game" },
        h("span", { class: "letter", "aria-hidden": "true" }, "ABCDE"[i]), h("div", { class: "balls" }, ...g.map((n) => ball(n)))))));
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
