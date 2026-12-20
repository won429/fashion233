# 로또 번호 추천 사이트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 다섯 가지 방식으로 로또 번호를 추천하고, 과거 통계와 방식별 검증 결과를 보여주는 휴대폰용 정적 사이트를 만든다.

**Architecture:** 추천과 통계 계산은 `src/core`의 순수 함수로 두고, 화면(`src/ui`)과 주간 갱신 작업(`scripts`)이 함께 쓴다. 갱신 작업은 `public/data`에 JSON 두 개를 저장하고, 화면은 이 파일만 읽는다.

**Tech Stack:** Node 26(TypeScript 직접 실행), TypeScript 7.1, Vite 8.4, Vitest 5.1, jsdom 31, GitHub Actions, GitHub Pages

**Spec:** `docs/superpowers/specs/2026-12-20-lotto-recommender-design.md`

## Global Constraints

- 실행 의존성 없음. 개발 의존성은 `vite`, `vitest`, `typescript`, `jsdom`, `@types/node`만 쓴다.
- Node가 직접 실행하므로 상대 import에 `.ts`를 붙이고, `enum` 등 지울 수 없는 문법은 쓰지 않는다 (`erasableSyntaxOnly`, `allowImportingTsExtensions`, `noEmit`).
- `src/core`는 DOM, 네트워크, 파일, `Math.random`을 쓰지 않는다. 난수는 항상 `Rng` 인자로 받는다.
- 모든 번호 배열은 오름차순이다.
- 고정수는 최대 5개, 게임 수는 1~5, 제외 후 남는 번호는 6개 이상이다.
- 화면 문구는 한국어다. 추천 화면 맨 아래에 `모든 방식의 당첨 확률은 같습니다.`를 한 번만 표시한다.
- 저장소 생성, push, 공개 배포는 사용자 확인 전에 하지 않는다.

## 변경 사항 (디자인 확정 후, 아래 본문보다 우선)

- 실행 의존성 `three`를 허용한다. 개발 의존성에 `@types/three`를 더한다.
- Task 4의 이유 문구: 홀짝과 합계 줄은 균형형에만 쓴다. 말투는 해요체다.
- Task 6과 7 사이에 추첨기 작업을 넣는다.
  - `src/machine/physics.ts`: 유리통 안 공 45개의 물리 계산(중력, 바람, 충돌, 마찰 회전)
  - `src/machine/drawing.ts`: 섞기, 하나씩 꺼내기, 정렬의 순서. 화면과 무관하며 테스트한다.
  - `src/machine/view3d.ts`, `view2d.ts`: 같은 상태를 그리는 3D와 2D 화면
  - `src/machine/index.ts`: 기기에 맞는 화면 선택, 느리면 2D로 전환, 건너뛰기
- Task 7과 8의 화면은 피그마 "토스·애플 시안"을 따른다. 번호 선택은 탭이 있는 창, 번호별 통계는 색 농도 번호판이다.

## Review Focus

1. 고정수 5개처럼 가능한 조합이 매우 적을 때: 멈추거나 중복을 내지 않고, 가능한 만큼 보여주고 알린다. (Task 4)
2. 카카오톡 인앱 브라우저처럼 클립보드가 막힌 환경: 직접 선택해 복사할 텍스트를 보여준다. (Task 7)
3. 공식 출처가 200 응답으로 HTML을 주거나, 당첨자 수가 아직 확정되지 않았을 때: 기존 데이터를 덮어쓰지 않는다. (Task 6)
4. 화면에서 데이터 파일을 받지 못했을 때: 빈 화면 대신 오류와 다시 시도 버튼을 보여준다. (Task 7)
5. 고정수와 제외수에 같은 번호를 넣었을 때: 뽑기 전에 막고 이유를 알린다. (Task 2)

## File Structure

| 파일 | 책임 |
|---|---|
| `src/core/types.ts` | 공용 타입 |
| `src/core/rng.ts` | 암호학적 난수와 시드 난수 |
| `src/core/combos.ts` | 제약 검사, 후보 생성, 조합 모양 |
| `src/core/stats.ts` | 출현 횟수, 미출현 기간, 짝 횟수 |
| `src/core/popularity.ts` | 번호 인기도 추정과 교차 검증 |
| `src/core/methods.ts` | 방식별 추천과 고른 이유 |
| `src/core/backtest.ts` | 과거 회차 검증 |
| `scripts/sources.ts` | 출처 두 곳의 응답을 `Draw[]`로 변환 |
| `scripts/validate.ts` | 받은 데이터 검사 |
| `scripts/update.ts` | 갱신 실행 |
| `src/ui/main.ts`, `recommend.ts`, `stats.ts`, `style.css` | 화면 |
| `public/data/draws.json`, `derived.json` | 저장된 데이터 |
| `.github/workflows/update-deploy.yml` | 주간 갱신과 배포 |

