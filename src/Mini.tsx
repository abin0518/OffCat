import { hide } from "./desktop";
import { Minus } from "lucide-react";
import type { PointerEvent } from "react";
import { frame, type Layout } from "./windowLayout";
import "./mini.css";

function Ginger() {
  return (
    <svg
      className="ginger"
      viewBox="0 0 112 94"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fur" x2="0" y2="1">
          <stop stopColor="#ffbc62" />
          <stop offset=".7" stopColor="#ff9845" />
          <stop offset="1" stopColor="#f17d2c" />
        </linearGradient>
        <linearGradient id="milk" x2="0" y2="1">
          <stop stopColor="#fffdf6" />
          <stop offset="1" stopColor="#ffe7cb" />
        </linearGradient>
        <radialGradient id="iris">
          <stop stopColor="#78401d" />
          <stop offset="1" stopColor="#321b13" />
        </radialGradient>
      </defs>
      <path
        d="M13 47 Q9 23 15 7 Q18 1 24 5 L45 19 Q56 16 67 19 L88 5 Q95 1 97 9 Q102 24 99 47 Q111 63 95 74 Q85 83 56 83 Q25 83 15 73 Q2 62 13 47Z"
        fill="url(#fur)"
        stroke="#d87630"
        strokeWidth="1.4"
      />
      {[false, true].map((flip) => (
        <g
          key={String(flip)}
          transform={flip ? "translate(112 0) scale(-1 1)" : undefined}
        >
          <path
            d="M18 34 Q15 21 19 11 Q22 9 36 22 Q25 25 18 34"
            fill="#ff9782"
          />
          <path d="M18 31 Q20 25 27 26 L23 29 L26 29Z" fill="#ffe2b8" />
          <path
            d="M13 42 Q20 42 25 47 Q17 47 11 46 M9 53 Q17 51 22 55 L9 58"
            fill="#dd6a22"
          />
          <path d="M37 19 Q40 29 46 32 L43 18" fill="#df7228" />
        </g>
      ))}
      <path d="M51 18 Q56 42 61 18" fill="#db6a26" />
      <path
        d="M56 35 C50 35 53 58 32 59 Q15 58 12 66 Q23 82 56 82 Q89 82 100 66 Q97 58 80 59 C59 58 62 35 56 35"
        fill="url(#milk)"
      />
      {[35, 77].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="48" rx="7.8" ry="9.2" fill="url(#iris)" />
          <circle cx={x - 2.4} cy="44.7" r="2.7" fill="white" />
          <circle cx={x + 3} cy="51.5" r="1.3" fill="#ffc97f" />
          <ellipse
            cx={x + (x < 50 ? -8 : 8)}
            cy="59"
            rx="6.8"
            ry="3.8"
            fill="#ff8a75"
            opacity=".72"
          />
        </g>
      ))}
      <path
        d="M51 60 Q56 76 61 60"
        fill="#f67c76"
        stroke="#793d25"
        strokeWidth="1.5"
      />
      <path
        d="M47 59 Q51 64 56 57 Q61 64 65 59"
        stroke="#692f1b"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M51 54 Q56 51 61 54 Q61 56 56 59 Q51 56 51 54" fill="#b95638" />
      <path
        d="M23 61L3 58 M23 65L5 69 M89 61L109 58 M89 65L107 69"
        stroke="#a95628"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M10 78H102"
        stroke="#dd9150"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {[25, 87].map((x) => (
        <g transform={"translate(" + x + " 79)"} key={x}>
          <path
            d="M-12 0C-12-15 12-15 12 0Q12 11 0 10Q-12 11-12 0Z"
            fill="url(#milk)"
            stroke="#e8a36a"
            strokeWidth="1.2"
          />
          <path
            d="M-4 9Q-5 6-4 3M4 9Q5 6 4 3"
            fill="none"
            stroke="#dcaa89"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}

type Props = {
  state: Layout;
  time: string;
  drag: (e: PointerEvent) => void;
  change: (patch: Partial<Layout>) => void;
};
export function Mini({ state, time, drag, change }: Props) {
  const open = () => change({ compact: true, folded: false });
  if (state.folded) {
    const tab = frame(state),
      box = frame({ ...state, folded: false, compact: true });
    const scale = state.display.scale;
    return (
      <button
        className="peek"
        style={{
          left: `clamp(0px, ${(tab.x - box.x) / scale}px, 100vw - 74px)`,
          top: `clamp(0px, ${(tab.y - box.y) / scale}px, 100vh - 68px)`,
        }}
        data-edge={state.edge}
        aria-label="展开倒计时"
        onClick={open}
      >
        <Ginger />
      </button>
    );
  }
  return (
    <div
      className="mini"
      data-edge={state.edge}
      onPointerDown={drag}
      onContextMenu={(e) => {
        if (state.edge) {
          e.preventDefault();
          change({ folded: true });
        }
      }}
    >
      <div className="capsule-bg" />
      <div className="pill">
        <Ginger />
        <div className="mini-time">
          <span>下班倒计时</span>
          <b>{time}</b>
        </div>
        <button
          className="orange-dot"
          aria-label="恢复完整模式"
          onClick={() => change({ compact: false, folded: false })}
        />
        <button
          className="to-tray"
          aria-label="隐藏到托盘"
          onClick={() => hide()}
        >
          <Minus size={16} />
        </button>
      </div>
    </div>
  );
}
