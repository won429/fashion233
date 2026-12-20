import { randomCombo } from "./combos.ts";
import { buildPool, methodWeights, weightedCombo } from "./methods.ts";
import { fitPopularity } from "./popularity.ts";
import { randomInt, seededRng } from "./rng.ts";
import type { BacktestRow, Draw, MethodId, Rng } from "./types.ts";

export type PickFn = (m: MethodId, past: Draw[], rng: Rng) => number[][];

const METHODS: MethodId[] = ["unpopular", "analysis", "hot", "cold", "balanced", "random"];
const NONE = { fixed: [], excluded: [] };
const GAMES = 100;

export const pickHundred: PickFn = (m, past, rng) => {
  const times = (make: () => number[]) => Array.from({ length: GAMES }, make);
  if (m === "random") return times(() => randomCombo(NONE, rng));
  if (m === "hot" || m === "cold") {
    const w = methodWeights(m, past);
    return times(() => weightedCombo(w, NONE, rng));
  }
  const popularity = m === "unpopular" ? fitPopularity(past) : [];
  const { games } = buildPool(m, { draws: past, popularity }, NONE, 1, rng);
  return times(() => games[randomInt(rng, games.length)].numbers);
};

/** 각 회차를 그 직전까지의 데이터로만 뽑아 실제 당첨번호와 비교한다. */
export function backtest(draws: Draw[], from = 101, pick: PickFn = pickHundred): BacktestRow[] {
  return METHODS.map((method, order) => {
    let games = 0;
    let matches = 0;
    let threePlus = 0;
    for (let i = from - 1; i < draws.length; i++) {
      const won = new Set(draws[i].numbers);
      for (const game of pick(method, draws.slice(0, i), seededRng(draws[i].no * 10 + order))) {
        const hit = game.filter((n) => won.has(n)).length;
        games++;
        matches += hit;
        if (hit >= 3) threePlus++;
      }
    }
    return { method, games, avgMatches: matches / games, threePlusRate: threePlus / games };
  });
}