번호별 통계는 계산이 가벼워 저장하지 않고, 화면이 `stats.ts`로 직접 계산한다. 저장하는 계산 결과는 인기도와 검증 결과뿐이다.

---

### Task 1: 프로젝트 준비, 타입, 난수

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `src/core/types.ts`, `src/core/rng.ts`
- Test: `tests/rng.test.ts`

**Interfaces:**
- Produces:

```ts
// types.ts
export type Draw = {
  no: number; date: string;            // "YYYY-MM-DD"
  numbers: number[]; bonus: number;
  sales: number; winners: number[];    // 1~5등 당첨자 수
};
export type Constraints = { fixed: number[]; excluded: number[] };
export type MethodId = "unpopular" | "analysis" | "hot" | "cold" | "balanced" | "random";
export type Game = { numbers: number[]; score?: number };
export type Rng = () => number;        // [0, 1)
// rng.ts
export const cryptoRng: Rng;
export function seededRng(seed: number): Rng;
export function randomInt(rng: Rng, maxExclusive: number): number;
```

- [ ] **Step 1:** 이 폴더에서 `git init -b main`을 실행한다. `package.json`은 `"type": "module"`, `"private": true`, `"engines": {"node": ">=26"}`로 만들고 스크립트는 `dev: vite`, `build: tsc && vite build`, `test: vitest run`, `update-data: node scripts/update.ts`로 둔다. `vite.config.ts`의 `base`는 `"./"`다. `.gitignore`에 `node_modules`, `dist`를 넣는다.
- [ ] **Step 2:** `npm install -D vite@8.4.4 vitest@5.1.2 typescript@7.1.2 jsdom@31.3.0 @types/node@26`
- [ ] **Step 3: 실패하는 테스트 작성**

```ts
test("같은 시드는 같은 수열을 낸다", () => {
  const a = seededRng(7), b = seededRng(7);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
});
test("cryptoRng는 0 이상 1 미만이다", () => {
  for (let i = 0; i < 1000; i++) { const v = cryptoRng(); expect(v >= 0 && v < 1).toBe(true); }
});
test("randomInt는 범위 전체를 고르게 낸다", () => {
  const r = seededRng(1), c = Array(45).fill(0);
  for (let i = 0; i < 45000; i++) c[randomInt(r, 45)]++;
  expect(Math.min(...c)).toBeGreaterThan(850);
  expect(Math.max(...c)).toBeLessThan(1150);
});
```

- [ ] **Step 4:** `npx vitest run tests/rng.test.ts` 실행. 모듈이 없어 FAIL.
- [ ] **Step 5:** 구현한다. `cryptoRng`는 `crypto.getRandomValues`로 얻은 32비트 값을 2^32로 나누고, `seededRng`는 mulberry32를 쓴다.
- [ ] **Step 6:** 같은 명령이 PASS하고 `npx tsc`에 오류가 없는지 확인한다.
- [ ] **Step 7:** `git add -A && git commit -m "chore: set up project and rng"`

### Task 2: 제약 검사와 조합 생성

**Files:**
- Create: `src/core/combos.ts`
- Test: `tests/combos.test.ts`

**Interfaces:**
- Consumes: `Constraints`, `Rng`, `randomInt`
- Produces:

