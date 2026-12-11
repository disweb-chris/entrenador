import { C, F } from "../lib/theme";

export default function ProgressionChart({ history, exerciseName }) {
  if (!history || history.length < 2) {
    return (
      <div style={{ textAlign: "center", padding: "24px", color: C.muted, fontSize: "14px" }}>
        Todavía no hay historial suficiente
      </div>
    );
  }

  const maxW = Math.max(...history.map(h => h.maxWeight));
  const minW = Math.min(...history.map(h => h.maxWeight));
  const range = maxW - minW || 1;

  const W = 300, H = 100, PAD = 20;
  const pts = history.map((h, i) => {
    const x = PAD + (i / (history.length - 1)) * (W - PAD * 2);
    const y = H - PAD - ((h.maxWeight - minW) / range) * (H - PAD * 2);
    return { x, y, ...h };
  });

  const pathD = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const areaD = `${pathD} L${pts[pts.length - 1].x},${H} L${pts[0].x},${H} Z`;

  return (
    <div style={{ fontFamily: F.sans }}>
      <div style={{ fontSize: "13px", color: C.muted, marginBottom: "8px" }}>
        Peso máximo · {exerciseName}
      </div>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ overflow: "visible" }}>
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.ink2} stopOpacity="0.14" />
            <stop offset="100%" stopColor={C.ink2} stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Grid lines */}
        {[0, 0.5, 1].map(f => (
          <line key={f}
            x1={PAD} y1={PAD + f * (H - PAD * 2)}
            x2={W - PAD} y2={PAD + f * (H - PAD * 2)}
            stroke={C.raisedHi} strokeWidth="1" />
        ))}
        {/* Area */}
        <path d={areaD} fill="url(#chartGrad)" />
        {/* Line */}
        <path d={pathD} fill="none" stroke={C.ink2} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Points */}
        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill={C.raised} stroke={C.ink2} strokeWidth="2" />
            {i === pts.length - 1 && (
              <text x={p.x} y={p.y - 8} textAnchor="middle"
                style={{ fontFamily: F.mono, fontSize: "11px", fill: C.ink }}>
                {p.maxWeight}kg
              </text>
            )}
          </g>
        ))}
        {/* Labels */}
        <text x={PAD} y={H - 4} style={{ fontFamily: F.mono, fontSize: "10px", fill: C.muted }}>
          {pts[0]?.date?.slice(5)}
        </text>
        <text x={W - PAD} y={H - 4} textAnchor="end" style={{ fontFamily: F.mono, fontSize: "10px", fill: C.muted }}>
          {pts[pts.length - 1]?.date?.slice(5)}
        </text>
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: C.muted, marginTop: "8px" }}>
        <span>Mín <span style={{ fontFamily: F.mono, color: C.ink2 }}>{minW}</span> kg</span>
        <span>Máx <span style={{ fontFamily: F.mono, color: C.ink2 }}>{maxW}</span> kg</span>
        <span><span style={{ fontFamily: F.mono, color: C.ink2 }}>+{(maxW - minW).toFixed(1)}</span> kg</span>
      </div>
    </div>
  );
}
