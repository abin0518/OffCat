import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Pin,
  Minimize2,
  Maximize2,
  PanelLeftClose,
  Settings2,
  Minus,
  ArrowLeft,
  Coffee,
  Wallet,
  CalendarDays,
} from "lucide-react";
import { Config, key, clock, status, paid } from "./time";
import { pay } from "./pay";
import * as desktop from "./desktop";
import { Settings } from "./Settings";
import { Overtime } from "./Overtime";
import { Cat } from "./Cat";
import "./style.css";
import { useWindow } from "./useWindow";
const lines = [
  "猫已就位，陪你熬这一小会。",
  "加班可以，猫粮得加倍。",
  "别忘了伸个懒腰呀。",
  "今天辛苦啦，给你踩踩奶。",
];
const money = (n: number) => "¥" + n.toFixed(2);
function App({ initial }: { initial: Config }) {
  const [s, set] = useState(initial),
    [page, go] = useState(""),
    [d, tick] = useState(new Date()),
    [note, say] = useState(""),
    [error, msg] = useState("");
  useEffect(() => {
    let id: number;
    const sync = () => {
      const now = new Date();
      tick(now);
      id = window.setTimeout(sync, 1005 - now.getMilliseconds());
    };
    sync();
    return () => clearTimeout(id);
  }, []);
  useEffect(() => say(""), [key(d)]);
  async function commit(next: Config) {
    if (next.pin !== s.pin) await desktop.pin(next.pin);
    try {
      await desktop.save(next);
    } catch (e) {
      await desktop.pin(s.pin);
      throw e;
    }
    set(next);
    msg("");
    go("");
    if (page === "加班续命")
      say(
        next.extra[key(d)]
          ? lines[Math.floor(Math.random() * lines.length)]
          : "准点下班，喵！",
      );
  }
  const { active, finish, left, elapsed, phase } = status(s, d),
    p = pay(s, d),
    percent = Math.floor((100 * elapsed) / paid(s, 86400));
  const { state, change, drag, fault } = useWindow(!!page);
  const fold =
    state?.edge && !page ? (
      <button title="收回边缘" onClick={() => change({ folded: true })}>
        <PanelLeftClose />
      </button>
    ) : null;
  if (state?.folded)
    return (
      <button
        className="tab"
        title="展开"
        onClick={() => change({ folded: false })}
      >
        <Cat />
      </button>
    );
  if (state?.compact)
    return (
      <main
        className="compact"
        onPointerDown={drag}
        title="拖动自由摆放 · 鼠标到边缘松开吸附"
      >
        <Cat />
        <div>
          <b>{active ? clock(left) : "休息日"}</b>
          <span>今日 {money(p.today)}</span>
        </div>
        {fold}
        <button title="恢复完整模式" onClick={() => change({ compact: false })}>
          <Maximize2 />
        </button>
      </main>
    );
  return (
    <main>
      {fault && <small>{fault}</small>}
      <header onPointerDown={drag} title="拖动自由摆放 · 鼠标到边缘松开吸附">
        {page && (
          <button title="返回" onClick={() => go("")}>
            <ArrowLeft />
          </button>
        )}
        <strong>{page || "下班了吗？"}</strong>
        {!page && (
          <>
            {fold}
            <button title="紧凑模式" onClick={() => change({ compact: true })}>
              <Minimize2 />
            </button>
            <button
              title="窗口置顶"
              aria-pressed={s.pin}
              onClick={() =>
                commit({ ...s, pin: !s.pin }).catch((e) => msg(String(e)))
              }
            >
              <Pin />
            </button>
            <button title="设置" onClick={() => go("设置")}>
              <Settings2 />
            </button>
          </>
        )}
        <button title="隐藏到托盘" onClick={() => desktop.hide()}>
          <Minus />
        </button>
      </header>
      {page === "设置" ? (
        <Settings
          config={s}
          commit={commit}
          autoFold={state?.auto ?? true}
          setAutoFold={(auto) => change({ auto })}
          docked={!!state?.edge}
          detach={() => change({ edge: null, folded: false })}
        />
      ) : page ? (
        <Overtime key={key(d)} config={s} commit={commit} now={d} />
      ) : (
        <>
          <article
            onPointerDown={drag}
            title="拖动自由摆放 · 鼠标到屏幕最外沿松开吸附"
          >
            <div className="date">
              {d.getMonth() + 1} 月 {d.getDate()} 日　星期
              {"日一二三四五六"[d.getDay()]}
              <span>{phase}</span>
            </div>
            <div className="title">
              {active && left ? "距离下班" : active ? "今日已下班" : "今天休息"}
            </div>
            <div className="digits">{active ? clock(left) : "休息日"}</div>
            <div className="cat">
              <Cat />
              <div>
                {note ||
                  (!active
                    ? "今天只负责晒太阳。"
                    : !left
                      ? "收工！回家撸猫啦。"
                      : phase === "午休中"
                        ? "干饭时间到！"
                        : "再坚持一下，猫在等你。")}
              </div>
            </div>
            <div className="date">
              {active ? "下班 " + clock(finish).slice(0, 5) : "不用打卡"}
              <b>{percent}%</b>
            </div>
            <div className="track">
              <div style={{ width: percent + "%" }} />
            </div>
          </article>
          <div className="stats" onPointerDown={drag}>
            <div>
              <Wallet />
              今日收入<b>{money(p.today)}</b>
            </div>
            <div>
              <CalendarDays />
              本月收入<b>{money(p.month)}</b>
            </div>
          </div>
          <footer>
            <span>
              {p.until ? "距发薪还有 " + p.until + " 天" : "今天发薪！"}
            </span>
            <button className="primary" onClick={() => go("加班续命")}>
              <Coffee />
              加班续命
            </button>
          </footer>
          {error && <small>{error}</small>}
        </>
      )}
    </main>
  );
}
const root = createRoot(document.getElementById("root")!);
desktop
  .load()
  .then((initial) => root.render(<App initial={initial} />))
  .catch((e) =>
    root.render(
      <main>
        <header data-tauri-drag-region>启动失败</header>
        <section>无法读取本地数据。{String(e)}</section>
        <button onClick={() => location.reload()}>重试</button>
      </main>,
    ),
  );