```ts
export function constraintError(c: Constraints): string | null;
export function countCombos(c: Constraints): number;
export function randomCombo(c: Constraints, rng: Rng): number[];
export function candidates(c: Constraints, rng: Rng, size?: number): number[][]; // 기본 10_000, 중복 제거
export function oddCount(n: number[]): number;
export function sumOf(n: number[]): number;
export function zoneCount(n: number[]): number;   // 1~10, 11~20, 21~30, 31~40, 41~45
export function maxInLine(n: number[]): number;   // 한 줄 7칸 용지의 가로줄과 세로줄 중 최댓값
export function isBalanced(n: number[]): boolean; // 홀수 2~4, 합계 100~175, 번호대 3개 이상
export function isSpread(n: number[]): boolean;   // 번호대 3개 이상, maxInLine 3 이하
```

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const none = { fixed: [], excluded: [] };
test("제약 오류", () => {
  expect(constraintError(none)).toBeNull();
  expect(constraintError({ fixed: [7], excluded: [7] })).toBe("7번이 고정수와 제외수에 모두 있습니다.");
  expect(constraintError({ fixed: [1, 2, 3, 4, 5, 6], excluded: [] })).toBe("고정수는 5개까지 고를 수 있습니다.");
  expect(constraintError({ fixed: [], excluded: range(1, 40) })).toBe("제외수를 빼고 번호가 6개 이상 남아야 합니다.");
});
test("조합 수", () => {
  expect(countCombos(none)).toBe(8145060);
  expect(countCombos({ fixed: [1, 2, 3, 4, 5], excluded: [] })).toBe(40);
});
test("10,000개 이하면 전부 나열한다", () => {
  const all = candidates({ fixed: [1, 2, 3, 4], excluded: [] }, seededRng(1));
  expect(all).toHaveLength(820);
  expect(new Set(all.map(String)).size).toBe(820);
});
test("후보는 제약을 지킨다", () => {
  for (const n of candidates({ fixed: [7], excluded: [1, 45] }, seededRng(2))) {
    expect(new Set(n).size).toBe(6);
    expect(n).toEqual([...n].sort((a, b) => a - b));
    expect(n.includes(7) && !n.includes(1) && !n.includes(45)).toBe(true);
  }
});
test("조합 모양", () => {
  const n = [8, 9, 18, 35, 39, 45];
  expect([oddCount(n), sumOf(n), zoneCount(n)]).toEqual([4, 154, 4]);
  expect(maxInLine([1, 8, 15, 22, 30, 40])).toBe(4);
  expect(maxInLine([1, 2, 3, 4, 20, 40])).toBe(4);
  expect(isSpread([1, 2, 3, 4, 20, 40])).toBe(false);
});
test("균형형 비율은 62.6%다", () => {
  const all = candidates(none, seededRng(3));
  expect(all.filter(isBalanced).length / all.length).toBeCloseTo(0.626, 1);
});
```

`range(a, b)`는 양 끝을 포함하는 테스트 도우미다.

- [ ] **Step 2:** `npx vitest run tests/combos.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** 위 함수를 구현한다. `randomCombo`는 부분 Fisher-Yates로 뽑는다. `candidates`는 `countCombos <= size`이면 전부 나열한다.
- [ ] **Step 4:** 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 5:** `git add -A && git commit -m "feat: add constraints and combination generation"`

### Task 3: 통계와 번호 인기도

**Files:**
- Create: `src/core/stats.ts`, `src/core/popularity.ts`, `tests/fixtures/draws-1255.json`
- Test: `tests/stats.test.ts`, `tests/popularity.test.ts`

**Interfaces:**
- Consumes: `Draw`
- Produces (번호별 배열은 길이 46이고 0번 칸은 쓰지 않는다):

```ts
// stats.ts
export function frequency(draws: Draw[]): number[];
export function gaps(draws: Draw[]): number[];          // 최신 회차 - 마지막 출현 회차. 나온 적 없으면 draws.length
export function pairCounts(draws: Draw[]): number[][];  // [작은 수][큰 수]
// popularity.ts
export function fitPopularity(draws: Draw[]): number[];
export function popularitySum(p: number[], n: number[]): number;
export function leastPopularThirdRatio(draws: Draw[]): number;
```

- [ ] **Step 1:** 공식 주소(`srchStrLtEpsd=1&srchEndLtEpsd=1255`)를 한 번 받아 `Draw[]`로 바꿔 `tests/fixtures/draws-1255.json`에 저장한다. 필드 대응은 Task 6의 표를 따른다. 이 파일은 이후 갱신하지 않는다.
- [ ] **Step 2: 실패하는 테스트 작성**

