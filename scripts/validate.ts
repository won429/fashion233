import { MAX_NUMBER, PICK } from "../src/core/combos.ts";
import type { Draw } from "../src/core/types.ts";

/** 보관함이 생긴 회차. 그전 당첨금은 쓸 곳이 없어 받지 않는다. */
export const FIRST_PRIZED = 1255;
const isNumber = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_NUMBER;

/** 받은 데이터가 이상하면 던진다. 통과한 데이터만 저장한다. */
export function validateDraws(next: Draw[], previous: Draw[]): void {
  const fail = (d: Draw, why: string) => {
    throw new Error(`${d.no}회: ${why}`);
  };
  if (next.length === 0) throw new Error("받은 회차가 없음");
  if (next.length < previous.length) throw new Error(`회차가 줄어듦: ${previous.length} -> ${next.length}`);
  next.forEach((d, i) => {
    if (d.no !== i + 1) throw new Error(`${i + 1}회가 없음`);
    if (!/^\d{4}-\d\d-\d\d$/.test(d.date) || Number.isNaN(Date.parse(d.date))) fail(d, "날짜가 이상함");
    if (d.numbers.length !== PICK || new Set(d.numbers).size !== PICK || !d.numbers.every(isNumber)) fail(d, "번호가 이상함");
    if (!isNumber(d.bonus) || d.numbers.includes(d.bonus)) fail(d, "보너스 번호가 이상함");
    // 88회부터는 인기도 계산에 쓴다. 추첨 직후에는 아직 비어 있을 수 있다.
    if (d.no >= 88 && !(d.sales > 0 && d.winners[4] > 0)) fail(d, "판매액이나 당첨자 수가 비어 있음");
    // 보관함에서 당첨금을 보여준다. 당첨자가 없는 등수는 비어 있을 수 있다.
    if (d.no >= FIRST_PRIZED && !d.winners.every((w, rank) => w === 0 || (d.prizes?.[rank] ?? 0) > 0)) fail(d, "당첨금이 비어 있음");
    const old = previous[i];
    if (old && (old.numbers.join() !== d.numbers.join() || old.bonus !== d.bonus)) fail(d, "기존 번호와 다름");
  });
}
