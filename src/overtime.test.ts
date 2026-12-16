import test from "node:test";
import assert from "node:assert/strict";
import { initial, status } from "./time";
import { revise, summary } from "./overtime";
import { pay } from "./pay";
test("加班只更新当天、覆盖、统计和取消", () => {
  const d = new Date(2024, 1, 29, 18),
    s = revise({ ...initial, salary: 2100 }, d, 60);
  assert.equal(status(s, d).left, 3600);
  assert.equal(pay(s, d).today, 100);
  assert.equal(status(s, new Date(2024, 2, 1, 18)).left, 0);
  assert.equal(summary(revise(s, d, 90), d).total, 90);
  assert.equal(summary(s, new Date(2024, 2, 1)).total, 0);
  assert.equal(status(revise(s, d, 0), d).left, 0);
  assert.throws(() => revise(s, d, 360));
  assert.throws(() => revise(s, d, NaN));
});
