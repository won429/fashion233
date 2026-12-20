import type { Rng } from "../core/types.ts";

/** 길이 단위는 유리통 안쪽 반지름이다. 유리통 중심이 원점이고 y가 위, z가 화면 앞이다. */
export const GLOBE = 1;
export const BALL = 0.16;
export type Quat = [x: number, y: number, z: number, w: number];
export type Ball = {
  number: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** 각속도 */
  wx: number; wy: number; wz: number;
  q: Quat;
  /** 유리통 밖으로 나간 공. 물리 계산에서 빠진다. */
  out: boolean;
};

const COUNT = 45;
const SUBSTEP = 1 / 240;
const GRAVITY = 7;
const FAN = 34;
const BOUNCE = 0.45;
const FRICTION = 0.3;
/** 이보다 느린 충돌은 튕기지 않아야 쌓인 공이 떨리지 않는다. */
const REST_SPEED = 0.25;
const WALL = GLOBE - BALL;

/** 각속도로 자세를 dt만큼 돌린다. */
export function spin(q: Quat, wx: number, wy: number, wz: number, dt: number): void {
  const [x, y, z, w] = q;
  const h = dt / 2;
  q[0] += h * (wx * w + wy * z - wz * y);
  q[1] += h * (wy * w + wz * x - wx * z);
  q[2] += h * (wz * w + wx * y - wy * x);
  q[3] += h * (-wx * x - wy * y - wz * z);
  const n = Math.hypot(...q);
  for (let i = 0; i < 4; i++) q[i] /= n;
}

export class Globe {
  readonly balls: Ball[] = [];
  /** 바람 세기 0~1 */
  fan = 0;
  /** 출구로 끌려가는 공. 다른 공을 밀어내고 자신은 밀리지 않는다. */
  pulled: Ball | null = null;
  private clock = 0;
  private time = 0;
  private readonly phase: number[];

