import { METHOD_LABELS } from "../core/methods.ts";
import type { MethodId } from "../core/types.ts";

export type Saved = { id: string; /** 뽑은 시각(ISO) */ at: string; method: MethodId; games: number[][] };

const KEY = "lotto.saved";

const isGame = (g: unknown) =>
  Array.isArray(g) && new Set(g).size === 6 && g.length === 6 && g.every((n) => Number.isInteger(n) && n >= 1 && n <= 45);
const isSaved = (v: unknown): v is Saved => {
  const s = v as Saved | null;
  return typeof s === "object" && s !== null && typeof s.id === "string" && typeof s.at === "string" && !Number.isNaN(Date.parse(s.at))
    && Object.hasOwn(METHOD_LABELS, s.method) && Array.isArray(s.games) && s.games.length > 0 && s.games.every(isGame);
};

/** 이 기기에 저장한 번호. 최근에 뽑은 것부터다. 읽을 수 없으면 비어 있다. */
export function loadSaved(): Saved[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(isSaved) : [];
  } catch {
    return [];
  }
}

/** 저장 공간이 없거나 브라우저가 막으면 false를 돌려준다. */
function write(list: Saved[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function addSaved(method: MethodId, games: number[][], at = new Date()): boolean {
  const id = `${at.getTime()}-${Math.random().toString(36).slice(2, 10)}`;
  return write([{ id, at: at.toISOString(), method, games }, ...loadSaved()]);
}

export const removeSaved = (id: string): boolean => write(loadSaved().filter((s) => s.id !== id));
