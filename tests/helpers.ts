import type { Constraints, Draw } from "../src/core/types.ts";
import fixture from "./fixtures/draws-1255.json";

export const draws: Draw[] = fixture;
export const none: Constraints = { fixed: [], excluded: [] };
export const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