  constructor(rng: Rng) {
    const numbers = Array.from({ length: COUNT }, (_, i) => i + 1);
    for (let i = COUNT - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
    }
    // 겹치지 않는 격자에 놓고 떨어뜨려 쌓는다.
    const gap = BALL * 2.15;
    const spots: [number, number, number][] = [];
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++)
        for (let z = -2; z <= 2; z++)
          if (Math.hypot(x, y, z) * gap < WALL) spots.push([x * gap, y * gap, z * gap]);
    spots.sort((a, b) => a[1] - b[1]);
    const turn = () => rng() * 2 - 1;
    numbers.forEach((number, i) => {
      const [x, y, z] = spots[i];
      const q: Quat = [turn(), turn(), turn(), turn() + 1.5];
      const n = Math.hypot(...q);
      this.balls.push({
        number, x: x + turn() * 0.01, y, z: z + turn() * 0.01,
        vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0,
        q: q.map((v) => v / n) as Quat, out: false,
      });
    });
    this.phase = numbers.map(() => rng() * Math.PI * 2);
    for (let i = 0; i < 240; i++) this.substep();
  }

  step(dt: number): void {
    this.clock += dt;
    while (this.clock >= SUBSTEP) {
      this.clock -= SUBSTEP;
      this.substep();
    }
  }

  private substep(): void {
    const dt = SUBSTEP;
    const active = this.balls.filter((b) => !b.out);
    const drag = Math.exp(-0.5 * dt);
    this.time += dt;
    for (const b of active) {
      if (b !== this.pulled) {
        this.blow(b, dt);
        b.vy -= GRAVITY * dt;
        b.vx *= drag;
        b.vy *= drag;
        b.vz *= drag;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      spin(b.q, b.wx, b.wy, b.wz, dt);
      b.wx *= drag;
      b.wy *= drag;
      b.wz *= drag;
    }
    for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) this.collide(active[i], active[j]);
    for (const b of active) this.hitWall(b);
  }

  /** 바닥 가운데에서 위로 부는 바람과 약한 회오리 */
  private blow(b: Ball, dt: number): void {
    if (this.fan === 0) return;
    const f = this.fan * dt;
    const core = Math.exp(-(b.x * b.x + b.z * b.z) / 0.16) * Math.max(0, Math.min(1, (0.75 - b.y) / 1.1));
    const p = this.phase[b.number - 1];
    b.vy += FAN * core * f;
    b.vx += (-2.2 * b.z + 2.6 * Math.sin(this.time * 5.1 + p)) * f;
    b.vz += (2.2 * b.x + 2.6 * Math.cos(this.time * 4.3 + p * 1.7)) * f;
  }

  private collide(a: Ball, b: Ball): void {
    let nx = b.x - a.x, ny = b.y - a.y, nz = b.z - a.z;
    const d2 = nx * nx + ny * ny + nz * nz;
    if (d2 >= 4 * BALL * BALL || d2 === 0) return;
    const d = Math.sqrt(d2);
    nx /= d; ny /= d; nz /= d;
    const ma = a === this.pulled ? 0 : 1;
    const mb = b === this.pulled ? 0 : 1;
    const push = ((2 * BALL - d) * 0.6) / (ma + mb);
    a.x -= nx * push * ma; a.y -= ny * push * ma; a.z -= nz * push * ma;
    b.x += nx * push * mb; b.y += ny * push * mb; b.z += nz * push * mb;
    // 닿은 점의 상대 속도
    const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
    const rx = b.vx - a.vx - BALL * (sy * nz - sz * ny);
    const ry = b.vy - a.vy - BALL * (sz * nx - sx * nz);
    const rz = b.vz - a.vz - BALL * (sx * ny - sy * nx);
    const vn = rx * nx + ry * ny + rz * nz;
    if (vn >= 0) return;
    const jn = (-(1 + (vn < -REST_SPEED ? BOUNCE : 0)) * vn) / (ma + mb);
    const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz;
    const vt = Math.hypot(tx, ty, tz);
    const jt = vt > 1e-9 ? Math.min(FRICTION * jn, vt / 7) / vt : 0;
    const jx = jn * nx - jt * tx, jy = jn * ny - jt * ty, jz = jn * nz - jt * tz;
    a.vx -= jx * ma; a.vy -= jy * ma; a.vz -= jz * ma;
    b.vx += jx * mb; b.vy += jy * mb; b.vz += jz * mb;
    // 속이 찬 공의 관성 모멘트 2/5 r²
    const k = -2.5 / BALL;
    const wx = k * (ny * jz - nz * jy), wy = k * (nz * jx - nx * jz), wz = k * (nx * jy - ny * jx);
    a.wx += wx; a.wy += wy; a.wz += wz;
    b.wx += wx; b.wy += wy; b.wz += wz;
  }

  private hitWall(b: Ball): void {
    const d = Math.hypot(b.x, b.y, b.z);
    if (d <= WALL) return;
    const nx = b.x / d, ny = b.y / d, nz = b.z / d;
    b.x = nx * WALL; b.y = ny * WALL; b.z = nz * WALL;
    const rx = b.vx + BALL * (b.wy * nz - b.wz * ny);
    const ry = b.vy + BALL * (b.wz * nx - b.wx * nz);
    const rz = b.vz + BALL * (b.wx * ny - b.wy * nx);
    const vn = rx * nx + ry * ny + rz * nz;
    if (vn <= 0) return;
    const jn = (1 + (vn > REST_SPEED ? BOUNCE : 0)) * vn;
    const tx = rx - vn * nx, ty = ry - vn * ny, tz = rz - vn * nz;
    const vt = Math.hypot(tx, ty, tz);
    const jt = vt > 1e-9 ? Math.min(FRICTION * jn, vt / 3.5) / vt : 0;
    const jx = -jn * nx - jt * tx, jy = -jn * ny - jt * ty, jz = -jn * nz - jt * tz;
    b.vx += jx; b.vy += jy; b.vz += jz;
    const k = 2.5 / BALL;
    b.wx += k * (ny * jz - nz * jy);
    b.wy += k * (nz * jx - nx * jz);
    b.wz += k * (nx * jy - ny * jx);
  }
}