```ts
test("실제 1255회 통계", () => {
  const f = frequency(draws), r = frequency(draws.slice(-100)), g = gaps(draws), p = pairCounts(draws);
  expect([f[34], f[13], f[27], f[22], f[9]]).toEqual([188, 184, 184, 148, 138]);
  expect([r[27], r[16], r[28]]).toEqual([20, 20, 19]);
  expect([g[17], g[30], g[3], g[4]]).toEqual([29, 27, 25, 0]);
  expect([p[11][21], p[33][40]]).toEqual([34, 33]);
});
test("인기도는 기준 계산과 같다", () => {
  const p = fitPopularity(draws);
  expect(p[29]).toBeCloseTo(-0.032, 3);
  expect(p[45]).toBeCloseTo(-0.026, 3);
  expect(p[7]).toBeCloseTo(0.028, 3);
});
test("인기도 낮은 1/3의 1등 당첨자 비율", () => {
  expect(leastPopularThirdRatio(draws)).toBeCloseTo(0.918, 3);
});
test("88회 전 데이터만 있으면 인기도는 모두 0이다", () => {
  expect(fitPopularity(draws.slice(0, 87)).every(v => v === 0)).toBe(true);
});
```

- [ ] **Step 3:** 두 테스트 파일이 FAIL하는지 확인한다.
- [ ] **Step 4:** `stats.ts`를 구현한다.
- [ ] **Step 5:** `popularity.ts`를 아래 계산 그대로 구현한다.
  - 대상은 88회 이후다. `expected(rank) = sales / 1000 * ways / 8145060`이며 `ways`는 1등 1, 5등 182780이다.
  - `y = ln(winners[4] / expected(5등))`, `m`은 `y`의 평균이다.
  - 행 벡터 `v`는 45칸이고, 포함된 번호는 `1 - 6/45`, 나머지는 `-6/45`다.
  - `(Σ v vᵀ + 2I) β = Σ v (y - m)`을 부분 피벗 가우스 소거로 푼다.
  - `leastPopularThirdRatio`: 대상 `N`개를 순서대로 8구간(`floor(N*k/8)`)으로 나눈다. 구간마다 나머지로 추정해 점수를 매긴다. 전체를 점수 오름차순으로 정렬하고 앞 `floor(N/3)`개의 `1등 당첨자 합 / 1등 기대치 합`을 낸다.
- [ ] **Step 6:** `npx vitest run tests/stats.test.ts tests/popularity.test.ts`가 PASS하는지 확인한다. 기준값과 다르면 테스트 값을 바꾸지 말고 계산을 고친다.
- [ ] **Step 7:** `git add -A && git commit -m "feat: add draw statistics and number popularity"`

### Task 4: 추천 방식

**Files:**
- Create: `src/core/methods.ts`
- Test: `tests/methods.test.ts`

**Interfaces:**
- Consumes: Task 2와 Task 3의 함수
- Produces:

```ts
export type Context = { draws: Draw[]; popularity: number[] };
export type Pool = { games: Game[]; relaxed: boolean };
export type Result = { games: Game[]; notices: string[] };
export const METHOD_LABELS: Record<MethodId, string>;
export const ANALYSIS_WEIGHTS: { frequency: 0.4; shape: 0.4; pair: 0.2 };
export function buildPool(m: "unpopular" | "analysis" | "balanced", ctx: Context, c: Constraints, minSize: number, rng: Rng): Pool;
export function weightedCombo(weights: number[], c: Constraints, rng: Rng): number[];
export function methodWeights(m: "hot" | "cold", draws: Draw[]): number[];
export function recommend(m: MethodId, ctx: Context, c: Constraints, count: number, rng: Rng): Result;
export function reasons(m: MethodId, g: Game, ctx: Context): string[];
```

`METHOD_LABELS`: `비인기 조합형`, `전체 분석형`, `통계형(자주 나온 번호)`, `통계형(오래 안 나온 번호)`, `균형형`, `완전 랜덤`

- [ ] **Step 1: 실패하는 테스트 작성** (`ctx`는 1255회 fixture와 그 인기도)

