import { ballColor } from "../machine/palette.ts";
import box from "../emoji/box.svg";
import chart from "../emoji/chart.svg";
import clover from "../emoji/clover.svg";
import dice from "../emoji/dice.svg";
import fire from "../emoji/fire.svg";
import party from "../emoji/party.svg";
import pin from "../emoji/pin.svg";
import sad from "../emoji/sad.svg";
import scale from "../emoji/scale.svg";
import shush from "../emoji/shush.svg";

const EMOJI = { box, chart, clover, dice, fire, party, pin, sad, scale, shush };
export type EmojiName = keyof typeof EMOJI;
type Child = Node | string | false | null | undefined;
type Props = Record<string, unknown>;

/** 요소를 만든다. on으로 시작하면 이벤트, 나머지는 속성이다. false와 undefined는 넣지 않는다. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value as EventListener);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== false && c !== null && c !== undefined));
  return el;
}

export const emoji = (name: EmojiName, size: number) => h("img", { src: EMOJI[name], alt: "", width: size, height: size, class: "emoji" });

export const ball = (n: number, label?: string) =>
  h("span", { class: `ball ${ballColor(n)}`, role: label ? "img" : undefined, "aria-label": label }, String(n));

/** 하나만 고르는 나눔 칸 */
export function segments<T extends string>(label: string, items: [T, string][], current: T, onPick: (v: T) => void, cls = ""): HTMLElement {
  return h("div", { class: `segments ${cls}`, role: "group", "aria-label": label },
    ...items.map(([value, name]) => h("button", { type: "button", "aria-pressed": String(value === current), onclick: () => onPick(value) }, name)));
}

export const banner = (message: string) => h("p", { class: "banner" }, emoji("sad", 20), h("span", {}, message));

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(icon: EmojiName, message: string): void {
  document.querySelector(".toast")?.remove();
  clearTimeout(timer);
  const el = h("div", { class: "toast", role: "status" }, emoji(icon, 20), h("span", {}, message));
  document.body.append(el);
  timer = setTimeout(() => el.remove(), 2400);
}
