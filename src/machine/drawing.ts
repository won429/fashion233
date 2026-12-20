import type { Rng } from "../core/types.ts";
import { BALL, GLOBE, Globe, type Ball, type Quat } from "./physics.ts";

type Vec = [number, number, number];
export type Phase = "mixing" | "drawing" | "sorting" | "done";

/** 받침대 앞면의 출구와 공이 놓이는 선반. 화면들이 같은 값을 쓴다. */
export const HOLE: Vec = [0, -1.13, 0.76];
export const TRAY_Y = -1.66;
export const TRAY_Z = 1.1;
const SLOT_GAP = 0.35;
export const slotX = (i: number) => (i - 2.5) * SLOT_GAP;

const MIX = 2.4;
const PULL_SPEED = 2.6;
/** 한 공이 빠져나간 뒤 다음 공을 끌기까지의 시간 */
const NEXT = 0.5;
const DROP = 0.3;
const EMERGE = 0.22;
const FLY = 0.42;
const BOUNCE = 0.2;
const OUT = DROP + EMERGE + FLY + BOUNCE;
const PAUSE = 0.35;
const SORT = 0.8;
const HOLD = 0.9;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

/** 앞을 보되 선반을 내려다보는 시선에 맞춰 살짝 위로 기울인 자세 */
const FRONT: Quat = [-Math.sin(0.08), 0, 0, Math.cos(0.08)];

function slerp(a: Quat, b: Quat, t: number): Quat {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot *= sign;
  let ka = 1 - t;
  let kb = t;
  if (dot < 0.9995) {
    const angle = Math.acos(dot);
    ka = Math.sin(ka * angle) / Math.sin(angle);
    kb = Math.sin(kb * angle) / Math.sin(angle);
  }
  const q = a.map((v, i) => v * ka + b[i] * kb * sign) as Quat;
  const n = Math.hypot(...q);
  return q.map((v) => v / n) as Quat;
}

/** x축으로 angle만큼 더 돌린다. */
function tumble(q: Quat, angle: number): Quat {
  const s = Math.sin(angle / 2);
  const c = Math.cos(angle / 2);
  const [x, y, z, w] = q;
  return [c * x + s * w, c * y - s * z, c * z + s * y, c * w - s * x];
}

/** 자리를 바꿀 때 오른쪽으로 가는 공은 위로, 왼쪽으로 가는 공은 앞으로 비켜 간다. */
const DETOUR = [0, 0.26, 0.45, 0.62, 0.81, 0.98];
export function sortPosition(from: number, to: number, t: number): Vec {
  const bend = DETOUR[Math.abs(to - from)] * Math.sin(Math.PI * t);
  return [mix(slotX(from), slotX(to), t), TRAY_Y + (to > from ? bend : 0), TRAY_Z + (to < from ? bend : 0)];
}

type Leaving = { ball: Ball; slot: number; from: Vec; q: Quat; t: number };

/** 정해진 번호를 추첨기가 하나씩 꺼내는 연출. 화면에 그리는 방법은 모른다. */
export class Drawing {
  readonly globe: Globe;
  phase: Phase = "mixing";
  /** 지금까지 출구로 나온 번호. 나온 순서다. */
  readonly drawn: number[] = [];
  private readonly order: Ball[];
  private readonly leaving: Leaving[] = [];
  private time = 0;
  private wait = MIX;

  constructor(numbers: number[], rng: Rng) {
    this.globe = new Globe(rng);
    this.order = numbers.map((n) => this.globe.balls[this.globe.balls.findIndex((b) => b.number === n)]);
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
  }

  step(dt: number): void {
    if (this.phase === "done") return;
    this.time += dt;
    this.wait -= dt;
    const blowing = this.phase === "mixing" || this.phase === "drawing";
    this.globe.fan = blowing ? Math.min(1, this.time / 0.5) : Math.max(0, this.globe.fan - dt * 2);
    if (this.phase === "mixing" && this.wait <= 0) this.phase = "drawing";
    if (this.phase === "drawing") this.pull(dt);
    this.globe.step(dt);
    for (const l of this.leaving) if (l.t < OUT) this.carry(l, dt);
    if (this.phase === "drawing" && this.leaving.length === this.order.length && this.leaving.every((l) => l.t >= OUT)) {
      this.phase = "sorting";
      this.wait = PAUSE + SORT + HOLD;
    }
    if (this.phase === "sorting") this.sort();
  }

  /** 다음 공을 출구로 끌어오고, 닿으면 통 밖으로 내보낸다. */
  private pull(dt: number): void {
    const ball = this.order[this.leaving.length];
    if (!ball || this.wait > 0) return;
    this.globe.pulled = ball;
    const exitY = -(GLOBE - BALL);
    const d = Math.hypot(ball.x, ball.y - exitY, ball.z);
    if (d < 0.06) {
      this.globe.pulled = null;
      ball.out = true;
      this.leaving.push({ ball, slot: this.leaving.length, from: [ball.x, ball.y, ball.z], q: [...ball.q], t: 0 });
      this.wait = NEXT;
      return;
    }
    const k = Math.min(1, dt * 9);
    const speed = Math.min(PULL_SPEED, d / dt);
    ball.vx = mix(ball.vx, (-ball.x / d) * speed, k);
    ball.vy = mix(ball.vy, ((exitY - ball.y) / d) * speed, k);
    ball.vz = mix(ball.vz, (-ball.z / d) * speed, k);
  }

  private carry(l: Leaving, dt: number): void {
    l.t = Math.min(OUT, l.t + dt);
    const { ball, from } = l;
    const x = slotX(l.slot);
    const lip = HOLE[2] + BALL * 0.9;
    let t = l.t;
    if (t < DROP) {
      const k = t / DROP;
      [ball.x, ball.y, ball.z] = [from[0] * (1 - k), mix(from[1], HOLE[1], k * k), from[2] * (1 - k)];
      return;
    }
    if (!this.drawn.includes(ball.number)) this.drawn.push(ball.number);
    t -= DROP;
    // 구르며 나와서 숫자가 앞을 보게 멈춘다.
    const roll = ease(Math.min(1, t / (EMERGE + FLY)));
    ball.q = tumble(slerp(l.q, FRONT, roll), (roll - 1) * Math.PI * 2);
    if (t < EMERGE) {
      [ball.x, ball.y, ball.z] = [0, HOLE[1], mix(HOLE[2] - BALL * 1.1, lip, t / EMERGE)];
      return;
    }
    t -= EMERGE;
    const k = Math.min(1, t / FLY);
    ball.x = mix(0, x, k);
    ball.z = mix(lip, TRAY_Z, k);
    if (k < 1) {
      ball.y = mix(HOLE[1], TRAY_Y, k * k) + 0.16 * Math.sin(Math.PI * k);
      return;
    }
    const b = Math.min(1, (t - FLY) / BOUNCE);
    ball.y = TRAY_Y + 0.07 * 4 * b * (1 - b);
  }

  private sort(): void {
    const sorted = this.leaving.map((l) => l.ball.number).sort((a, b) => a - b);
    const t = ease(Math.max(0, Math.min(1, (SORT + HOLD - this.wait) / SORT)));
    for (const { ball, slot } of this.leaving) [ball.x, ball.y, ball.z] = sortPosition(slot, sorted.indexOf(ball.number), t);
    if (this.wait <= 0) this.phase = "done";
  }
}