```ts
const ids: MethodId[] = ["unpopular", "analysis", "hot", "cold", "balanced", "random"];
test.each(ids)("%s: 제약을 지키는 서로 다른 5게임", (m) => {
  const { games } = recommend(m, ctx, { fixed: [7], excluded: [1, 2] }, 5, seededRng(1));
  expect(games).toHaveLength(5);
  expect(new Set(games.map(g => String(g.numbers))).size).toBe(5);
  for (const { numbers: n } of games) {
    expect(new Set(n).size).toBe(6);
    expect(n.every(v => v >= 1 && v <= 45)).toBe(true);
    expect(n.includes(7) && !n.includes(1) && !n.includes(2)).toBe(true);
  }
});
test.each(ids)("%s: 조합이 2개뿐이면 2게임 이하와 안내", (m) => {
  const c = { fixed: [3, 12, 24, 33, 41], excluded: range(1, 45).filter(n => ![3, 12, 24, 33, 41, 18, 28].includes(n)) };
  const r = recommend(m, ctx, c, 5, seededRng(1));
  expect(r.games).toHaveLength(2);
  expect(r.notices).toContain("가능한 조합이 부족해 2게임만 뽑았습니다.");
});
test("비인기 조합형은 인기도 낮은 1/3이고 몰리지 않는다", () => {
  const pool = buildPool("unpopular", ctx, none, 5, seededRng(2)).games;
  const all = candidates(none, seededRng(9)).filter(isSpread).map(n => popularitySum(ctx.popularity, n)).sort((a, b) => a - b);
  expect(pool.every(g => isSpread(g.numbers))).toBe(true);
  expect(Math.max(...pool.map(g => popularitySum(ctx.popularity, g.numbers)))).toBeCloseTo(all[Math.floor(all.length / 3)], 2);
});
test("조건을 만족할 수 없으면 생략하고 알린다", () => {
  const c = { fixed: [1, 2, 3, 4, 5], excluded: [] };
  for (const m of ["unpopular", "balanced"] as const)
    expect(recommend(m, ctx, c, 1, seededRng(1)).notices).toContain("고정수 때문에 일부 조건을 빼고 뽑았습니다.");
});
test("전체 분석형은 상위 1%이고 과거 1등 조합을 뺀다", () => {
  expect(ANALYSIS_WEIGHTS).toEqual({ frequency: 0.4, shape: 0.4, pair: 0.2 });
  const size = buildPool("analysis", ctx, none, 5, seededRng(3)).games.length;
  expect(size).toBeGreaterThanOrEqual(99);
  expect(size).toBeLessThanOrEqual(100);
  const c = { fixed: [4, 14, 16, 23, 31], excluded: [] };
  const games = buildPool("analysis", ctx, c, 40, seededRng(3)).games;
  expect(games).toHaveLength(39);
  expect(games.map(g => String(g.numbers))).not.toContain("4,14,16,23,31,45");
});
test("통계형 가중치", () => {
  expect(methodWeights("hot", draws)[27]).toBe(21);
  expect(methodWeights("cold", draws)[30]).toBe(gaps(draws)[30] + 1);
});
```

