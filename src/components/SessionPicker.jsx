import { useEffect, useRef } from "react";
import { DAYS, Z } from "../lib/constants";
import { C, R, F } from "../lib/theme";

function summarize(session) {
  let done = 0, vol = 0;
  for (const ex of Object.values(session.exercises || {})) {
    for (const s of ex.sets || []) {
      if (!s.done) continue;
      done++;
      vol += (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0);
    }
  }
  return { done, vol };
}

/**
 * Sesiones anteriores, para revisarlas o corregirlas. Se abre desde la fecha del
 * encabezado: es una navegación entre sesiones, no otra vista de la sesión
 * actual, así que no le corresponde estar entre HOY / INFORME / OBJETIVOS.
 */
export default function SessionPicker({ sessions, activeDateKey, todayDateKey, onPick, onClose, loading, error }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = e => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const withWork = (sessions || []).filter(s => summarize(s).done > 0);

  return (
    <div
      onClick={e => { if (!panelRef.current?.contains(e.target)) onClose(); }}
      style={{
        position: "fixed", inset: 0, zIndex: Z.picker,
        background: "rgba(12,12,13,0.82)",
        display: "flex", alignItems: "flex-start", justifyContent: "center",
        padding: "64px 14px 14px",
      }}
      role="dialog" aria-modal="true" aria-label="Sesiones anteriores">
      <div ref={panelRef} style={{
        background: C.surface, border: "none", borderRadius: R.card,
        width: "100%", maxWidth: "460px", maxHeight: "100%",
        display: "flex", flexDirection: "column", overflow: "hidden",
        fontFamily: F.sans, color: C.ink,
      }}>
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          padding: "8px 8px 4px 20px", flexShrink: 0,
        }}>
          <span style={{ fontSize: "16px", fontWeight: 500, color: C.ink }}>Sesiones anteriores</span>
          <button onClick={onClose} aria-label="Cerrar"
            style={{
              background: C.raised, border: "none", color: C.ink2, fontSize: "16px",
              cursor: "pointer", minWidth: "44px", minHeight: "44px", borderRadius: R.pill,
            }}>
            ✕
          </button>
        </div>

        <div style={{ overflowY: "auto", padding: "4px 8px 10px" }}>
          {loading && (
            <div style={{ padding: "40px", textAlign: "center", color: C.muted, fontSize: "14px" }}>
              Cargando…
            </div>
          )}

          {!loading && error && (
            <div style={{ padding: "28px 20px", textAlign: "center", fontSize: "14px", lineHeight: 1.8 }}>
              <div style={{ color: C.dangerSoft }}>No se pudo leer el historial</div>
              {error.indexUrl && (
                <a href={error.indexUrl} target="_blank" rel="noreferrer"
                  style={{ color: C.target, textDecoration: "underline", display: "inline-block", padding: "10px 0" }}>
                  Crear el índice en Firebase →
                </a>
              )}
            </div>
          )}

          {!loading && !error && withWork.length === 0 && (
            <div style={{ padding: "40px 24px", textAlign: "center", color: C.muted, fontSize: "14px", lineHeight: 1.7 }}>
              Todavía no hay sesiones registradas.<br />
              Cuando completes series van a aparecer acá.
            </div>
          )}

          {!loading && !error && withWork.map(s => {
            const { done, vol } = summarize(s);
            const day = DAYS.find(d => d.key === s.dayKey);
            const isActive = s.dateKey === activeDateKey && s.dayKey;
            return (
              <button key={`${s.dateKey}_${s.dayKey}`}
                onClick={() => onPick(s)}
                aria-current={isActive ? "true" : undefined}
                style={{
                  display: "flex", width: "100%", alignItems: "center", gap: "12px",
                  minHeight: "56px", padding: "8px 12px", textAlign: "left",
                  background: isActive ? C.raised : "transparent",
                  border: "none", borderRadius: R.ctl, cursor: "pointer",
                  fontFamily: F.sans,
                }}>
                <span style={{ color: C.ink, fontSize: "14px", fontFamily: F.mono, flexShrink: 0, width: "92px" }}>
                  {s.dateKey}
                </span>
                <span style={{ color: C.ink2, fontSize: "14px", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {day?.focus || s.dayKey || ""}
                </span>
                <span style={{ color: C.muted, fontSize: "13px", fontFamily: F.mono, flexShrink: 0, textAlign: "right" }}>
                  {done} · {vol.toLocaleString()} kg
                </span>
                {s.dateKey === todayDateKey && (
                  <span style={{ color: C.done, fontSize: "12px", fontWeight: 500, flexShrink: 0 }}>Hoy</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
