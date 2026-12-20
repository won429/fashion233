import { cryptoRng } from "../core/rng.ts";
import { Drawing } from "./drawing.ts";
import { createView2d } from "./view2d.ts";
import { keepWarm } from "./warm.ts";

export type View = {
  render(drawing: Drawing): void;
  resize(width: number, height: number): void;
  dispose(): void;
  /** 다시 쓸 수 없게 된 화면을 버린다. 없으면 dispose로 충분하다. */
  discard?(reason: "slow" | "lost"): void;
};
export type CreateView = (host: HTMLElement) => View;
export type PlayOptions = {
  /** 게임마다 공을 섞기 시작할 때 부른다. game은 0부터 센다. */
  onStart?: (game: number) => void;
  /** 공이 출구로 나올 때마다 부른다. */
  onDraw: (number: number, order: number, game: number) => void;
  /** 게임마다 자리를 정리하기 시작할 때 부른다. */
  onComplete?: (game: number) => void;
  signal?: AbortSignal;
  load3d?: () => Promise<CreateView>;
  load2d?: CreateView;
};

/** 3D를 이보다 오래 받아야 하면 2D로 시작한다. */
const LOAD_LIMIT = 6000;
const WARMUP_FRAMES = 12;
const SAMPLE_FRAMES = 40;
const SLOW_FRAME = 50;

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("시간 초과")), ms));
const warm = keepWarm(async () => (await import("./view3d.ts")).createView3d);
/** 추첨기를 바로 띄울 수 있게 3D 화면을 미리 만든다. */
export const prepareMachine = warm.prepare;

/** 정해진 게임들을 추첨기로 차례로 보여준다. 끝나거나 건너뛰면 화면을 정리하고 끝난다. */
export async function playMachine(host: HTMLElement, games: number[][], options: PlayOptions): Promise<"done" | "skipped"> {
  const { onStart, onDraw, onComplete, signal, load3d = warm.load3d, load2d = createView2d } = options;
  const aborted = new Promise<"skipped">((resolve) => {
    if (signal?.aborted) resolve("skipped");
    signal?.addEventListener("abort", () => resolve("skipped"), { once: true });
  });
  const open = async () => {
    const create = await Promise.race([load3d(), timeout(LOAD_LIMIT)]).catch(() => null);
    // 받는 동안 건너뛰었으면 정리할 사람이 없으므로 화면을 만들지 않는다.
    if (signal?.aborted) return "skipped";
    try {
      if (create) return { view: create(host), is3d: true };
    } catch {
      // WebGL을 쓸 수 없는 기기
    }
    return { view: load2d(host), is3d: false };
  };
  const opened = await Promise.race([aborted, open()]);
  if (opened === "skipped") return "skipped";
  let { view, is3d } = opened;
  if (signal?.aborted) {
    view.dispose();
    return "skipped";
  }

  const drawing = new Drawing(games, cryptoRng);
  const resize = () => view.resize(host.clientWidth, host.clientHeight);
  const use2d = (reason: "slow" | "lost") => {
    if (view.discard) view.discard(reason);
    else view.dispose();
    view = load2d(host);
    is3d = false;
    resize();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  // 그래픽 장치가 끊기면 화면이 멈추므로 2D로 잇는다.
  const lost = (e: Event) => {
    e.preventDefault();
    if (is3d) use2d("lost");
  };
  host.addEventListener("webglcontextlost", lost, true);

  let frame = 0;
  const finished = new Promise<"done">((resolve) => {
    let last = 0;
    let game = 0;
    let shown = 0;
    let completed = false;
    const gaps: number[] = [];
    const tick = (now: number) => {
      const gap = last ? now - last : 0;
      last = now;
      if (is3d && gap > 0 && gap < 1000 && !document.hidden && gaps.length < WARMUP_FRAMES + SAMPLE_FRAMES) {
        gaps.push(gap);
        if (gaps.length === WARMUP_FRAMES + SAMPLE_FRAMES) {
          const sample = gaps.slice(WARMUP_FRAMES).sort((a, b) => a - b);
          if (sample[SAMPLE_FRAMES / 2] > SLOW_FRAME) use2d("slow");
        }
      }
      drawing.step(Math.min(gap, 100) / 1000);
      if (drawing.game !== game) {
        game = drawing.game;
        shown = 0;
        completed = false;
        onStart?.(game);
      }
      for (; shown < drawing.drawn.length; shown++) onDraw(drawing.drawn[shown], shown, game);
      if (!completed && drawing.phase === "sorting") {
        completed = true;
        onComplete?.(game);
      }
      view.render(drawing);
      if (drawing.phase === "done") resolve("done");
      else frame = requestAnimationFrame(tick);
    };
    onStart?.(0);
    frame = requestAnimationFrame(tick);
  });

  const result = await Promise.race([finished, aborted]);
  cancelAnimationFrame(frame);
  observer.disconnect();
  host.removeEventListener("webglcontextlost", lost, true);
  view.dispose();
  return result;
}
