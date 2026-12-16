import { useEffect, useState } from "react";
import { Config, key, schema } from "./time";
import { startup, backup, restore } from "./desktop";
export function Settings({
  autoFold,
  setAutoFold,
  docked,
  detach,
  config,
  commit,
}: {
  autoFold: boolean;
  setAutoFold: (v: boolean) => void;
  docked: boolean;
  detach: () => void;
  config: Config;
  commit: (v: Config) => Promise<void>;
}) {
  const [s, set] = useState(config),
    [date, choose] = useState(key(new Date())),
    [error, msg] = useState(""),
    [auto, toggle] = useState<boolean>(),
    [incoming, ask] = useState<Config | null>(null);
  const fail = (e: unknown) => msg(String(e));
  useEffect(() => {
    startup().then(toggle).catch(fail);
  }, []);
  function update(v: Partial<Config>) {
    msg("");
    set({ ...s, ...v });
  }
  const save = () => {
    if (!schema.safeParse(s).success)
      return msg(
        "请检查工资、日期和时间。班次须在同一天且包含有效工时，并为已记录的加班留出时间。",
      );
    commit(s).catch(fail);
  };
  return (
    <>
      <section>
        <h3>工资与工时</h3>
        <label>
          月薪（元）
          <input
            type="number"
            min="0"
            step=".01"
            value={Number.isNaN(s.salary) ? "" : s.salary}
            onChange={(e) => update({ salary: e.target.valueAsNumber })}
          />
        </label>
        <p>
          月末发薪。按本月排班天数均分月薪，扣除午休，按秒估算。加班仅记录时长。
        </p>
        {(
          [
            ["start", "上班"],
            ["end", "下班"],
            ["lunch", "午休开始"],
            ["resume", "午休结束"],
          ] as const
        ).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              type="time"
              value={s[k]}
              onChange={(e) => update({ [k]: e.target.value })}
            />
          </label>
        ))}
        <h3>工作日</h3>
        <label>
          排班
          <select
            value={s.mode}
            onChange={(e) => update({ mode: e.target.value as Config["mode"] })}
          >
            {["双休", "单休", "大小周", "自定义"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        {s.mode === "大小周" && (
          <label>
            单休周任选一天
            <input
              type="date"
              value={s.anchor}
              onChange={(e) => update({ anchor: e.target.value })}
            />
          </label>
        )}
        {s.mode === "自定义" ? (
          <div className="week">
            {[1, 2, 3, 4, 5, 6, 0].map((i) => (
              <button
                key={i}
                className={s.days.includes(i) ? "gold" : ""}
                onClick={() =>
                  update({
                    days: s.days.includes(i)
                      ? s.days.filter((x) => x !== i)
                      : [...s.days, i],
                  })
                }
              >
                {"日一二三四五六"[i]}
              </button>
            ))}
          </div>
        ) : (
          <p>单休为周日休息，双休为周六日休息。</p>
        )}
        <h3>节假日与临时调班</h3>
        <label>
          <input
            type="date"
            value={date}
            onChange={(e) => choose(e.target.value)}
          />
          {["休息", "补班"].map((x, i) => (
            <button
              disabled={!date}
              key={x}
              onClick={() =>
                update({ exceptions: { ...s.exceptions, [date]: !!i } })
              }
            >
              {x}
            </button>
          ))}
        </label>
        {Object.entries(s.exceptions)
          .sort()
          .map(([d, v]) => (
            <label key={d}>
              {d} · {v ? "补班" : "休息"}
              <button
                onClick={() => {
                  const exceptions = { ...s.exceptions };
                  delete exceptions[d];
                  update({ exceptions });
                }}
              >
                移除
              </button>
            </label>
          ))}
        <h3>边缘吸附</h3>
        <label>
          鼠标离开立即收缩
          <input
            type="checkbox"
            checked={autoFold}
            onChange={(e) => setAutoFold(e.target.checked)}
          />
        </label>
        <p>
          直接拖动即可自由摆放。鼠标到达屏幕最外沿并松开才会收起。展开后拖回桌面内部即可解除吸附。靠近猫咪展开，右键胶囊收起，点橙色圆点恢复完整模式，设置和加班操作期间保持展开。
        </p>
        {docked && <button onClick={detach}>解除吸附</button>}
        <h3>本机与数据</h3>
        <label>
          开机启动（立即生效）
          <input
            type="checkbox"
            checked={!!auto}
            disabled={auto === undefined}
            onChange={(e) => startup(e.target.checked).then(toggle).catch(fail)}
          />
        </label>
        <p>备份包含已保存的工资、排班、置顶和加班记录，请妥善保管。</p>
        <div className="actions">
          <button onClick={() => backup(config).catch(fail)}>导出备份</button>
          <button onClick={() => restore().then(ask).catch(fail)}>
            恢复备份
          </button>
        </div>
        {incoming && (
          <>
            <p>确定覆盖现有数据及未保存的修改？</p>
            <button onClick={() => ask(null)}>取消</button>{" "}
            <button
              className="gold"
              onClick={() => commit(incoming).catch(fail)}
            >
              确认恢复
            </button>
          </>
        )}
      </section>
      {error && <small>{error}</small>}
      <button className="primary" disabled={!!incoming} onClick={save}>
        保存设置
      </button>
    </>
  );
}
