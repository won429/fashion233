import type { Draw } from "./types.ts";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const FIRST_DRAW = Date.parse("2002-12-07");
/** 1회 판매가 시작된 셈인 시각. 토요일 오후 8시에 판매를 마감하므로 그 뒤는 다음 회차다. */
const FIRST_SALE = Date.parse("2002-11-30T20:00:00+09:00");

/** 이 시각에 산 번호가 추첨되는 회차와 추첨일 */
export function targetDraw(at: Date): { no: number; date: string } {
  const no = Math.floor((at.getTime() - FIRST_SALE) / WEEK) + 1;
  return { no, date: new Date(FIRST_DRAW + (no - 1) * WEEK).toISOString().slice(0, 10) };
}

export type Outcome = {
  /** 1~5등. 낙첨은 0 */
  rank: number;
  /** 한 게임의 당첨금(세금 떼기 전). 모르면 없다. */
  prize?: number;
  /** 맞은 번호. 보너스는 2등일 때만 든다. */
  hits: number[];
};

const RANKS: Record<number, number> = { 6: 1, 5: 3, 4: 4, 3: 5 };

export function checkGame(numbers: number[], { numbers: won, bonus, winners, prizes }: Draw): Outcome {
  const hits = numbers.filter((n) => won.includes(n));
  if (hits.length === 5 && numbers.includes(bonus)) return { rank: 2, prize: prizes?.[1] || undefined, hits: numbers };
  const rank = RANKS[hits.length] ?? 0;
  if (rank === 0) return { rank, prize: 0, hits };
  return { rank, prize: (winners[rank - 1] > 0 && prizes?.[rank - 1]) || undefined, hits };
}
