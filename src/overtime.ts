import { minute, Config, key, schema, working } from "./time";
export function revise(s: Config, d: Date, value: number) {
  const extra = { ...s.extra };
  if (value === 0) delete extra[key(d)];
  else {
    if (!working(s, d)) throw Error("请先将今天设为工作日");
    extra[key(d)] = value;
  }
  const result = schema.safeParse({ ...s, extra });
  if (!result.success || (value > 0 && minute(s.end) + value >= 1440))
    throw Error("请输入整数分钟，下班时间须在当天午夜之前");
  return result.data;
}
export function summary(s: Config, d: Date) {
  const rows = Object.entries(s.extra).sort().reverse();
  return {
    rows,
    total: rows.reduce(
      (n, [date, v]) => (date.startsWith(key(d).slice(0, 7)) ? n + v : n),
      0,
    ),
  };
}
