import { frequency, gaps } from "../core/stats.ts";
import type { Draw, MethodId } from "../core/types.ts";
import type { AppData } from "./data.ts";
import { ball, h, segments } from "./dom.ts";

type View = "all" | "recent" | "gap";
const RECENT = 100;
const SHORT: Record<MethodId, string> = {
  unpopular: "비인기 조합형", analysis: "전체 분석형", hot: "통계형 · 자주", cold: "통계형 · 오래", balanced: "균형형", random: "완전 랜덤",
};
/** 6개를 고를 때 평균 일치 수 6×6/45와, 3개 이상 맞을 확률 */
const THEORY = { avg: 0.8, three: 0.0238 };

function drawRow(d: Draw): HTMLElement {
  const [, month, day] = d.date.split("-").map(Number);
  return h("div", { class: "draw" },
    h("p", {}, h("strong", {}, `${d.no}회`), " ", h("small", {}, `${month}월 ${day}일`)),
    h("div", { class: "balls" }, ...d.numbers.map((n) => ball(n)), h("span", { class: "plus", "aria-hidden": "true" }, "+"), ball(d.bonus, `보너스 ${d.bonus}번`)));
}

export function mountStats(root: HTMLElement, { draws, derived }: AppData): void {
  const last = draws[draws.length - 1];
  const recent = h("div", { class: "draws" }, ...draws.slice(-3).reverse().map(drawRow));
  const more = h("button", { type: "button", class: "quiet", onclick: () => { recent.append(...draws.slice(-10, -3).reverse().map(drawRow)); more.remove(); } }, "7회 더 보기");

  const board = h("section", { class: "card" });
  const renderBoard = (view: View, focus = false) => {
    const values = view === "all" ? frequency(draws) : view === "recent" ? frequency(draws.slice(-RECENT)) : gaps(draws);
    const shown = values.slice(1);
    const max = Math.max(...shown);
    const min = Math.min(...shown);
    const top = shown.flatMap((v, i) => (v === max ? [`${i + 1}번`] : [])).join(", ");
    board.replaceChildren(
      h("h2", { "aria-live": "polite" }, `${top}이 가장 ${view === "gap" ? "오래 안" : "많이"} 나왔어요`),
      segments<View>("보는 기준", [["all", "전체"], ["recent", "최근 100회"], ["gap", "안 나온 기간"]], view, (v) => renderBoard(v, true)),
      h("ol", { class: "heat" }, ...shown.map((v, i) =>
        h("li", { "data-number": i + 1, style: `--heat:${Math.round(((v - min) / (max - min || 1)) * 64)}%` }, h("strong", {}, String(i + 1)), h("small", {}, String(v))))),
      h("p", { class: "sub" }, view === "gap" ? "작은 숫자는 마지막으로 나온 뒤 지난 회차 수예요" : "작은 숫자는 나온 횟수예요. 보너스는 세지 않았어요"),
    );
    if (focus) board.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  };
  renderBoard("all");

  const line = (name: string, avg: number, three: number, cls = "") =>
    h("tr", { class: cls }, h("th", { scope: "row" }, name), h("td", {}, `${avg.toFixed(2)}개`), h("td", {}, `${(three * 100).toFixed(2)}%`));
  root.replaceChildren(
    h("header", {}, h("h1", { tabindex: -1 }, "숫자로 보는 로또"), h("p", { class: "sub" }, `${last.no}회까지 반영했어요`)),
    h("section", { class: "card" }, h("h2", {}, "최근 당첨번호"), recent, more),
    board,
    h("section", { class: "card" },
      h("h2", {}, "방식별로 얼마나 맞았을까요?"),
      h("p", { class: "sub" }, `101회부터 ${derived.lastDraw}회까지, 방식마다 모두 ${derived.backtest[0].games.toLocaleString("ko-KR")}게임을 뽑아 비교했어요`),
      h("table", {},
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "방식"), h("th", { scope: "col" }, "평균"), h("th", { scope: "col" }, "3개 이상"))),
        h("tbody", {}, ...derived.backtest.map((r) => line(SHORT[r.method], r.avgMatches, r.threePlusRate)), line("이론값", THEORY.avg, THEORY.three, "theory"))),
      h("p", { class: "note" }, `방식별 차이는 우연이에요. 대신 인기가 낮은 조합은 1등 당첨자가 기대치의 ${Math.round(derived.leastPopularRatio * 100)}%여서, 당첨되면 나눌 사람이 적을 수 있어요.`)),
  );
}
