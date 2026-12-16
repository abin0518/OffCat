import { flushSync } from "react-dom";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  availableMonitors,
  currentMonitor,
  monitorFromPoint,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
  LogicalSize,
  type Monitor,
} from "@tauri-apps/api/window";

import {
  dockSurface,
  capture,
  dock,
  frame,
  nearTab,
  shouldFold,
  restoreLayout,
  type Layout,
  type Rect,
} from "./windowLayout";

const storageKey = "offcat.window.v1";
function display(m: Monitor) {
  const { position: p, size: s } = m.workArea;
  return {
    id: m.name ?? "",
    x: p.x,
    y: p.y,
    width: s.width,
    height: s.height,
    scale: m.scaleFactor,
  };
}
async function bounds() {
  const w = getCurrentWindow();
  const [p, s] = await Promise.all([w.outerPosition(), w.outerSize()]);
  return { x: p.x, y: p.y, width: s.width, height: s.height };
}
async function place(s: Layout) {
  const w = getCurrentWindow(),
    { box: r, clip } = dockSurface(s);
  const full = !s.compact && !s.folded;
  await w.setMinSize(null);
  await w.setResizable(full);
  await w.setPosition(new PhysicalPosition(r.x, r.y));
  await w.setSize(new PhysicalSize(r.width, r.height));
  // Changing monitors may have triggered WM_DPICHANGED during placement.
  await w.setPosition(new PhysicalPosition(r.x, r.y));
  await invoke("dock_region", { clip });
  if (full)
    await w.setMinSize(
      new LogicalSize(
        Math.min(346, r.width / s.display.scale),
        Math.min(450, r.height / s.display.scale),
      ),
    );
}
// Animate within the expanded native bounds; keep the docked edge fixed.
function slide(layout: Layout, opening: boolean) {
  const node = document.querySelector<HTMLElement>(".mini,main");
  if (
    !node ||
    !layout.edge ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const box = frame(layout);
  const tab = frame({ ...layout, folded: true });
  const scale = layout.display.scale;
  const x = (tab.x - box.x) / scale,
    y = (tab.y - box.y) / scale;
  const right = (box.width - tab.width) / scale - x;
  const bottom = (box.height - tab.height) / scale - y;
  const options: KeyframeAnimationOptions = {
    duration: opening ? 340 : 205,
    easing: opening
      ? "cubic-bezier(.32,.08,.24,1)"
      : "cubic-bezier(.4,0,.35,1)",
    fill: opening ? "backwards" : "forwards",
  };
  const animations: Animation[] = [];
  function play(element: Element, keys: Keyframe[]) {
    animations.push(
      element.animate(keys, {
        ...options,
        direction: opening ? "normal" : "reverse",
      }),
    );
  }
  const bg = node.querySelector(".capsule-bg");
  const edge = layout.edge;
  if (bg) {
    const pad = (side: string) => (side === edge ? -25 : 6);
    const contents = node.querySelector(".pill");
    if (contents)
      play(contents, [
        {
          clipPath: `inset(${y + pad("top") - 6}px ${right + pad("right") - 7}px ${bottom + pad("bottom") - 9}px ${x + pad("left") - 7}px round 28px)`,
        },
        { clipPath: "inset(0px 0px 0px 0px round 36px)" },
      ]);
    play(bg, [
      {
        inset: `${y + pad("top")}px ${right + pad("right")}px ${bottom + pad("bottom")}px ${x + pad("left")}px`,
        borderRadius: "28px",
      },
      { inset: "6px 7px 9px 7px", borderRadius: "36px" },
    ]);
  } else {
    play(node, [
      { clipPath: `inset(${y}px ${right}px ${bottom}px ${x}px round 30px)` },
      { clipPath: "inset(0px 0px 0px 0px round 0px)" },
    ]);
  }
  const cat = node.querySelector<HTMLElement>(".ginger");
  if (cat) {
    const r = cat.getBoundingClientRect();
    const dx =
      (edge === "left" ? -3 : edge === "right" ? 3 : 0) +
      x +
      tab.width / (2 * scale) -
      r.x -
      r.width / 2;
    const dy =
      (edge === "top" ? -3 : edge === "bottom" ? 3 : 0) +
      y +
      tab.height / (2 * scale) -
      r.y -
      r.height / 2;
    play(cat, [
      {
        transform: `translate(${dx}px,${dy}px) rotate(${edge === "left" ? 8 : edge === "right" ? -8 : 0}deg) scale(.9)`,
      },
      { transform: "translate(0px,0px) rotate(0deg) scale(1)" },
    ]);
    node.querySelectorAll(".mini-time,.to-tray,.orange-dot").forEach((el) =>
      play(el, [
        { opacity: 0, offset: 0 },
        {
          opacity: 0,
          offset:
            edge === "right" || x > 0
              ? 0.88
              : el.matches(".mini-time")
                ? 0.65
                : 0.88,
        },
        { opacity: 1, offset: 1 },
      ]),
    );
  }
  return animations;
}
function same(a: Rect, b: Rect) {
  return (
    a.width === b.width && a.height === b.height && a.x === b.x && a.y === b.y
  );
}
type Drag = {
  before: Rect;
  dx: number;
  dy: number;
  moved: boolean;
  id: number;
  released?: { x: number; y: number };
  last?: PhysicalPosition;
};
export function useWindow(editing: boolean) {
  const [state, render] = useState<Layout>(),
    [fault, report] = useState("");
  const blocked = useRef(editing);
  blocked.current = editing;
  const control = useRef<
    | {
        change: (patch: Partial<Layout>) => void;
        drag: (dx: number, dy: number, id: number) => void;
      }
    | undefined
  >(undefined);
  useEffect(() => {
    let live = true,
      busy = false,
      drag: Drag | undefined,
      layout: Layout | undefined,
      guard = false;
    let loop = 0,
      lastDisplayCheck = 0,
      dirty = false,
      manual = false,
      awaitingEntry = false;
    const w = getCurrentWindow(),
      dispose: (() => void)[] = [];
    const fail = (e: unknown) => {
      console.error(e);
      if (live) report("窗口调整失败，请重试");
    };
    function commit(s: Layout) {
      if (s.folded || !s.edge) awaitingEntry = false;
      layout = s;
      localStorage.setItem(storageKey, JSON.stringify(s));
      if (live) {
        render(s);
        report("");
      }
    }
    let entering: Animation[] | undefined;
    async function apply(s: Layout) {
      if (busy) return;
      busy = true;

      try {
        const opening = layout?.folded && !s.folded && s.edge === layout.edge;
        const closing =
          layout && !layout.folded && s.folded && layout.edge === s.edge;
        let leaving: Animation[] | undefined;
        if (closing && entering?.[0].playState === "running") {
          leaving = entering;
          for (const a of leaving) {
            if (a.effect) a.effect.updateTiming({ fill: "both" });
            a.updatePlaybackRate(-1.5);
          }
        } else if (closing && layout) leaving = slide(layout, false);
        entering = undefined;
        if (leaving) await Promise.all(leaving.map((a) => a.finished));
        try {
          if (
            layout &&
            (opening || closing) &&
            same(dockSurface(layout).box, dockSurface(s).box)
          ) {
            // No resize or position change on hover. Only the native region changes.
            await invoke("dock_region", { clip: dockSurface(s).clip });
          } else await place(s);
          guard = s.folded && !closing;
          lastDisplayCheck = performance.now();
          flushSync(() => commit(s));
          if (opening) entering = slide(s, true);
        } finally {
          leaving?.forEach((a) => a.cancel());
        }
      } catch (e) {
        fail(e);
        if (layout) {
          render(layout);
          await place(layout).catch(fail);
        }
      } finally {
        busy = false;
      }
    }
    async function screens() {
      const [all, here] = await Promise.all([
        availableMonitors(),
        currentMonitor(),
      ]);
      const primary = here ?? all[0];
      if (!primary) throw Error("No monitor");
      return { all: all.map(display), here: display(primary) };
    }
    // Catch the actual release, even when the user immediately moves away.
    // At fractional DPI prefer native pixels to rounded WebView screen coordinates.
    function release(e: PointerEvent) {
      if (drag && e.pointerId === drag.id && window.devicePixelRatio === 1) {
        drag.released = { x: e.screenX, y: e.screenY };
      }
    }
    window.addEventListener("pointerup", release, true);
    dispose.push(() => window.removeEventListener("pointerup", release, true));
    async function poll() {
      if (!layout || busy) return;
      if (
        !layout.edge &&
        !drag &&
        !dirty &&
        !manual &&
        performance.now() - lastDisplayCheck < 2000
      )
        return;
      const pending = drag;
      const [visible, inside, down, px, py] =
        await invoke<[boolean, boolean, boolean, number, number]>(
          "pointer_state",
        );
      if (!visible || busy || !live) {
        return;
      }
      const now = performance.now();
      if (drag) {
        if (pending !== drag) return;
        const d = drag;
        const { x, y } = d.released ?? { x: px, y: py };
        // Move the native window directly so Windows Snap cannot take over at the edge.
        const left = Math.round(x - d.dx * window.devicePixelRatio);
        const top = Math.round(y - d.dy * window.devicePixelRatio);
        d.moved ||=
          Math.abs(left - d.before.x) > 2 || Math.abs(top - d.before.y) > 2;
        if (down && !d.released) {
          if (d.moved && (d.last?.x !== left || d.last?.y !== top)) {
            d.last = new PhysicalPosition(left, top);
            await w.setPosition(d.last);
          }
          return;
        }
        drag = undefined;
        if (!d.moved) return;
        const m = (await monitorFromPoint(x, y)) ?? (await currentMonitor());
        if (!m) return;
        const target = display(m);
        const moved = {
          x: Math.round(x - d.dx * target.scale),
          y: Math.round(y - d.dy * target.scale),
          width: layout.full.width * target.scale,
          height: layout.full.height * target.scale,
        };
        const screen = {
          x: m.position.x,
          y: m.position.y,
          width: m.size.width,
          height: m.size.height,
        };
        const next = dock(
          layout,
          moved,
          target,
          { x, y },
          blocked.current,
          screen,
        );
        const final = frame(next);
        if (!next.folded && target.scale === layout.display.scale) {
          await w.setPosition(new PhysicalPosition(final.x, final.y));
          guard = false;
          commit(next);
        } else await apply(next);
        return;
      }
      if (down) {
        return;
      }
      if (dirty || now - lastDisplayCheck > 2000) {
        const changed = dirty;
        dirty = false;
        lastDisplayCheck = now;
        const { all, here } = await screens();
        const r = changed ? await bounds() : frame(layout);
        if (busy || drag || !live) return;
        if (
          !all.some(
            (m) =>
              same(m, layout!.display) &&
              m.id === layout!.display.id &&
              m.scale === layout!.display.scale,
          )
        ) {
          const next = restoreLayout(JSON.stringify(layout), all, here, r);
          await apply(next);
          return;
        }
        if (
          changed &&
          !layout.compact &&
          !layout.folded &&
          !same(r, frame(layout))
        ) {
          const next = { ...layout, display: here, full: capture(r, here) };
          if (!same(r, frame(next))) await apply(next);
          else commit(next);
          return;
        }
      }
      if (manual) {
        manual = false;
        awaitingEntry = !!layout.edge;
        if (layout.folded)
          await apply({ ...layout, folded: false, compact: true });
        return;
      }
      const close = nearTab(layout, px, py);
      if (!close) guard = false;
      if (layout.folded && close && !guard) {
        await apply({ ...layout, folded: false, compact: true });
        return;
      }
      if (inside) awaitingEntry = false;
      if (!awaitingEntry && shouldFold(layout, inside, blocked.current))
        await apply({ ...layout, folded: true });
    }
    async function cycle() {
      loop = 0;
      try {
        await poll();
      } catch (e) {
        fail(e);
      }
      if (live)
        loop = window.setTimeout(cycle, drag ? 8 : layout?.edge ? 32 : 180);
    }
    control.current = {
      change(patch) {
        if (!layout || busy || drag) return;
        if ("auto" in patch) {
          commit({ ...layout, ...patch });

          return;
        }
        void apply({ ...layout, ...patch }).then(() => {
          if (patch.folded) guard = true;
        });
      },
      drag(dx, dy, id) {
        if (!layout || busy || drag) return;
        drag = { before: frame(layout), dx, dy, id, moved: false };

        if (loop) {
          clearTimeout(loop);
          void cycle();
        }
      },
    };
    async function init() {
      const [{ all, here }, r] = await Promise.all([screens(), bounds()]);
      if (!live) return;
      await apply(
        restoreLayout(localStorage.getItem(storageKey), all, here, r),
      );
      if (!live) return;
      guard = false;
      void cycle();
      const handlers = await Promise.all([
        w.onResized(() => {
          if (!busy) dirty = true;
        }),
        w.onScaleChanged(() => {
          lastDisplayCheck = -Infinity;
        }),
        w.listen("offcat-expand", () => {
          manual = true;
        }),
      ]);
      if (live) dispose.push(...handlers);
      else handlers.forEach((f) => f());
    }
    init().catch(fail);
    return () => {
      live = false;
      clearTimeout(loop);
      dispose.forEach((f) => f());
    };
  }, []);
  function drag(e: ReactPointerEvent) {
    if (
      e.isPrimary &&
      e.button === 0 &&
      !(e.target as Element).closest("button,input,select,textarea,a")
    ) {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      control.current?.drag(e.clientX, e.clientY, e.pointerId);
    }
  }
  return {
    state,
    fault,
    drag,
    change: (patch: Partial<Layout>) => control.current?.change(patch),
  };
}
