import { z } from "zod";
export type Rect = { x: number; y: number; width: number; height: number };
export type Display = Rect & { scale: number; id: string };
const rect = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});
export const layoutSchema = z.object({
  display: rect.extend({ scale: z.number().positive(), id: z.string() }),
  full: rect,
  compact: z.boolean(),
  edge: z.enum(["left", "right", "top", "bottom"]).nullable(),
  folded: z.boolean(),
  auto: z.boolean(),
});
export type Layout = z.infer<typeof layoutSchema>;
const clamp = (x: number, l: number, r: number) => Math.min(Math.max(l, x), r);
type Point = Pick<Rect, "x" | "y">;
// Hit-test physical monitor pixels, independently of the taskbar-safe placement area.
export function edgeAt(p: Point, m: Rect): Layout["edge"] {
  const right = m.x + m.width - 1,
    bottom = m.y + m.height - 1;
  if (p.x < m.x || p.x > right || p.y < m.y || p.y > bottom) return null;
  if (p.x === m.x) return "left";
  if (p.x === right) return "right";
  if (p.y === m.y) return "top";
  if (p.y === bottom) return "bottom";
  return null;
}
// Store the full frame in logical units relative to its work area.
export function capture(r: Rect, m: Display) {
  return {
    x: (r.x - m.x) / m.scale,
    y: (r.y - m.y) / m.scale,
    width: r.width / m.scale,
    height: r.height / m.scale,
  };
}
export function frame(s: Layout): Rect {
  const { display: m, edge, full: f } = s,
    small = edge && s.folded;
  const [w, h] = small
    ? [74, 68]
    : s.compact
      ? [260, 86]
      : [Math.max(f.width, 346), Math.max(f.height, 450)];
  const width = Math.min(m.width, Math.round(w * m.scale)),
    height = Math.min(m.height, Math.round(h * m.scale));
  const right = m.x + m.width - width,
    bottom = m.y + m.height - height;
  return {
    width,
    height,
    x:
      edge === "left"
        ? m.x
        : edge === "right"
          ? right
          : clamp(Math.round(m.x + f.x * m.scale), m.x, right),
    y:
      edge === "top"
        ? m.y
        : edge === "bottom"
          ? bottom
          : clamp(Math.round(m.y + f.y * m.scale), m.y, bottom),
  };
}
export function restoreLayout(
  raw: string | null,
  displays: Display[],
  fallback: Display,
  r: Rect,
): Layout {
  try {
    const s = layoutSchema.parse(JSON.parse(raw || "null"));
    const display =
      displays.find(
        (m) =>
          m.id === s.display.id && m.x === s.display.x && m.y === s.display.y,
      ) ??
      displays.find((m) => m.id === s.display.id) ??
      fallback;
    return { ...s, display, folded: !!s.edge && s.folded };
  } catch {
    return {
      display: fallback,
      full: capture(r, fallback),
      edge: null,
      compact: false,
      folded: false,
      auto: true,
    };
  }
}
export function dock(
  s: Layout,
  r: Rect,
  m: Display,
  pointer: Point,
  editing: boolean,
  screen: Rect = m,
): Layout {
  const pos = capture(r, m);
  const edge = edgeAt(pointer, screen);
  return {
    ...s,
    display: m,
    full: s.compact ? { ...s.full, x: pos.x, y: pos.y } : pos,
    edge,
    folded: edge !== null && !editing,
  };
}
export function shouldFold(s: Layout, inside: boolean, operating: boolean) {
  return !!s.edge && s.auto && !s.folded && !inside && !operating;
}
// Only wake up in the part of the expanded window that surrounds the tab.
export function nearTab(s: Layout, x: number, y: number) {
  if (!s.folded || !s.edge) return false;
  const t = frame(s),
    e = frame({ ...s, folded: false, compact: true }),
    gap = 6 * s.display.scale;
  return (
    x >= Math.max(e.x, t.x - gap) &&
    x < Math.min(e.x + e.width, t.x + t.width + gap) &&
    y >= Math.max(e.y, t.y - gap) &&
    y < Math.min(e.y + e.height, t.y + t.height + gap)
  );
}

// Physical native surface and its optional visible/hit-test region.
export function dockSurface(s: Layout) {
  const tab = frame(s);
  if (!s.folded || !s.edge) return { box: tab, clip: null };
  const box = frame({ ...s, folded: false, compact: true });
  const x = tab.x - box.x,
    y = tab.y - box.y;
  return { box, clip: [x, y, x + tab.width, y + tab.height] };
}
