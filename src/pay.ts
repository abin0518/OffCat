import { Config, working, paid, status } from "./time";
export function pay(s: Config, d: Date) {
  const y = d.getFullYear(),
    m = d.getMonth(),
    day = d.getDate(),
    last = new Date(y, m + 1, 0).getDate();
  let count = 0,
    past = 0;
  for (let i = 1; i <= last; i++)
    if (working(s, new Date(y, m, i))) {
      count++;
      if (i < day) past++;
    }
  const unit = count ? s.salary / count : 0,
    today = (unit * status(s, d).elapsed) / paid(s, 86400);
  return { today, month: unit * past + today, until: last - day, count };
}
