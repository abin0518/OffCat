import test from "node:test";
import assert from "node:assert/strict";
import { initial } from "./time";
import { pay } from "./pay";
test("闰年、平年、大小月、跨年", () => {
  for (const [y, m, n] of [
    [2024, 1, 29],
    [2025, 1, 28],
    [2025, 3, 30],
    [2025, 11, 31],
  ]) {
    assert.equal(pay(initial, new Date(y, m, 1)).until, n - 1);
    assert.equal(
      pay({ ...initial, salary: 9000 }, new Date(y, m, n, 23)).month,
      9000,
    );
  }
});
test("扣休息日、半天、无排班", () => {
  let s = { ...initial, salary: 2000, exceptions: { "2024-02-01": false } };
  assert.deepEqual(pay(s, new Date(2024, 1, 2, 14)), {
    today: 50,
    month: 50,
    count: 20,
    until: 27,
  });
  assert.equal(
    pay(
      {
        ...s,
        exceptions: Object.fromEntries(
          Array.from({ length: 29 }, (_, i) => [
            "2024-02-" + String(i + 1).padStart(2, "0"),
            false,
          ]),
        ),
      },
      new Date(2024, 1, 28),
    ).month,
    0,
  );
});
