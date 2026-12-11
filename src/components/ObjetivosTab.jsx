import { useState, useMemo, useRef, useEffect } from "react";
import TargetRow from "./TargetRow";
import { sortedExercises, DAYS, nameWithLoad } from "../lib/constants";
import { C, R, F } from "../lib/theme";
import { parseRoutineText } from "../lib/routineParser";
import { diffRoutineDay, findRoutineEntry } from "../lib/routine";

function targetLabel(t) {
  if (!t) return "—";
  const parts = [];
  if (t.series != null) parts.push(t.series);
  const reps = Array.isArray(t.reps_por_serie) ? t.reps_por_serie[0] : t.reps;
  if (reps != null) parts.push(`×${reps}`);
  if (t.peso != null) parts.push(`@${t.peso}kg`);
  return parts.join("") || "—";
}

const previewRow = { display: "flex", gap: "8px", alignItems: "baseline", marginBottom: "4px", lineHeight: 1.4 };
const previewName = { fontSize: "14px", fontFamily: F.sans, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

// ── Component ─────────────────────────────────────────────────────────────────

export default function ObjetivosTab({
  session,
  targets,
  activeDay,
  weekKey,
  routine,
  onTargetChange,
  onTargetRemove,
  onTargetsMerge,
  onRoutineChange,
}) {
  const [mode, setMode] = useState("edit");
  const [pasteText, setPasteText] = useState("");
  const [applyStatus, setApplyStatus] = useState(null); // null | "ok" | "partial" | "error"
  const [applyMsg, setApplyMsg] = useState("");
  const applyTimerRef = useRef(null);
  const textareaRef = useRef(null);

  const parsed = useMemo(() => parseRoutineText(pasteText), [pasteText]);
  const targetEntries = useMemo(() => Object.entries(parsed.targets), [parsed]);

  // Qué cambia en la rutina de cada día que venga en el texto pegado.
  const routineDiffs = useMemo(() => {
    if (!parsed.routine) return [];
    return Object.entries(parsed.routine).map(([dayKey, next]) => ({
      dayKey,
      label: DAYS.find(d => d.key === dayKey)?.full || dayKey,
      count: next.ejercicios.length,
      diff: diffRoutineDay(routine?.[dayKey], next),
    }));
  }, [parsed, routine]);

  const hasItems = targetEntries.length > 0 || routineDiffs.length > 0;

  // Focus textarea when switching to paste mode
  useEffect(() => {
    if (mode === "paste") {
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  }, [mode]);

  // Cleanup timer on unmount
  useEffect(() => () => clearTimeout(applyTimerRef.current), []);

  function switchMode(next) {
    setMode(next);
    if (next === "edit") {
      setPasteText("");
      setApplyStatus(null);
    }
  }

  function handleApply() {
    if (!hasItems) return;

    // La rutina reemplaza el día completo; los objetivos se fusionan, porque
    // pueden venir de un pegado parcial.
    if (parsed.routine) onRoutineChange(parsed.routine);
    if (targetEntries.length) onTargetsMerge(parsed.targets);

    const partes = [];
    if (routineDiffs.length) {
      partes.push(`${routineDiffs.length} ${routineDiffs.length === 1 ? "día" : "días"} de rutina`);
    }
    if (targetEntries.length) {
      partes.push(`${targetEntries.length} ${targetEntries.length === 1 ? "objetivo" : "objetivos"}`);
    }
    const e = parsed.errors.length;

    if (e === 0) {
      setApplyStatus("ok");
      setApplyMsg(`✓ ${partes.join(" · ")}`);
      applyTimerRef.current = setTimeout(() => switchMode("edit"), 1600);
    } else {
      setApplyStatus("partial");
      setApplyMsg(`${partes.join(" · ")} · ${e} con error`);
    }
  }

  // ── Empty states ─────────────────────────────────────────────────────────────

  if (!activeDay) {
    return (
      <div style={{ textAlign: "center", padding: "40px 20px" }}>
        <div className="day-nudge" style={{ color: C.faint, fontSize: "16px", marginBottom: "8px" }}>↑</div>
        <div style={{ color: C.muted, fontSize: "15px" }}>Elegí un día</div>
      </div>
    );
  }

  if (Object.keys(session?.exercises || {}).length === 0) {
    return (
      <div style={{ textAlign: "center", padding: "40px 20px", color: C.muted, fontSize: "15px" }}>
        Agregá ejercicios primero
      </div>
    );
  }

  // Mismo orden que la pantalla de sesión: Firestore devolvería las claves
  // del map alfabetizadas y los objetivos quedarían desalineados con la rutina.
  // Cada alternativa tiene sus propios objetivos: van debajo del ejercicio que
  // está en la sesión, aunque hoy no se use.
  const rows = [];
  const listed = new Set();
  for (const [name, data] of sortedExercises(session.exercises, activeDay)) {
    const slot = findRoutineEntry(routine?.[activeDay], name, data.variantOf);
    const others = (slot?.options || []).filter(v => v.nombre !== name);
    for (const v of [{ nombre: name, carga: data.load ?? slot?.variant?.carga }, ...others]) {
      if (listed.has(v.nombre)) continue;
      listed.add(v.nombre);
      rows.push({ name: v.nombre, label: nameWithLoad(v.nombre, v.carga), secondary: v.nombre !== name });
    }
  }

  // ── Segmented control ─────────────────────────────────────────────────────────

  const segBtn = (id) => ({
    padding: "0 18px",
    height: "40px",
    fontSize: "14px",
    fontWeight: mode === id ? 500 : 400,
    fontFamily: F.sans,
    background: mode === id ? C.ink : "transparent",
    color: mode === id ? C.canvas : C.muted,
    border: "none",
    borderRadius: R.pill,
    cursor: "pointer",
    whiteSpace: "nowrap",
    flexShrink: 0,
  });

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div style={{
          display: "inline-flex",
          background: C.surface,
          borderRadius: R.pill,
          padding: "3px",
          gap: "2px",
        }}>
          <button onClick={() => switchMode("edit")} style={segBtn("edit")}>
            Editar
          </button>
          <button onClick={() => switchMode("paste")} style={segBtn("paste")}>
            Pegar
          </button>
        </div>
        <span style={{ fontSize: "13px", color: C.muted, fontFamily: F.mono }}>
          {weekKey}
        </span>
      </div>

      {/* Edit mode */}
      {mode === "edit" && (
        <div style={{ background: C.surface, borderRadius: R.card, padding: "4px 16px" }}>
          {rows.map(({ name: exName, label, secondary }) => (
            <TargetRow
              key={exName}
              name={exName}
              label={label}
              secondary={secondary}
              target={targets?.[exName] ?? null}
              onChange={(updated) => onTargetChange(exName, updated)}
              onRemove={() => onTargetRemove(exName)}
            />
          ))}
        </div>
      )}

      {/* Paste mode */}
      {mode === "paste" && (
        <div>
          <textarea
            ref={textareaRef}
            value={pasteText}
            onChange={e => { setPasteText(e.target.value); setApplyStatus(null); }}
            placeholder={"Pegá lo que te pasa Claude.\n\nRutina completa (orden, tipo, descanso y objetivo):\n{\"rutina\": {\"lunes\": {\"ejercicios\": [...]}}}\n\nO sólo objetivos, una línea por ejercicio:\nPress Plano: 3x8@80kg\nSentadilla: 4x5@100kg"}
            style={{
              width: "100%",
              minHeight: "160px",
              background: C.surface,
              border: `1.5px solid ${C.surface}`,
              borderRadius: R.card,
              color: C.ink,
              fontFamily: F.mono,
              fontSize: "14px",
              lineHeight: 1.6,
              padding: "16px 18px",
              resize: "none",
              outline: "none",
              boxSizing: "border-box",
              display: "block",
            }}
            onFocus={e => { e.target.style.borderColor = C.raisedHi; }}
            onBlur={e => { e.target.style.borderColor = C.surface; }}
          />

          {/* Live parse preview */}
          {pasteText.trim() && (
            <div style={{
              marginTop: "8px",
              padding: "14px 16px",
              background: C.surface,
              borderRadius: R.ctl,
            }}>
              {/* Reemplazar un día entero sin ver qué se da de baja sería
                  demasiado filoso: el preview lo dice antes de aplicar. */}
              {routineDiffs.map(({ dayKey, label, count, diff }) => (
                <div key={dayKey} style={{ marginBottom: "10px" }}>
                  <div style={{ ...previewRow, color: C.ink }}>
                    <span style={{ color: C.done, fontSize: "12px", flexShrink: 0 }}>✓</span>
                    <span style={{ ...previewName, color: C.ink, fontWeight: 500 }}>
                      {label}
                    </span>
                    <span style={{ color: C.muted, fontSize: "13px", flexShrink: 0 }}>
                      {count} {count === 1 ? "ejercicio" : "ejercicios"}
                    </span>
                  </div>
                  {diff.added.length > 0 && (
                    <div style={{ ...previewRow, paddingLeft: "19px", color: C.done, fontSize: "13px" }}>
                      + {diff.added.join(", ")}
                    </div>
                  )}
                  {diff.removed.length > 0 && (
                    <div style={{ ...previewRow, paddingLeft: "19px", color: C.warning, fontSize: "13px" }}>
                      − se quitan: {diff.removed.join(", ")}
                    </div>
                  )}
                  {diff.reordered && (
                    <div style={{ ...previewRow, paddingLeft: "19px", color: C.muted, fontSize: "13px" }}>
                      · cambia el orden
                    </div>
                  )}
                  {diff.alternativesChanged.map(a => (
                    <div key={a.nombre} style={{ ...previewRow, paddingLeft: "19px", color: C.muted, fontSize: "13px" }}>
                      · alternativas de {a.nombre}: {a.alternativas.length ? a.alternativas.join(", ") : "ninguna"}
                    </div>
                  ))}
                  {diff.restChanged.length > 0 && (
                    <div style={{ ...previewRow, paddingLeft: "19px", color: C.muted, fontSize: "13px" }}>
                      · descanso: {diff.restChanged.map(r => `${r.nombre} ${r.de}→${r.a}s`).join(", ")}
                    </div>
                  )}
                </div>
              ))}

              {targetEntries.map(([name, target]) => (
                <div key={name} style={previewRow}>
                  <span style={{ color: C.muted, fontSize: "11px", flexShrink: 0 }}>◆</span>
                  <span style={{ ...previewName, color: C.ink2 }}>{name}</span>
                  <span style={{ color: C.ink, fontSize: "13px", fontFamily: F.mono, flexShrink: 0 }}>
                    {targetLabel(target)}
                  </span>
                </div>
              ))}

              {parsed.errors.map((err, i) => (
                <div key={i} style={previewRow}>
                  <span style={{ color: C.danger, fontSize: "12px", flexShrink: 0 }}>✗</span>
                  <span style={{ color: C.muted, fontSize: "13px", fontFamily: F.mono }}>
                    {err}
                  </span>
                </div>
              ))}

              {routineDiffs.length > 0 && (
                <div style={{ color: C.muted, fontSize: "13px", marginTop: "10px", paddingTop: "10px", borderTop: `1px solid ${C.line}`, lineHeight: 1.6 }}>
                  La rutina se aplica desde la próxima sesión de cada día. Las
                  series ya registradas no se tocan.
                </div>
              )}
            </div>
          )}

          {/* Footer: status + apply button */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px", gap: "12px" }}>
            <span style={{
              fontSize: "13px",
              fontFamily: F.sans,
              color: applyStatus === "ok" ? C.done : applyStatus === "partial" ? "#f97316" : C.muted,
              flex: 1,
              minHeight: "20px",
            }}>
              {applyMsg}
            </span>
            <button
              onClick={handleApply}
              disabled={!hasItems || applyStatus === "ok"}
              style={{
                background: hasItems && applyStatus !== "ok" ? C.ink : C.surface,
                color: hasItems && applyStatus !== "ok" ? C.canvas : C.faint,
                border: "none",
                borderRadius: R.pill,
                padding: "0 22px",
                minHeight: "48px",
                fontFamily: F.sans,
                fontSize: "15px",
                fontWeight: 500,
                cursor: hasItems && applyStatus !== "ok" ? "pointer" : "not-allowed",
                whiteSpace: "nowrap",
                flexShrink: 0,
                transition: "background 150ms ease-out, color 150ms ease-out",
              }}
            >
              {hasItems ? `Aplicar (${routineDiffs.length + targetEntries.length})` : "Aplicar"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
