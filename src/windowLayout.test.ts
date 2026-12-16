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
  ["left", -1912, 170],
  ["right", -560, 180],
  ["top", -1300, 50],
  ["bottom", -1300, 350],
] as const)
  test(edge + " release, fold, expand and restart", () => {
    const a = dock(s, { ...r, x, y }, m, false, false);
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
    assert(!dock(a, r, m, false, true).folded);
    assert.equal(dock(a, r, m, true, false).edge, null);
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
