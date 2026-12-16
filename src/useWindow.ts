import { useEffect, useRef, useState, type MouseEvent } from "react";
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
  capture,
  dock,
  frame,
  LeaveTimer,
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
    r = frame(s);
  const full = !s.compact && !s.folded;
  await w.setMinSize(null);
  await w.setResizable(full);
  await w.setPosition(new PhysicalPosition(r.x, r.y));
  await w.setSize(new PhysicalSize(r.width, r.height));
  // Changing monitors may have triggered WM_DPICHANGED during placement.
  await w.setPosition(new PhysicalPosition(r.x, r.y));
  if (full)
    await w.setMinSize(
      new LogicalSize(
        Math.min(346, r.width / s.display.scale),
        Math.min(450, r.height / s.display.scale),
      ),
    );
}
function same(a: Rect, b: Rect) {
  return (
    a.width === b.width && a.height === b.height && a.x === b.x && a.y === b.y
  );
}
type Drag = { before: Rect; dx: number; dy: number; moved: boolean };
export function useWindow(editing: boolean) {
  const [state, render] = useState<Layout>(),
    [fault, report] = useState("");
  const blocked = useRef(editing);
  blocked.current = editing;
  const control = useRef<
    | {
        change: (patch: Partial<Layout>) => void;
        drag: (dx: number, dy: number) => void;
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
      manual = false;
    const timer = new LeaveTimer(),
      w = getCurrentWindow(),
      dispose: (() => void)[] = [];
    const fail = (e: unknown) => {
      console.error(e);
      if (live) report("窗口调整失败，请重试");
    };
    function commit(s: Layout) {
      layout = s;
      localStorage.setItem(storageKey, JSON.stringify(s));
      if (live) {
        render(s);
        report("");
      }
    }
    async function apply(s: Layout) {
      if (busy) return;
      busy = true;
      timer.check(0, false);
      try {
        await place(s);
        guard = s.folded;
        lastDisplayCheck = performance.now();
        commit(s);
      } catch (e) {
        fail(e);
        if (layout) await place(layout).catch(fail);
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
      const [visible, inside, down, x, y] =
        await invoke<[boolean, boolean, boolean, number, number]>(
          "pointer_state",
        );
      if (!visible || busy || !live) {
        timer.check(0, false);
        return;
      }
      const now = performance.now();
      if (drag) {
        if (pending !== drag) return;
        const d = drag;
        // Move the native window directly so Windows Snap cannot take over at the edge.
        const left = Math.round(x - d.dx * window.devicePixelRatio);
        const top = Math.round(y - d.dy * window.devicePixelRatio);
        d.moved ||=
          Math.abs(left - d.before.x) > 2 || Math.abs(top - d.before.y) > 2;
        if (down) {
          if (d.moved) await w.setPosition(new PhysicalPosition(left, top));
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
        await apply(dock(layout, moved, target, { x, y }, blocked.current));
        return;
      }
      if (down) {
        timer.check(now, false);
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
        if (layout.folded) await apply({ ...layout, folded: false });
        return;
      }
      if (!inside) guard = false;
      if (layout.folded && inside && !guard) {
        await apply({ ...layout, folded: false });
        return;
      }
      if (
        timer.check(
          now,
          !!layout.edge &&
            layout.auto &&
            !layout.folded &&
            !inside &&
            !blocked.current,
        )
      ) {
        await apply({ ...layout, folded: true });
      }
    }
    async function cycle() {
      loop = 0;
      try {
        await poll();
      } catch (e) {
        fail(e);
      }
      if (live)
        loop = window.setTimeout(cycle, drag ? 16 : layout?.edge ? 100 : 180);
    }
    control.current = {
      change(patch) {
        if (!layout || busy || drag) return;
        if ("auto" in patch) {
          commit({ ...layout, ...patch });
          timer.check(0, false);
          return;
        }
        void apply({ ...layout, ...patch });
      },
      drag(dx, dy) {
        if (!layout || busy || drag) return;
        drag = { before: frame(layout), dx, dy, moved: false };
        timer.check(0, false);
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
  function drag(e: MouseEvent) {
    if (e.button === 0 && !(e.target as Element).closest("button")) {
      e.preventDefault();
      control.current?.drag(e.clientX, e.clientY);
    }
  }
  return {
    state,
    fault,
    drag,
    change: (patch: Partial<Layout>) => control.current?.change(patch),
  };
}
