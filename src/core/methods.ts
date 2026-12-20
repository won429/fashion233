import { candidates, countCombos, freeNumbers, isBalanced, isSpread, oddCount, PICK, randomCombo, sumOf, zoneCount } from "./combos.ts";
import { popularitySum } from "./popularity.ts";
import { randomInt } from "./rng.ts";
import { frequency, gaps, pairCounts } from "./stats.ts";
import type { Constraints, Draw, Game, MethodId, Rng } from "./types.ts";

export type Context = { draws: Draw[]; popularity: number[] };
export type Pool = { games: Game[]; relaxed: boolean };
export type Result = { games: Game[]; notices: string[] };
export type PoolMethod = "unpopular" | "analysis" | "balanced";

export const METHOD_LABELS: Record<MethodId, string> = {
  unpopular: "비인기 조합형",
  analysis: "전체 분석형",
  hot: "통계형(자주 나온 번호)",
  cold: "통계형(오래 안 나온 번호)",
  balanced: "균형형",
  random: "완전 랜덤",
};
export const ANALYSIS_WEIGHTS = { frequency: 0.4, shape: 0.4, pair: 0.2 };
const RECENT = 100;
const HIGHLIGHT = 15;
/** 조건에 맞는 조합이 드물 때 다시 찾아볼 후보 수 */
const WIDE_SEARCH = 300_000;

/** 0~100 백분위. 같은 값은 평균 순위를 쓴다. */
function percentiles(values: number[]): number[] {
  if (values.length === 1) return [100];
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const out = Array<number>(values.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && values[order[j + 1]] === values[order[i]]) j++;
    const p = ((i + j) / 2 / (values.length - 1)) * 100;
    for (; i <= j; i++) out[order[i]] = p;
  }
  return out;
}

/** 과거 당첨 조합에서 같은 모양이 나온 비율의 로그 합 */
function shapeScorer(draws: Draw[]): (n: number[]) => number {
  const features: { kinds: number; of: (n: number[]) => number }[] = [
    { kinds: 7, of: oddCount },
    { kinds: 12, of: (n) => Math.floor(sumOf(n) / 20) },
    { kinds: 5, of: zoneCount },
  ];
  const tables = features.map(({ kinds, of }) => {
    const seen = new Map<number, number>();
    for (const d of draws) seen.set(of(d.numbers), (seen.get(of(d.numbers)) ?? 0) + 1);
    return (n: number[]) => Math.log(((seen.get(of(n)) ?? 0) + 1) / (draws.length + kinds));
  });
  return (n) => tables.reduce((s, f) => s + f(n), 0);
}

function analysisPool(draws: Draw[], all: number[][]): Game[] {
  const won = new Set(draws.map((d) => d.numbers.join()));
  const fresh = all.filter((n) => !won.has(n.join()));
  if (fresh.length === 0) return [];
  const freq = frequency(draws);
  const pairs = pairCounts(draws);
  const pairSum = (n: number[]) => {
    let s = 0;
    for (let i = 0; i < PICK; i++) for (let j = i + 1; j < PICK; j++) s += pairs[n[i]][n[j]];
    return s;
  };
  const f = percentiles(fresh.map((n) => n.reduce((s, v) => s + freq[v], 0)));
  const h = percentiles(fresh.map(shapeScorer(draws)));
  const p = percentiles(fresh.map(pairSum));
  const w = ANALYSIS_WEIGHTS;
  return fresh
    .map((numbers, i) => ({ numbers, raw: f[i] * w.frequency + h[i] * w.shape + p[i] * w.pair }))
    .sort((a, b) => b.raw - a.raw)
    .map(({ numbers, raw }) => ({ numbers, score: Math.round(raw) }));
}

