import { useState } from "react";
import { Config, key } from "./time";
import { summary, revise } from "./overtime";
export function Overtime({
  config,
  commit,
  now,
}: {
  config: Config;
  commit: (v: Config) => Promise<void>;
  now: Date;
}) {
  const [n, set] = useState(config.extra[key(now)] ?? 30),
    [error, msg] = useState("");
  const { rows, total } = summary(config, now);
  async function submit() {
    try {
      await commit(revise(config, now, n));
    } catch (e) {
      msg(String(e));
    }
  }
  return (
    <>
      <section>
        <h3>今晚还要加多久？</h3>
        <label>
          今日合计（分钟）
          <input
            type="number"
            min="0"
            value={Number.isNaN(n) ? "" : n}
            onChange={(e) => set(e.target.valueAsNumber)}
          />
        </label>
        <div className="actions">
          {[0, 30, 60, 90].map((i) => (
            <button
              className={n === i ? "gold" : ""}
              key={i}
              onClick={() => set(i)}
            >
              {i || "取消加班"}
            </button>
          ))}
        </div>
        <p>重新保存会替换今天的时长。加班不能跨过午夜。</p>
        <h3>本月累计 · {total} 分钟</h3>
        {!rows.length && <p>还没有加班记录，继续保持！</p>}
        {rows.map(([date, v]) => (
          <label key={date}>
            {date}
            <b>{v} 分钟</b>
          </label>
        ))}
      </section>
      {error && <small>{error}</small>}
      <button className="primary" onClick={submit}>
        保存加班记录
      </button>
    </>
  );
}
