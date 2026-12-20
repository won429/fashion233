import { cryptoRng } from "../core/rng.ts";
import type { Rng } from "../core/types.ts";
import { playMachine, prepareMachine } from "../machine/index.ts";
import { mountArchive } from "./archive.ts";
import { isStale, loadData, type AppData } from "./data.ts";
import { emoji, h } from "./dom.ts";
import { calmMotion, initialState, mountRecommend, type Screen } from "./recommend.ts";
import { mountStats } from "./stats.ts";

export type AppOptions = { fetchFn: typeof fetch; rng: Rng; now: Date; play: typeof playMachine; prepare: () => unknown };
/** 첫 화면과 글꼴이 먼저 뜬 뒤에 추첨기를 준비한다. */
const PREPARE_DELAY = 250;
type Tab = "recommend" | "archive" | "stats";

export async function startApp(root: HTMLElement, options: Partial<AppOptions> = {}): Promise<void> {
  const { fetchFn = (...a) => fetch(...a), rng = cryptoRng, now = new Date(), play = playMachine, prepare = prepareMachine } = options;
  root.replaceChildren(h("p", { class: "loading", role: "status" }, "당첨번호를 불러오고 있어요"));
  let data: AppData;
  try {
    data = await loadData(fetchFn);
  } catch {
    root.replaceChildren(h("main", {}, h("section", { class: "card failed", role: "alert" },
      emoji("sad", 50), h("h1", { tabindex: -1 }, "당첨번호를 불러오지 못했어요"), h("p", { class: "sub" }, "인터넷 연결을 확인하고 다시 시도해 주세요"),
      h("button", { type: "button", class: "primary", onclick: () => startApp(root, options).then(() => root.querySelector<HTMLElement>("h1")?.focus()) }, "다시 시도하기"))));
    return;
  }

  const last = data.draws[data.draws.length - 1];
  const notice = isStale(last.date, now) ? `데이터가 오래됐어요. ${last.no}회까지만 반영했어요` : undefined;
  const main = h("main");
  const state = initialState();
  let screen: Screen | null = null;
  let current: Tab | null = null;
  const tab = (id: Tab, icon: "clover" | "box" | "chart", name: string) => h("button", { type: "button", onclick: () => open(id) }, emoji(icon, 20), name);
  const tabs = { recommend: tab("recommend", "clover", "추천"), archive: tab("archive", "box", "보관함"), stats: tab("stats", "chart", "통계") };
  const open = (id: Tab) => {
    if (id === current) return scrollTo?.(0, 0);
    current = id;
    screen?.stop();
    screen = null;
    for (const [key, button] of Object.entries(tabs)) {
      if (key === id) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    }
    if (id === "recommend") screen = mountRecommend(main, data, state, { rng, play, notice });
    else if (id === "archive") mountArchive(main, data.draws, () => open("recommend"));
    else mountStats(main, data);
    scrollTo?.(0, 0);
  };
  addEventListener("popstate", () => current !== "recommend" && open("recommend"));
  open("recommend");
  root.replaceChildren(main, h("nav", { class: "tabs", "aria-label": "화면" }, tabs.recommend, tabs.archive, tabs.stats));
  if (!calmMotion()) setTimeout(prepare, PREPARE_DELAY);
}
