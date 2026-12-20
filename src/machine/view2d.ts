import { HOLE, slotX, TRAY_Y, type Drawing } from "./drawing.ts";
import type { View } from "./index.ts";
import { BALL_HEX, ballColor, INK, NUMBER_FONT } from "./palette.ts";
import { BALL, type Ball } from "./physics.ts";

const WIDTH = 2.45;
const TOP = 1.12;
const BOTTOM = -2.02;

/** WebGL을 쓸 수 없거나 느린 기기용 화면. 같은 추첨을 앞에서 본 모습으로 그린다. */
export function createView2d(host: HTMLElement): View {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  const ctx = canvas.getContext("2d");
  let scale = 1;
  let ox = 0;
  let oy = 0;

  const disc = (x: number, y: number, r: number, fill: string | CanvasGradient) => {
    ctx!.beginPath();
    ctx!.arc(x, y, r, 0, Math.PI * 2);
    ctx!.fillStyle = fill;
    ctx!.fill();
  };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx!.beginPath();
    ctx!.roundRect(x, y, w, h, r);
    ctx!.fillStyle = fill;
    ctx!.fill();
  };
  const drawBall = (b: Ball) => {
    const c = ctx!;
    const shade = c.createRadialGradient(b.x - 0.05, b.y + 0.07, 0.01, b.x, b.y, BALL);
    shade.addColorStop(0, "rgb(255 255 255 / .6)");
    shade.addColorStop(0.45, "rgb(255 255 255 / 0)");
    shade.addColorStop(1, "rgb(5 13 30 / .42)");
    disc(b.x, b.y, BALL, BALL_HEX[ballColor(b.number)]);
    disc(b.x, b.y, BALL, shade);
    disc(b.x, b.y, BALL * 0.6, "#fff");
    c.save();
    c.translate(b.x, b.y);
    c.scale(0.01, -0.01);
    c.fillStyle = INK;
    c.font = `700 12px ${NUMBER_FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(b.number), 0, 0.6);
    c.restore();
  };

  return {
    resize(width, height) {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      scale = Math.min(canvas.width / WIDTH, canvas.height / (TOP - BOTTOM));
      ox = canvas.width / 2;
      oy = canvas.height / 2 + ((TOP + BOTTOM) / 2) * scale;
    },
    render({ globe }: Drawing) {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, -scale, ox, oy);
      const glass = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 1);
      glass.addColorStop(0, "#eef4fe");
      glass.addColorStop(1, "#c3d8f8");
      disc(0, 0, 1.05, "#fff");
      disc(0, 0, 1, glass);
      const byDepth = [...globe.balls].sort((a, b) => a.z - b.z);
      byDepth.filter((b) => !b.out).forEach(drawBall);
      box(-0.64, -1.5, 1.28, 0.7, 0.18, "#3182f6");
      disc(0, HOLE[1], BALL + 0.05, "#0f3a80");
      box(-1.14, TRAY_Y - 0.26, 2.28, 0.52, 0.2, "#fff");
      for (let i = 0; i < 6; i++) disc(slotX(i), TRAY_Y, BALL, "#f2f4f6");
      // 출구보다 안쪽에 있는 공은 받침대에 가려진다.
      byDepth.filter((b) => b.out && b.z > HOLE[2] - BALL).forEach(drawBall);
    },
    dispose: () => canvas.remove(),
  };
}
