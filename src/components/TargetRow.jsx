import { useState, useRef, useEffect } from "react";
import { C, R, F } from "../lib/theme";

// `label` es lo que se muestra (con la carga); `secondary` marca una
// alternativa que hoy no está en la sesión.
export default function TargetRow({ name, label, secondary, target, onChange, onRemove }) {
  const [editing, setEditing] = useState(null); // 'series' | 'reps' | 'peso'
  const [draft, setDraft] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    if (editing !== null) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const vals = {
    series: target?.series ?? null,
    reps: target?.reps_por_serie ? target.reps_por_serie[0] : (target?.reps ?? null),
    peso: target?.peso ?? null,
  };

  const hasTarget = vals.series != null || vals.reps != null || vals.peso != null;

  function startEdit(field) {
    setEditing(field);
    setDraft(vals[field] != null ? String(vals[field]) : "");
  }

  function commit() {
    if (editing === null) return;
    const raw = draft.trim();
    const num = parseFloat(raw);
    const updated = {
      series: vals.series,
      reps: vals.reps,
      peso: vals.peso,
      [editing]: raw === "" || isNaN(num) ? null : num,
    };
    if (Object.values(updated).every(v => v === null)) {
      onRemove();
    } else {
      onChange(updated);
    }
    setEditing(null);
  }

  const FIELD_ORDER = ["series", "reps", "peso"];

  function handleKey(e) {
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    if (e.key === "Escape") setEditing(null);
    if (e.key === "Tab") {
      e.preventDefault();
      const nextField = FIELD_ORDER[FIELD_ORDER.indexOf(editing) + 1] ?? null;
      commit();
      if (nextField) setTimeout(() => startEdit(nextField), 0);
    }
  }

  function cell(field) {
    const val = vals[field];
    const isActive = editing === field;
    const width = field === "peso" ? "64px" : "46px";

    if (isActive) {
      return (
        <input
          ref={inputRef}
          type="number"
          inputMode="decimal"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={handleKey}
          style={{
            width,
            height: "44px",
            background: C.raised,
            border: `1.5px solid ${C.ink2}`,
            borderRadius: R.ctl,
            color: C.ink,
            fontFamily: F.mono,
            fontSize: "16px",
            textAlign: "center",
            padding: "0 4px",
            outline: "none",
          }}
        />
      );
    }

    return (
      <button
        onClick={() => startEdit(field)}
        style={{
          // Cada número es un botón redondeado: se ve que se puede tocar sin
          // el subrayado punteado azul de antes.
          background: C.raised,
          border: "none",
          borderRadius: R.ctl,
          color: val != null ? C.ink : C.faint,
          fontFamily: F.mono,
          fontSize: "16px",
          cursor: "pointer",
          padding: "0 4px",
          height: "44px",
          width,
          textAlign: "center",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          transition: "color 120ms ease-out",
          lineHeight: 1,
          flexShrink: 0,
        }}
        aria-label={`Editar ${field} de ${name}`}
      >
        {val != null ? val : "—"}
      </button>
    );
  }

  // Nombre en su propia línea y los números debajo: en una sola fila, en un
  // celular el nombre quedaba en ~7 letras ("Press B…") y no se sabía a qué
  // ejercicio era cada objetivo.
  return (
    <div style={{
      padding: "12px 0 6px",
      paddingLeft: secondary ? "14px" : 0,
      borderBottom: `1px solid ${C.line}`,
    }}>
      <div style={{
        color: secondary ? C.muted : C.ink,
        fontSize: "15px",
        fontFamily: F.sans,
        marginBottom: "4px",
        lineHeight: 1.4,
        overflowWrap: "anywhere",
      }}>
        {secondary && "↳ "}{label ?? name}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: "4px", paddingBottom: "6px" }}>
        {cell("series")}
        <span style={sepSt}>×</span>
        {cell("reps")}
        <span style={sepSt}>@</span>
        {cell("peso")}
        <span style={{ color: C.muted, fontSize: "13px", fontFamily: F.sans, marginLeft: "2px", userSelect: "none" }}>kg</span>

        <button
          onClick={onRemove}
          style={{
            background: "transparent",
            border: "none",
            color: C.faint,
            fontSize: "16px",
            cursor: "pointer",
            marginLeft: "auto",
            padding: "0 4px",
            height: "44px",
            minWidth: "44px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: F.sans,
            opacity: hasTarget ? 1 : 0,
            pointerEvents: hasTarget ? "auto" : "none",
            transition: "opacity 150ms ease-out",
          }}
          tabIndex={hasTarget ? 0 : -1}
          aria-label={`Eliminar objetivo de ${name}`}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

const sepSt = {
  color: C.muted,
  fontSize: "14px",
  fontFamily: F.mono,
  padding: "0 2px",
  userSelect: "none",
  lineHeight: 1,
  flexShrink: 0,
};
