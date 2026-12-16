import test from "node:test";
import assert from "node:assert/strict";
import {
  frame,
  dockSurface,
  restoreLayout,
  dock,
  shouldFold,
  nearTab,
} from "./windowLayout";
const m = {
  x: -1920,
  y: 48,
  width: 1920,
  height: 1032,
  scale: 1.5,
  id: "secondary",
};
const r = { x: -1300, y: 150, width: 555, height: 726 };
const s = restoreLayout(null, [m], m, r);
test("compact round trip", () => {
  assert.deepEqual(frame(s), r);
  assert.equal(frame({ ...s, compact: true }).width, 390);
  assert.deepEqual(frame({ ...s, compact: false }), r);
});
for (const [edge, x, y] of [
  ["left", -1920, 170],
  ["right", -1, 180],
  ["top", -1300, 48],
  ["bottom", -1300, 1079],
] as const)
  test(edge + " release, fold, expand and restart", () => {
    const a = dock(s, r, m, { x, y }, false);
    assert.equal(a.edge, edge);
    assert(a.folded);
    const tab = frame(a),
      b = frame({ ...a, folded: false });
    assert(tab.width === 111 && tab.height === 102);
    for (const f of [tab, b])
      assert.equal(
        {
          left: f.x + 1920,
          right: f.x + f.width,
          top: f.y - 48,
          bottom: f.y + f.height - 1080,
        }[edge],
        0,
      );
    assert.deepEqual(restoreLayout(JSON.stringify(a), [m], m, r), a);
    assert(!dock(a, r, m, { x, y }, true).folded);
    assert.equal(dock(a, r, m, { x: -1000, y: 300 }, false).edge, null);
  });
test("monitor removal and DPI change", () => {
  const next = { ...m, id: "primary", x: 0, y: 0, scale: 1 };
  const a = restoreLayout(
    JSON.stringify({ ...s, auto: false }),
    [next],
    next,
    r,
  );
  assert.equal(a.auto, false);
  assert.equal(frame(a).width, 370);
  assert(frame(a).x >= 0);
});
test("leave immediately except while operating, disabled or free", () => {
  const tab = { ...s, edge: "right" as const, compact: true };
  assert(shouldFold(tab, false, false));
  assert(!shouldFold(tab, true, false));
  assert(!shouldFold(tab, false, true));
  assert(!shouldFold({ ...tab, auto: false }, false, false));
  assert(!shouldFold(s, false, false));
});
for (const edge of ["left", "right", "top", "bottom"] as const)
  test(edge + " anchored capsule contains the entire tab", () => {
    for (const scale of [1, 1.25, 1.5, 2])
      for (const x of [0, 300, 1800]) {
        const state = {
          ...s,
          edge,
          compact: true,
          folded: true,
          display: { ...m, scale },
          full: { ...s.full, x, y: x },
        };
        const t = frame(state),
          e = frame({ ...state, folded: false });
        assert(nearTab(state, t.x, t.y));
        assert(nearTab(state, t.x + t.width - 1, t.y + t.height - 1));
        assert(!nearTab(state, e.x - 1, e.y - 1));
        assert(
          t.x >= e.x &&
            t.y >= e.y &&
            t.x + t.width <= e.x + e.width &&
            t.y + t.height <= e.y + e.height,
        );
      }
  });
test("No snap even when the frame touches or crosses an edge but the pointer stays inside", () => {
  for (const [x, y] of [
    [-1919, 500],
    [-2, 500],
    [-1000, 49],
    [-1000, 1078],
    [-1200, 500],
  ]) {
    const a = dock(s, { ...r, x: x - 80, y: y - 30 }, m, { x, y }, false);
    assert.equal(a.edge, null);
    assert(!a.folded);
  }
});
test("Drag away undocks full and compact modes without modifiers and persists", () => {
  for (const compact of [true, false]) {
    const a = dock({ ...s, compact }, r, m, { x: -1920, y: 200 }, false);
    const b = dock({ ...a, folded: false }, r, m, { x: -1210, y: 170 }, false);
    assert.equal(b.edge, null);
    assert(!b.folded);
    assert.equal(b.compact, compact);
    assert.equal(frame(b).x, r.x);
    assert.equal(frame(b).y, r.y);
    assert.deepEqual(restoreLayout(JSON.stringify(b), [m], m, r), b);
  }
});
test("Taskbar interior and work-area boundary do not dock; physical edge does", () => {
  const screen = { ...m, y: 0, height: 1080 };
  for (const y of [-1, 1, 30, 47, 48, 49])
    assert.equal(dock(s, r, m, { x: -1200, y }, false, screen).edge, null);
  const tab = dock(s, r, m, { x: -1200, y: 0 }, false, screen);
  assert.equal(tab.edge, "top");
  assert.equal(frame(tab).y, 48);
});
test("One pixel inside each edge stays free even when dragged from a dock", () => {
  for (const [x, y] of [
    [-1919, 500],
    [-2, 500],
    [-1000, 49],
    [-1000, 1078],
  ]) {
    const start = { ...s, edge: "left" as const };
    assert.equal(dock(start, r, m, { x, y }, false).edge, null);
  }
});
test("hover preserves the surface and restores only the native tab rectangle", () => {
  for (const scale of [1, 1.25, 1.5, 2])
    for (const edge of ["left", "right", "top", "bottom"] as const) {
      const folded = { ...s, edge, display: { ...m, scale }, folded: true };
      const opened = { ...folded, compact: true, folded: false };
      const { box, clip } = dockSurface(folded);
      assert.deepEqual(box, frame(opened));
      assert.equal(dockSurface(opened).clip, null);
      const [x, y, r, b] = clip!;
      assert.deepEqual(
        { x: x + box.x, y: y + box.y, width: r - x, height: b - y },
        frame(folded),
      );
      assert(x >= 0 && y >= 0 && r <= box.width && b <= box.height);
    }
});