/** 뽑을 수 있는 게임의 범위. 조건에 맞는 조합이 없으면 조건을 빼고 relaxed로 알린다. */
export function buildPool(m: PoolMethod, ctx: Context, c: Constraints, minSize: number, rng: Rng): Pool {
  const all = candidates(c, rng);
  const take = (games: Game[], share: number) => games.slice(0, Math.max(share, minSize));
  if (m === "analysis") {
    const ranked = analysisPool(ctx.draws, all);
    return { games: take(ranked, Math.ceil(ranked.length / 100)), relaxed: false };
  }
  const fits = m === "balanced" ? isBalanced : isSpread;
  let passed = all.filter(fits);
  if (passed.length < minSize && countCombos(c) > all.length) passed = candidates(c, rng, WIDE_SEARCH).filter(fits);
  const relaxed = passed.length === 0;
  const games = (relaxed ? all : passed).map((numbers) => ({ numbers }));
  if (m === "balanced") return { games, relaxed };
  const scored = games.map((g) => ({ g, s: popularitySum(ctx.popularity, g.numbers) })).sort((a, b) => a.s - b.s);
  return { games: take(scored.map((x) => x.g), Math.floor(scored.length / 3)), relaxed };
}

export function methodWeights(m: "hot" | "cold", draws: Draw[]): number[] {
  return (m === "hot" ? frequency(draws.slice(-RECENT)) : gaps(draws)).map((v) => v + 1);
}

/** 가중치에 비례해 중복 없이 뽑는다. */
export function weightedCombo(weights: number[], c: Constraints, rng: Rng): number[] {
  const free = freeNumbers(c);
  const picked = [...c.fixed];
  while (picked.length < PICK) {
    let r = rng() * free.reduce((s, n) => s + weights[n], 0);
    let i = 0;
    while (i < free.length - 1 && (r -= weights[free[i]]) >= 0) i++;
    picked.push(...free.splice(i, 1));
  }
  return picked.sort((a, b) => a - b);
}

function distinct(count: number, make: () => number[]): Game[] {
  const seen = new Map<string, Game>();
  while (seen.size < count) {
    const numbers = make();
    seen.set(numbers.join(), { numbers });
  }
  return [...seen.values()];
}

export function recommend(m: MethodId, ctx: Context, c: Constraints, count: number, rng: Rng): Result {
  const notices: string[] = [];
  let games: Game[];
  if (m === "random" || m === "hot" || m === "cold") {
    const n = Math.min(count, countCombos(c));
    const weights = m === "random" ? null : methodWeights(m, ctx.draws);
    games = distinct(n, () => (weights ? weightedCombo(weights, c, rng) : randomCombo(c, rng)));
  } else {
    const pool = buildPool(m, ctx, c, count, rng);
    if (pool.relaxed) notices.push("고른 번호 때문에 일부 조건을 뺐어요");
    const rest = [...pool.games];
    games = [];
    while (games.length < count && rest.length > 0) games.push(...rest.splice(randomInt(rng, rest.length), 1));
  }
  if (games.length === 0) notices.push("과거 1등 번호만 남아서 뽑을 수 없어요");
  else if (games.length < count) notices.push(`가능한 조합이 부족해 ${games.length}게임만 뽑았어요`);
  return { games, notices };
}

/** 값이 큰 순서로 정렬한 번호. 같으면 작은 번호가 먼저다. */
const ranked = (values: number[]) =>
  values.map((v, n) => ({ v, n })).slice(1).sort((a, b) => b.v - a.v || a.n - b.n).map((x) => x.n);

export function reasons(m: MethodId, g: Game, ctx: Context): string[] {
  const listed = (label: string, set: number[]) => {
    const hit = g.numbers.filter((n) => set.includes(n));
    return hit.length ? [`${label}: ${hit.join(", ")}`] : [];
  };
  const topThree = (label: string, values: number[]) => {
    const top = [...g.numbers].sort((a, b) => values[b] - values[a] || a - b).slice(0, 3);
    return [`${label}: ${top.map((n) => `${n}번 ${values[n]}회`).join(", ")}`];
  };
  switch (m) {
    case "unpopular":
      return listed("덜 고르는 번호", ranked(ctx.popularity.map((v) => -v)).slice(0, HIGHLIGHT));
    case "analysis":
      return [`분석 점수 ${g.score}점`, ...listed("자주 나온 번호", ranked(frequency(ctx.draws)).slice(0, HIGHLIGHT))];
    case "hot":
      return topThree(`최근 ${RECENT}회`, frequency(ctx.draws.slice(-RECENT)));
    case "cold":
      return topThree("안 나온 기간", gaps(ctx.draws));
    case "balanced":
      return [`홀짝 ${oddCount(g.numbers)}:${PICK - oddCount(g.numbers)} · 합계 ${sumOf(g.numbers)}`];
    case "random":
      return [];
  }
}
