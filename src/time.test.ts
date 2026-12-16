import test from "node:test";
import assert from "node:assert/strict";
import { initial as s, status, working, schema } from "./time";
const at = (t: string) => status(s, new Date("2024-02-29T" + t));
test("秒级边界", () => {
  assert.equal(at("17:59:59").left, 1);
  assert.equal(at("18:00").left, 0);
  assert.equal(at("08:45").elapsed, 0);
});
test("午休", () => {
  assert.equal(at("12:59").elapsed, 10800);
  assert.equal(at("18:01").elapsed, 28800);
});
test("排班和覆盖", () => {
  let d = new Date(2024, 2, 2);
  for (const [mode, expected] of [
    ["单休", true],
    ["双休", false],
    ["自定义", false],
    ["大小周", true],
  ] as const)
    assert.equal(working({ ...s, anchor: "2024-02-26", mode }, d), expected);
  assert(
    !working(
      { ...s, anchor: "2024-02-26", mode: "大小周" },
      new Date(2024, 2, 9),
    ),
  );
  assert(working({ ...s, exceptions: { "2024-03-02": true } }, d));
  assert(!schema.safeParse({ ...s, end: "08:00" }).success);
});
test("备份往返及无效数据拦截", () => {
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(s))), s);
  for (const patch of [
    { version: 2 },
    { start: "25:00" },
    { salary: -1 },
    { exceptions: { "2025-02-29": false } },
    { extra: { "2099-01-01": 500 } },
  ])
    assert(!schema.safeParse({ ...s, ...patch }).success);
});
