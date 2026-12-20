import { Drawing } from "./drawing.ts";
import type { CreateView, View } from "./index.ts";

type Kept = { holder: HTMLElement; view: View };

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * 3D 화면을 하나만 만들어 두고 추첨할 때마다 다시 쓴다.
 * 무늬와 셰이더 준비가 오래 걸려서, 버튼을 누른 뒤에 시작하면 추첨기가 늦게 뜬다.
 */
export function keepWarm(load: () => Promise<CreateView>) {
  let ready: Promise<Kept> | null = null;
  let tooSlow = false;

  const build = async (): Promise<Kept> => {
    const create = await load();
    // 화면이 오래 멈추지 않게 작업을 나눈다.
    await nextTask();
    const holder = document.createElement("div");
    holder.className = "view3d";
    const view = create(holder);
    const kept = { holder, view };
    holder.addEventListener("webglcontextlost", () => {
      // 추첨 중이면 추첨기가 2D로 바꾸면서 버린다.
      if (!holder.parentElement) discard(kept);
    }, true);
    await nextTask();
    view.resize(375, 450);
    view.render(new Drawing([[1, 2, 3, 4, 5, 6]], Math.random));
    return kept;
  };
  const get = () => {
    if (!ready) {
      const building = build();
      ready = building;
      building.catch(() => {
        if (ready === building) ready = null;
      });
    }
    return ready;
  };
  const discard = ({ holder, view }: Kept) => {
    ready = null;
    holder.remove();
    view.dispose();
  };

  return {
    prepare: async (): Promise<void> => {
      await get().catch(() => {});
    },
    load3d: async (): Promise<CreateView> => {
      if (tooSlow) throw new Error("3D가 느린 기기");
      const kept = await get();
      return (host) => {
        host.append(kept.holder);
        return {
          render: kept.view.render,
          resize: kept.view.resize,
          dispose() {
            if (kept.holder.parentElement === host) kept.holder.remove();
          },
          discard(reason) {
            if (reason === "slow") tooSlow = true;
            discard(kept);
          },
        };
      };
    },
  };
}
