import { z } from "zod";
export const pad = (n: number) => String(n).padStart(2, "0");
export const key = (d: Date) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
export const minute = (s: string) =>
  Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(pad).join(":");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const schema = z
  .object({
    version: z.literal(1),
    start: time,
    end: time,
    lunch: time,
    resume: time,
    mode: z.enum(["双休", "单休", "大小周", "自定义"]),
    anchor: z.iso.date(),
    days: z.array(z.int().min(0).max(6)),
    exceptions: z.record(z.iso.date(), z.boolean()),
    salary: z.number().min(0).max(99999999),
    extra: z.record(z.iso.date(), z.int().min(1).max(1439)),
    pin: z.boolean(),
  })
  .refine(
    (s) =>
      s.start < s.end &&
      s.lunch <= s.resume &&
      paid(s, 86400) > 0 &&
      (s.mode !== "自定义" || s.days.length > 0) &&
      Object.entries(s.extra).every(
        ([date, v]) => date < key(new Date()) || minute(s.end) + v < 1440,
      ),
  );
export type Config = z.infer<typeof schema>;
export const initial: Config = {
  version: 1,
  start: "09:00",
  end: "18:00",
  lunch: "12:00",
  resume: "13:00",
  mode: "双休",
  anchor: key(new Date()),
  days: [1, 2, 3, 4, 5],
  exceptions: {},
  salary: 0,
  extra: {},
  pin: true,
};
function monday(d: Date) {
  return Date.UTC(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() - ((d.getDay() + 6) % 7),
  );
}
export function working(s: Config, d: Date) {
  const w = d.getDay(),
    override = s.exceptions[key(d)];
  if (override !== undefined) return override;
  if (s.mode === "自定义") return s.days.includes(w);
  return (
    w > 0 &&
    (w < 6 ||
      s.mode === "单休" ||
      (s.mode === "大小周" &&
        (monday(d) - monday(new Date(s.anchor + "T12:00"))) %
          (14 * 86400000) ===
          0))
  );
}
export function paid(
  s: { start: string; end: string; lunch: string; resume: string },
  seconds: number,
) {
  const a = minute(s.start) * 60,
    b = Math.min(seconds, minute(s.end) * 60);
  return (
    Math.max(0, b - a) -
    Math.max(
      0,
      Math.min(b, minute(s.resume) * 60) - Math.max(a, minute(s.lunch) * 60),
    )
  );
}
export function status(s: Config, d: Date) {
  const now = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(),
    extra = s.extra[key(d)] || 0;
  const active = working(s, d),
    finish = (minute(s.end) + extra) * 60;
  return {
    active,
    finish,
    left: active ? Math.max(0, finish - now) : 0,
    elapsed: active ? paid(s, now) : 0,
    phase: !active
      ? "休息日"
      : now >= finish
        ? "下班啦"
        : now >= minute(s.end) * 60
          ? "加班中"
          : now < minute(s.start) * 60
            ? "未上班"
            : now >= minute(s.lunch) * 60 && now < minute(s.resume) * 60
              ? "午休中"
              : "工作中",
  };
}
