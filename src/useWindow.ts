import { useEffect, useRef, useState, type MouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  availableMonitors,
  currentMonitor,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
  LogicalSize,
  type Monitor,
} from "@tauri-apps/api/window";
import { startDrag } from "./desktop";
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
type Drag = { before: Rect; free: boolean };
export function useWindow(editing: boolean) {
  const [state, render] = useState<Layout>(),
    [fault, report] = useState("");
  const blocked = useRef(editing);
  blocked.current = editing;
  const control = useRef<
    | {
        change: (patch: Partial<Layout>) => void;
        drag: (free: boolean) => void;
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
      const [visible, inside, down] =
        await invoke<[boolean, boolean, boolean]>("pointer_state");
      if (!visible || busy || !live) {
        timer.check(0, false);
        return;
      }
      const now = performance.now();
      if (drag) {
        if (down) return;
        const d = drag;
        const [r, m] = await Promise.all([bounds(), currentMonitor()]);
        drag = undefined;
        if (
          m &&
          (Math.abs(r.x - d.before.x) > 2 || Math.abs(r.y - d.before.y) > 2)
        ) {
          await apply(dock(layout, r, display(m), d.free, blocked.current));
        }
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
      try {
        await poll();
      } catch (e) {
        fail(e);
      }
      if (live)
        loop = window.setTimeout(cycle, drag ? 60 : layout?.edge ? 100 : 180);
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
      drag(free) {
        if (!layout || busy || drag) return;
        drag = { before: frame(layout), free };
        timer.check(0, false);
        startDrag().catch((e) => {
          drag = undefined;
          fail(e);
        });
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
    if (e.button === 0 && !(e.target as Element).closest("button"))
      control.current?.drag(e.shiftKey);
  }
  return {
    state,
    fault,
    drag,
    change: (patch: Partial<Layout>) => control.current?.change(patch),
  };
}