- [ ] **Step 2:** `npx vitest run tests/methods.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** `buildPool`을 구현한다. 선택 범위는 `max(비율로 정한 개수, minSize)`이고 후보 수를 넘지 않는다.
  - `balanced`: 조건을 통과한 전부
  - `unpopular`: `isSpread`를 통과한 후보 중 인기도 합이 낮은 `floor(1/3)`
  - `analysis`: 과거 1등 조합을 뺀 후보 중 점수 상위 `ceil(1%)`
  - `balanced`와 `unpopular`는 통과한 후보가 0개일 때만 조건을 생략하고 `relaxed: true`로 둔다.
- [ ] **Step 4:** 전체 분석형 점수를 구현한다.
  - 빈도는 전체 출현 횟수 합, 짝은 15개 짝의 횟수 합이다.
  - 모양은 홀수 개수(7종), `floor(합계/20)`(12종), 번호대 개수(5종) 각각의 `ln((과거 횟수 + 1) / (회차 수 + 종류 수))` 합이다.
  - 각 값을 후보 안의 백분위 0~100으로 바꾼다. 같은 값은 평균 순위를 쓴다. 후보가 1개면 100이다.
  - `score`는 가중 평균을 반올림한 정수다. 정렬은 반올림 전 값으로 한다.
- [ ] **Step 5:** `weightedCombo`, `methodWeights`, `recommend`를 구현한다. `recommend`는 pool에서 중복 없이 뽑는다. 랜덤과 통계형은 서로 다른 조합이 `min(count, countCombos)`개 모일 때까지 뽑는다.
- [ ] **Step 6:** `reasons`를 구현하고 아래 형식을 테스트로 고정한다. 해당 번호가 없으면 그 줄을 뺀다.

| 방식 | 문구 |
|---|---|
| 공통 첫 줄 | `홀짝 4:2 · 합계 154` |
| 비인기 조합형 | `덜 고르는 번호: 29, 45` (인기도가 낮은 15개에 드는 번호) |
| 전체 분석형 | `분석 점수 87점`, `자주 나온 번호: 13, 34` (전체 횟수 상위 15개에 드는 번호) |
| 통계형(자주) | `최근 100회: 16번 20회, 27번 20회, 28번 19회` (횟수가 많은 세 번호) |
| 통계형(오래) | `미출현: 17번 29회, 30번 27회, 3번 25회` (기간이 긴 세 번호) |

- [ ] **Step 7:** 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 8:** `git add -A && git commit -m "feat: add recommendation methods"`

### Task 5: 과거 회차 검증

**Files:**
- Create: `src/core/backtest.ts`
- Test: `tests/backtest.test.ts`

**Interfaces:**
- Consumes: `buildPool`, `weightedCombo`, `methodWeights`, `randomCombo`, `fitPopularity`, `seededRng`
- Produces:

```ts
export type BacktestRow = { method: MethodId; games: number; avgMatches: number; threePlusRate: number };
export type PickFn = (m: MethodId, past: Draw[], rng: Rng) => number[][];
export const pickHundred: PickFn;
export function backtest(draws: Draw[], from?: number, pick?: PickFn): BacktestRow[]; // from 기본 101
```

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
test("직전 회차까지만 넘긴다", () => {
  const seen: number[] = [];
  backtest(draws, 1254, (_m, past) => { seen.push(past.at(-1)!.no); return [[1, 2, 3, 4, 5, 6]]; });
  expect(new Set(seen)).toEqual(new Set([1253, 1254]));
});
test("맞은 개수를 센다", () => {
  const rows = backtest(draws, 1255, () => [[4, 14, 16, 1, 2, 3], [1, 2, 3, 5, 6, 7]]);
  expect(rows).toHaveLength(6);
  expect(rows[0]).toMatchObject({ games: 2, avgMatches: 1.5, threePlusRate: 0.5 });
});
test("같은 데이터면 결과가 같고 회차마다 100게임이다", () => {
  const a = backtest(draws, 1253);
  expect(a).toEqual(backtest(draws, 1253));
  expect(a.every(r => r.games === 300)).toBe(true);
});
```

