import type { Draw } from "../src/core/types.ts";
import { FIRST_PRIZED, validateDraws } from "./validate.ts";

export const MIRROR_URL = "https://smok95.github.io/lotto/results/all.json";
const officialUrl = (last: number) =>
  `https://www.dhlottery.co.kr/lt645/selectPstLt645Info.do?srchStrLtEpsd=1&srchEndLtEpsd=${last}`;
const FIRST_DRAW = Date.parse("2002-12-07");
const WEEK = 7 * 24 * 60 * 60 * 1000;
const TIMEOUT = 30_000;

/** 지금쯤 나왔어야 할 회차. 토요일 밤에 추첨하므로 한국 시간 일요일 0시부터 센다. */
export const dueDraw = (today: Date) => Math.floor((today.getTime() - Date.parse("2002-12-08T00:00:00+09:00")) / WEEK) + 1;

type OfficialRow = Record<string, number> & { ltRflYmd: string };
type MirrorRow = { draw_no: number; date: string; numbers: number[]; bonus_no: number; total_sales_amount?: number; divisions: { winners?: number; prize?: number }[] };

const prized = (no: number, prize: (rank: number) => number | undefined) =>
  no >= FIRST_PRIZED ? { prizes: [1, 2, 3, 4, 5].map((rank) => prize(rank) ?? 0) } : {};

const tidy = (draws: Draw[]) =>
  draws.map((d) => ({ ...d, numbers: [...d.numbers].sort((a, b) => a - b) })).sort((a, b) => a.no - b.no);

export function parseOfficial(json: unknown): Draw[] {
  const { list } = (json as { data: { list: OfficialRow[] } }).data;
  return tidy(
    list.map((r) => ({
      no: r.ltEpsd,
      date: r.ltRflYmd.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"),
      numbers: [1, 2, 3, 4, 5, 6].map((i) => r[`tm${i}WnNo`]),
      bonus: r.bnsWnNo,
      sales: r.wholEpsdSumNtslAmt ?? 0,
      winners: [1, 2, 3, 4, 5].map((i) => r[`rnk${i}WnNope`] ?? 0),
      ...prized(r.ltEpsd, (rank) => r[`rnk${rank}WnAmt`]),
    })),
  );
}

export function parseMirror(json: unknown): Draw[] {
  return tidy(
    (json as MirrorRow[]).map((r) => ({
      no: r.draw_no,
      date: r.date.slice(0, 10),
      numbers: r.numbers,
      bonus: r.bonus_no,
      sales: r.total_sales_amount ?? 0,
      winners: [0, 1, 2, 3, 4].map((i) => r.divisions[i]?.winners ?? 0),
      ...prized(r.draw_no, (rank) => r.divisions[rank - 1]?.prize),
    })),
  );
}

/** 공식 출처를 먼저 쓰고, 실패하거나 데이터가 이상하거나 뒤처졌으면 예비 출처도 본다. */
export async function fetchDraws(fetchFn: typeof fetch, today: Date, previous: Draw[]): Promise<Draw[]> {
  const last = Math.floor((today.getTime() - FIRST_DRAW) / WEEK) + 1;
  const errors: string[] = [];
  let best: Draw[] = [];
  for (const [name, url, parse] of [
    ["공식", officialUrl(last), parseOfficial],
    // 첫 연결이 자주 시간 초과가 나서 한 번 더 시도한다.
    ["공식", officialUrl(last), parseOfficial],
    ["예비", MIRROR_URL, parseMirror],
  ] as const) {
    try {
      const res = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const draws = parse(await res.json());
      validateDraws(draws, previous);
      console.log(`${name} 출처에서 ${draws.length}회까지 받음`);
      if (draws.length >= dueDraw(today)) return draws;
      if (draws.length > best.length) best = draws;
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (best.length > 0) return best;
  throw new Error(`당첨번호를 받지 못함 (${errors.join(" / ")})`);
}
