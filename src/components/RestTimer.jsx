import { Z } from "../lib/constants";
import { C, R, F } from "../lib/theme";

export default function RestTimer({ timer, onSkip, onAdjust }) {
  if (!timer.active && timer.remaining === 0 && timer.total === 0) return null;

  const { remaining, total, pct, active } = timer;
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const timeStr = `${mins > 0 ? `${mins}:` : ""}${String(secs).padStart(2, "0")}`;
  const isWarning = remaining <= 5 && active;
  const isDone = !active && total > 0;

  const color = isDone ? C.done : isWarning ? C.danger : C.ink;

  const r = 30;
  const circ = 2 * Math.PI * r;
  const dash = circ - (circ * pct) / 100;

  return (
    <div style={{
      position: "fixed", top: "16px", right: "16px", zIndex: Z.restTimer,
      // Tarjeta flotante redondeada. El estado (aviso, listo) lo lleva el color
      // del anillo y del borde; el resto del tiempo el borde se funde.
      background: C.raised, border: `1.5px solid ${isWarning ? C.danger : isDone ? C.done : C.raisedHi}`,
      borderRadius: R.card, padding: "12px 14px", minWidth: "176px",
      fontFamily: F.sans, color: C.ink,
      transition: "border-color 0.3s",
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        {/* Circular arc */}
        <svg width="72" height="72" style={{ flexShrink: 0 }}>
          <circle cx="36" cy="36" r={r} fill="none" stroke={C.raisedHi} strokeWidth="5" />
          <circle
            cx="36" cy="36" r={r} fill="none"
            stroke={color} strokeWidth="5"
            strokeDasharray={circ}
            strokeDashoffset={dash}
            strokeLinecap="round"
            transform="rotate(-90 36 36)"
            style={{ transition: "stroke-dashoffset 1s linear, stroke 0.3s" }}
          />
          <text x="36" y="42" textAnchor="middle"
            style={{ fontFamily: F.mono, fontSize: "17px", fill: color }}>
            {isDone ? "Ya" : timeStr}
          </text>
        </svg>

        <div>
          <div style={{ fontSize: "13px", color: C.ink2, marginBottom: "6px" }}>
            {isDone ? "Listo" : isWarning ? "Preparate" : "Descanso"}
          </div>

          {active && (
            <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
              {[-15, +15].map(delta => (
                <button key={delta}
                  onClick={() => onAdjust(delta)}
                  style={{
                    background: C.raisedHi, border: "none", color: C.ink2,
                    borderRadius: R.pill, padding: "0 10px", minHeight: "40px", fontSize: "13px",
                    fontFamily: F.mono, cursor: "pointer",
                  }}>
                  {delta > 0 ? `+${delta}s` : `${delta}s`}
                </button>
              ))}
            </div>
          )}

          <button onClick={onSkip}
            style={{
              background: C.ink, border: "none", color: C.canvas,
              borderRadius: R.pill, padding: "0 14px", minHeight: "40px", fontSize: "14px",
              fontFamily: F.sans, fontWeight: 500, cursor: "pointer",
              width: "100%",
            }}>
            {isDone ? "Cerrar" : "Saltear"}
          </button>
        </div>
      </div>
    </div>
  );
}
