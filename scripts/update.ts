import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { backtest } from "../src/core/backtest.ts";
import { fitPopularity, leastPopularThirdRatio } from "../src/core/popularity.ts";
import type { Derived, Draw } from "../src/core/types.ts";
import { dueDraw, fetchDraws } from "./sources.ts";

async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw e;
  }
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

export async function runUpdate(dir: string, fetchFn: typeof fetch, today: Date): Promise<"updated" | "unchanged"> {
  const drawsPath = join(dir, "draws.json");
  const derivedPath = join(dir, "derived.json");
  const previous = await readJson<Draw[]>(drawsPath, []);
  const old = await readJson<Partial<Derived>>(derivedPath, {});
  const draws = await fetchDraws(fetchFn, today, previous);
  const lastDraw = draws[draws.length - 1].no;
  if (JSON.stringify(draws) === JSON.stringify(previous) && old.lastDraw === lastDraw) {
    // 출처가 멈춘 것을 성공으로 넘기면 아무도 모르므로 실패로 알린다.
    if (lastDraw < dueDraw(today)) throw new Error(`${lastDraw + 1}회가 아직 어느 출처에도 없음`);
    return "unchanged";
  }

  const derived: Derived = {
    lastDraw,
    popularity: fitPopularity(draws).map((v) => round(v, 6)),
    leastPopularRatio: round(leastPopularThirdRatio(draws), 4),
    backtest: backtest(draws).map((r) => ({ ...r, avgMatches: round(r.avgMatches, 4), threePlusRate: round(r.threePlusRate, 5) })),
  };
  // 계산이 모두 끝난 뒤에만 바꿔치기한다.
  await writeFile(`${drawsPath}.tmp`, `[\n${draws.map((d) => JSON.stringify(d)).join(",\n")}\n]\n`);
  await writeFile(`${derivedPath}.tmp`, `${JSON.stringify(derived, null, 1)}\n`);
  await rename(`${drawsPath}.tmp`, drawsPath);
  await rename(`${derivedPath}.tmp`, derivedPath);
  return "updated";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = fileURLToPath(new URL("../public/data", import.meta.url));
  console.log(await runUpdate(dir, fetch, new Date()));
}
