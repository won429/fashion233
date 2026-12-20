export type Draw = {
  no: number;
  /** "YYYY-MM-DD" */
  date: string;
  numbers: number[];
  bonus: number;
  sales: number;
  /** 1~5등 당첨자 수 */
  winners: number[];
  /** 1~5등 한 사람이 받는 당첨금. 보관함이 생긴 1255회부터 있다. */
  prizes?: number[];
};
export type Constraints = { fixed: number[]; excluded: number[] };
export type MethodId = "unpopular" | "analysis" | "hot" | "cold" | "balanced" | "random";
export type Game = { numbers: number[]; score?: number };
/** [0, 1) */
export type Rng = () => number;
export type BacktestRow = { method: MethodId; games: number; avgMatches: number; threePlusRate: number };
export type Derived = { lastDraw: number; popularity: number[]; leastPopularRatio: number; backtest: BacktestRow[] };
