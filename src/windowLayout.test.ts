import test from "node:test";
import assert from "node:assert/strict";
import { frame, restoreLayout, dock, LeaveTimer } from "./windowLayout";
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
  assert.equal(frame({ ...s, compact: true }).width, 369);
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
    assert(tab.width <= 87 && tab.height <= 87);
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
test("leave timer cancels while busy and on re-entry", () => {
  const t = new LeaveTimer();
  assert(!t.check(1, true));
  assert(!t.check(1500, true));
  assert(!t.check(1501, false));
  assert(!t.check(6000, true));
  assert(t.check(7500, true));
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
