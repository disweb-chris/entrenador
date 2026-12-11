// Base visual de OVERLOAD (ver DESIGN.md). Minimalista y redondeado: las capas
// se separan por tono, no por bordes; un solo color por vez y sólo cuando el
// dato lo pide (check verde, RIR, alertas).

export const C = {
  canvas: "#0c0c0d",   // fondo de la app
  surface: "#161618",  // tarjetas
  raised: "#1f1f22",   // campos, paneles y botones dentro de una tarjeta
  raisedHi: "#2a2a2e", // hover / presionado
  line: "#232326",     // separadores, cuando hacen falta
  ink: "#f2f2f2",      // texto principal
  ink2: "#bdbdc2",     // texto secundario
  muted: "#8a8a8f",    // etiquetas y datos de apoyo (5:1 sobre surface)
  faint: "#5c5c62",    // decorativo, nunca texto importante
  done: "#22c55e",     // serie hecha
  onDone: "#08260f",   // tilde sobre el verde
  target: "#3b82f6",   // objetivo (se usa poco)
  danger: "#ef4444",
  dangerSoft: "#fca5a5",
  dangerSurface: "#2a1414",
  warning: "#eab308",
};

// Tres tamaños de esquina y nada más.
export const R = { card: "22px", ctl: "14px", pill: "999px" };

// DM Sans para el texto; DM Mono sólo para números (alinean y no se confunden
// 0/O ni 1/l con la mano cansada).
export const F = {
  sans: "'DM Sans', system-ui, -apple-system, sans-serif",
  mono: "'DM Mono', ui-monospace, monospace",
};

export const FONTS_URL = "https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=DM+Sans:opsz,wght@9..40,400;9..40,500&display=swap";
