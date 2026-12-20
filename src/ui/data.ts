import type { Derived, Draw } from "../core/types.ts";

export type AppData = { draws: Draw[]; derived: Derived };

const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
/** 토요일 추첨, 일요일 갱신이라 8일까지는 최신이다. */
const FRESH_DAYS = 8;
const TIMEOUT = 15_000;

export async function loadData(fetchFn: typeof fetch): Promise<AppData> {
  const get = async (file: string) => {
    const res = await fetchFn(`${import.meta.env.BASE_URL}data/${file}`, { signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    return res.json();
  };
  const [draws, derived] = await Promise.all([get("draws.json"), get("derived.json")]);
  return { draws, derived };
}

export function isStale(latestDate: string, now: Date): boolean {
  const today = Math.floor((now.getTime() + KST) / DAY);
  return today - Date.parse(latestDate) / DAY > FRESH_DAYS;
}
