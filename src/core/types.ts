export type Draw = {
  no: number;
  /** "YYYY-MM-DD" */
  date: string;
  numbers: number[];
  bonus: number;
  sales: number;
  /** 1~5등 당첨자 수 */
  winners: number[];
};
export type Constraints = { fixed: number[]; excluded: number[] };
export type MethodId = "unpopular" | "analysis" | "hot" | "cold" | "balanced" | "random";
export type Game = { numbers: number[]; score?: number };
/** [0, 1) */
export type Rng = () => number;
export type BacktestRow = { method: MethodId; games: number; avgMatches: number; threePlusRate: number };
export type Derived = { lastDraw: number; popularity: number[]; leastPopularRatio: number; backtest: BacktestRow[] };