- [ ] **Step 2:** `npx vitest run tests/backtest.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** 구현한다. 시드는 `회차 * 10 + 방식 순번`이다. pool을 쓰는 방식은 회차마다 pool을 한 번 만들고 100게임을 중복을 허용해 뽑는다. 보너스 번호는 세지 않는다.
- [ ] **Step 4:** 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 5:** `git add -A && git commit -m "feat: add backtest"`

### Task 6: 데이터 갱신

**Files:**
- Create: `scripts/sources.ts`, `scripts/validate.ts`, `scripts/update.ts`, `public/data/draws.json`, `public/data/derived.json`
- Test: `tests/update.test.ts`

**Interfaces:**
- Produces:

```ts
// src/core/types.ts에 추가
export type Derived = { lastDraw: number; popularity: number[]; leastPopularRatio: number; backtest: BacktestRow[] };
// sources.ts
export function parseOfficial(json: unknown): Draw[];
export function parseMirror(json: unknown): Draw[];
export function fetchDraws(fetchFn: typeof fetch, today: Date, previous: Draw[]): Promise<Draw[]>;
// validate.ts
export function validateDraws(next: Draw[], previous: Draw[]): void;  // 문제가 있으면 throw
// update.ts
export function runUpdate(dir: string, fetchFn: typeof fetch, today: Date): Promise<"updated" | "unchanged">;
```

| `Draw` | 공식 (`data.list[]`) | 예비 (`[]`) |
|---|---|---|
| `no` | `ltEpsd` | `draw_no` |
| `date` | `ltRflYmd` (`YYYYMMDD`) | `date` 앞 10자 |
| `numbers` | `tm1WnNo`~`tm6WnNo` | `numbers` |
| `bonus` | `bnsWnNo` | `bonus_no` |
| `sales` | `wholEpsdSumNtslAmt` | `total_sales_amount` |
| `winners` | `rnk1WnNope`~`rnk5WnNope` | `divisions[].winners` (없으면 0) |

- [ ] **Step 1:** 테스트를 작성한다. 가짜 `fetch`와 임시 폴더를 쓰며, 실제 네트워크에 접속하지 않는다.
  - 두 파서가 1255회 응답을 같은 `Draw`로 바꾼다: `numbers [4,14,16,23,31,45]`, `bonus 27`, `date "2026-12-19"`, `sales 118753945000`, `winners [14,73,3266,165982,2604574]`
  - 공식 출처가 HTML을 200으로 주면 예비 출처를 쓴다.
  - 공식 데이터가 `validateDraws`를 통과하지 못해도 예비 출처를 쓴다.
  - `validateDraws`는 다음에서 throw한다: 회차 누락, 중복 번호, 범위 밖 번호, 보너스 겹침, 기존 회차의 번호 변경, 기존보다 적은 회차, 88회 이후의 `sales` 또는 5등 당첨자 수가 0
  - 두 출처가 모두 실패하면 `runUpdate`가 reject되고 두 파일의 내용이 그대로다.
  - 새 회차가 없고 `derived.lastDraw`가 최신이면 `"unchanged"`를 돌려주고 파일을 쓰지 않는다.
- [ ] **Step 2:** `npx vitest run tests/update.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** 구현한다. 공식 주소의 끝 회차는 2002-12-07을 1회로 세어 `today`까지의 주 수로 계산한다. 요청 제한 시간은 30초다. 계산을 모두 끝낸 뒤 임시 파일에 쓰고 이름을 바꿔 저장한다.
- [ ] **Step 4:** 같은 명령이 PASS하는지 확인한다.
- [ ] **Step 5:** `npm run update-data`를 실제로 한 번 실행한다. `draws.json`이 1회부터 빠짐없이 있고, `derived.json`의 검증 결과가 6행이며 각 `avgMatches`가 0.72~0.88인지 확인한다. 범위를 벗어나면 미래 데이터가 섞였는지 먼저 조사한다.
- [ ] **Step 6:** `git add -A && git commit -m "feat: add weekly data update"`

### Task 7: 추천 화면

**Files:**
- Create: `index.html`, `src/ui/main.ts`, `src/ui/recommend.ts`, `src/ui/style.css`
- Test: `tests/recommend-ui.test.ts` (jsdom)

**Interfaces:**
- Consumes: `recommend`, `reasons`, `METHOD_LABELS`, `constraintError`, `cryptoRng`, `Derived`
- Produces:

```ts
export type AppData = { draws: Draw[]; derived: Derived };
export function loadData(fetchFn: typeof fetch): Promise<AppData>;              // main.ts
export function isStale(latestDate: string, now: Date): boolean;                // main.ts
export function mountRecommend(root: HTMLElement, data: AppData, rng: Rng): void;
export function formatCopy(m: MethodId, games: Game[]): string;
```

- [ ] **Step 1:** 테스트를 작성한다.
  - 처음 선택은 `비인기 조합형`이고 게임 수는 5다.
  - `통계형`을 고를 때만 `자주 나온 번호`와 `오래 안 나온 번호` 선택이 보인다.
  - 번호판에서 번호를 누르면 선택 안 함, 고정, 제외 순서로 바뀐다. 고정이 이미 5개면 바로 제외가 된다.
  - 제약 오류가 있으면 뽑지 않고 그 문구를 보여준다.
  - `번호 뽑기`를 누르면 게임, 이유, 안내가 보인다.
  - `formatCopy("random", [{ numbers: [1, 2, 3, 4, 5, 6] }])`는 `"완전 랜덤\n1, 2, 3, 4, 5, 6"`이다.
  - 클립보드가 없거나 거부되면 `복사하지 못했습니다. 아래 번호를 길게 눌러 복사하세요.`와 읽기 전용 텍스트 상자가 보인다.
  - 데이터를 받지 못하면 `당첨번호를 불러오지 못했습니다.`와 `다시 시도` 버튼이 보인다.
  - `isStale("2026-12-19", ...)`는 한국 시간 2026-12-27에 `false`, 2026-12-28에 `true`다. `true`면 `데이터가 오래됐습니다`가 보인다.
  - `1255회까지 반영`과 확률 안내가 각각 한 번 보인다.
