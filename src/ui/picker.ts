import { constraintError, MAX_FIXED, MAX_NUMBER } from "../core/combos.ts";
import type { Constraints } from "../core/types.ts";
import { h, segments } from "./dom.ts";

type Kind = keyof Constraints;

/** 고정할 번호와 뺄 번호를 고르는 창 */
export function openPicker(current: Constraints, onApply: (c: Constraints) => void): void {
  const picked: Record<Kind, Set<number>> = { fixed: new Set(current.fixed), excluded: new Set(current.excluded) };
  let kind: Kind = "fixed";
  const tabs = h("div");
  const grid = h("div", { class: "pick-grid" });
  const error = h("p", { class: "sheet-error", role: "alert" });

  const toggle = (n: number) => {
    const other: Kind = kind === "fixed" ? "excluded" : "fixed";
    error.textContent = "";
    if (picked[kind].delete(n)) return draw(n);
    if (kind === "fixed" && picked.fixed.size >= MAX_FIXED) {
      error.textContent = constraintError({ fixed: [...picked.fixed, n], excluded: [] });
      return;
    }
    picked[other].delete(n);
    picked[kind].add(n);
    draw(n);
  };
  const draw = (focus?: number) => {
    const name = (k: Kind, label: string) => (picked[k].size ? `${label} ${picked[k].size}` : label);
    tabs.replaceChildren(segments<Kind>("고를 종류", [["fixed", name("fixed", "고정할 번호")], ["excluded", name("excluded", "뺄 번호")]], kind, (k) => {
      kind = k;
      error.textContent = "";
      draw();
      tabs.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    }));
    grid.replaceChildren(...Array.from({ length: MAX_NUMBER }, (_, i) => {
      const n = i + 1;
      const state = picked.fixed.has(n) ? "fixed" : picked.excluded.has(n) ? "excluded" : "";
      const label = `${n}번${state === "fixed" ? ", 고정함" : state === "excluded" ? ", 뺌" : ""}`;
      return h("button", { type: "button", class: state, "aria-label": label, onclick: () => toggle(n) }, String(n));
    }));
    if (focus) (grid.children[focus - 1] as HTMLElement).focus();
  };
  const apply = () => {
    const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);
    const next = { fixed: sorted(picked.fixed), excluded: sorted(picked.excluded) };
    const problem = constraintError(next);
    if (problem) {
      error.textContent = problem;
      return;
    }
    // 창이 닫혀야 뒤 화면의 버튼에 초점을 줄 수 있다.
    close();
    onApply(next);
  };

  const sheet = h("dialog", { class: "sheet", "aria-labelledby": "sheet-title", onclick: (e: Event) => e.target === sheet && close() },
    h("div", { class: "sheet-body" },
      h("div", { class: "grip" }),
      h("h2", { id: "sheet-title" }, "번호를 골라주세요"),
      tabs, grid, error,
      h("button", { type: "button", class: "primary", onclick: apply }, "적용하기")));
  const close = () => {
    sheet.close?.();
    sheet.remove();
  };
  sheet.addEventListener("close", () => sheet.remove());
  draw();
  document.body.append(sheet);
  if (sheet.showModal) sheet.showModal();
  else sheet.setAttribute("open", "");
}