- [ ] **Step 2:** `npx vitest run tests/recommend-ui.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** 화면을 구현한다. 데이터 주소는 `import.meta.env.BASE_URL + "data/draws.json"`과 `"data/derived.json"`이다. 탭은 `추천`, `통계` 두 개다. 번호 공은 1~10 노랑, 11~20 파랑, 21~30 빨강, 31~40 회색, 41~45 초록이다. 누르는 영역은 44px 이상이고, 고정과 제외는 색 외에 글자로도 구분한다. 모든 문자열은 `textContent`로 넣는다.
- [ ] **Step 4:** 테스트가 PASS하는지 확인한다.
- [ ] **Step 5:** 브라우저 375px 너비에서 여섯 가지 선택을 모두 뽑아본다. 가로 스크롤과 콘솔 오류가 없어야 한다.
- [ ] **Step 6:** `git add -A && git commit -m "feat: add recommendation screen"`

### Task 8: 통계 화면

**Files:**
- Create: `src/ui/stats.ts`
- Modify: `src/ui/main.ts`, `src/ui/style.css`
- Test: `tests/stats-ui.test.ts` (jsdom)

**Interfaces:**
- Consumes: `AppData`, `frequency`, `gaps`, `METHOD_LABELS`
- Produces: `export function mountStats(root: HTMLElement, data: AppData): void;`

- [ ] **Step 1:** 테스트를 작성한다.
  - 최근 당첨번호가 1255회부터 10개 보이고 보너스가 구분된다.
  - 출현 횟수는 `전체`에서 34번이 188회, `최근 100회`에서 27번이 20회다.
  - 미출현 기간이 45개 번호 모두 나온다.
  - 검증 표에 여섯 줄과 이론값 `0.80개`, `2.38%`가 보인다.
  - 검증 표 아래에 `비인기 조합형의 장점은 맞은 개수가 아니라 당첨금을 나눌 사람이 적을 수 있다는 점입니다.`가 보인다.
  - 그 아래에 `인기가 낮은 조합은 1등 당첨자가 기대치의 92%였습니다.`가 보인다. 숫자는 `leastPopularRatio`로 계산한다.
- [ ] **Step 2:** `npx vitest run tests/stats-ui.test.ts`가 FAIL하는지 확인한다.
- [ ] **Step 3:** 구현한다. 출현 횟수와 미출현 기간은 CSS 가로 막대로 그리고 숫자를 함께 쓴다. 정렬은 `번호순`과 `많은 순`을 고를 수 있다.
- [ ] **Step 4:** `npm test && npm run build`가 성공하는지 확인한다.
- [ ] **Step 5:** 브라우저 375px 너비에서 통계 탭과 탭 전환을 확인한다.
- [ ] **Step 6:** `git add -A && git commit -m "feat: add statistics screen"`

### Task 9: 자동 갱신과 배포

**Files:**
- Create: `.github/workflows/update-deploy.yml`, `README.md`

- [ ] **Step 1:** 워크플로를 작성한다.
  - 실행 조건: `schedule` `0 0 * * 0`과 `0 0 * * 1`(한국 시간 일요일과 월요일 09:00), `workflow_dispatch`, `main` push
  - 순서: checkout, Node 26, `npm ci`, push가 아닐 때만 `npm run update-data`, `npm test`, `npm run build`, 바뀐 `public/data`가 있으면 commit과 push, Pages 배포
  - 앞 단계가 실패하면 commit과 배포를 하지 않는다. 동시 실행은 `concurrency`로 막는다.
  - 권한은 `contents: write`, `pages: write`, `id-token: write`만 준다.
- [ ] **Step 2:** `README.md`에 로컬 실행, 테스트, 수동 갱신 명령과 데이터 출처를 적는다.
- [ ] **Step 3:** `npm ci && npm test && npm run build`가 성공하는지 확인하고 commit한다: `ci: add weekly update and deploy`
- [ ] **Step 4: 사용자 확인.** 저장소 이름과 공개 범위를 묻고 승인을 기다린다. 이 컴퓨터에는 `gh`가 없으므로 저장소 생성과 Pages 설정은 사용자가 GitHub 웹에서 한다.
- [ ] **Step 5:** 승인 후 push하고 워크플로를 수동 실행한다. 로그에서 공식 출처와 예비 출처 중 무엇을 썼는지 확인하고, 배포된 링크를 휴대폰 너비에서 연다.
