import { DAYS, RIR_CONFIG, FATIGUE_CONFIG, sortedExercises, nameWithLoad } from "./constants.js";
import { recordStatus, formatMark } from "./records.js";
import { stagnationLabel } from "./stagnation.js";

// Momento en que se registró la primera serie del ejercicio. null en sesiones
// anteriores a que se guardara doneAt.
function firstDoneAt(exData) {
  const stamps = (exData?.sets || [])
    .filter(s => s.done && typeof s.doneAt === "number")
    .map(s => s.doneAt);
  return stamps.length ? Math.min(...stamps) : null;
}

/**
 * Ejercicios en el orden real en que se entrenaron. Los que no tienen marca de
 * tiempo (sesiones viejas) conservan el orden de la rutina: sort es estable, así
 * que devolver 0 mantiene el orden de entrada, y van después de los fechados.
 */
function inTrainedOrder(session, dayKey) {
  return sortedExercises(session?.exercises, dayKey).sort((a, b) => {
    const at = firstDoneAt(a[1]);
    const bt = firstDoneAt(b[1]);
    if (at === null && bt === null) return 0;
    if (at === null) return 1;
    if (bt === null) return -1;
    return at - bt;
  });
}

export function generateReport({ session, lastSession, dayKey, dateKey, sessionDuration, userName, bests, stagnations, focus }) {
  const dayInfo = DAYS.find(d => d.key === dayKey);
  const lines = [];

  lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`INFORME DE SESIÓN — OVERLOAD`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`Usuario: ${userName}`);
  // El foco sale de la rutina del usuario; el de DAYS es el de la semilla vieja.
  lines.push(`Día: ${dayInfo?.full} (${focus || dayInfo?.focus})`);
  lines.push(`Fecha: ${dateKey}`);
  lines.push(`Duración: ${sessionDuration}`);

  // Session notes
  if (session?.sessionNotes) {
    lines.push(`Notas generales: ${session.sessionNotes}`);
  }

  lines.push(``);

  // Compute totals
  let totalVol = 0;
  let totalSets = 0;
  let doneSets = 0;

  Object.entries(session?.exercises || {}).forEach(([exName, exData]) => {
    const sets = exData.sets || [];
    const done = sets.filter(s => s.done);
    totalSets += sets.length;
    doneSets += done.length;
    done.forEach(s => {
      totalVol += (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0);
    });
  });

  lines.push(`Volumen total: ${totalVol.toLocaleString()} kg`);
  lines.push(`Series completadas: ${doneSets}/${totalSets}`);
  lines.push(``);
  lines.push(`────────────────────────────`);

  // Per exercise, en el orden en que se entrenaron
  inTrainedOrder(session, dayKey).forEach(([exName, exData]) => {
    const sets = exData.sets || [];
    const done = sets.filter(s => s.done);
    if (!done.length) return;

    lines.push(``);
    lines.push(`▸ ${nameWithLoad(exName, exData.load)}${exData.variantOf ? ` — alternativa de ${exData.variantOf}` : ""}`);

    // Compare with last session
    const lastEx = lastSession?.exercises?.[exName];
    if (lastEx) {
      const lastDone = (lastEx.sets || []).filter(s => s.done);
      if (lastDone.length) {
        const lastW = lastDone[0]?.weight || "?";
        const lastR = lastDone[0]?.reps || "?";
        lines.push(`  Sesión anterior: ${lastDone.length}×${lastR} @ ${lastW}kg`);
      }
    }

    done.forEach((s, i) => {
      const rirLabel = s.rir !== null ? `RIR ${s.rir === 4 ? "4+" : s.rir}` : "RIR —";
      const rirDesc = s.rir !== null ? ` (${RIR_CONFIG[s.rir]?.desc || ""})` : "";
      const fatLabel = s.fatigue !== null ? `Fatiga ${s.fatigue}` : "Fatiga —";
      const fatDesc = s.fatigue !== null ? ` (${FATIGUE_CONFIG[s.fatigue]?.desc || ""})` : "";
      const noteStr = s.notes ? ` → "${s.notes}"` : "";
      lines.push(`  S${i + 1}: ${s.weight}kg × ${s.reps} reps | ${rirLabel}${rirDesc} | ${fatLabel}${fatDesc}${noteStr}`);
    });

    if (exData.notes) {
      lines.push(`  📝 ${exData.notes}`);
    }

    // El récord es lo que convierte el informe en algo accionable para quien
    // lo lea después: dice si la sesión movió el techo o solo lo sostuvo.
    const rec = recordStatus(sets, bests?.[exName]);
    if (rec.isRecord) {
      lines.push(`  ★ RÉCORD: ${formatMark(rec.current)} (anterior ${formatMark(rec.previous)})`);
    } else if (rec.current) {
      lines.push(`  1RM estimado: ${Math.round(rec.current.e1rm * 2) / 2}kg`);
    }

    // El estancamiento es justamente lo que se quiere ver al leer el informe
    // después: qué ejercicios llevan semanas sin moverse y en qué condiciones.
    const stag = stagnations?.[exName];
    if (stag && !rec.isRecord) {
      lines.push(`  ⚠ ${stagnationLabel(stag)} (récord del ${stag.bestDate})`);
    }

    // RIR 0 flag
    const rir0count = done.filter(s => s.rir === 0).length;
    if (rir0count > 0) {
      lines.push(`  ⚠️ ${rir0count} serie(s) en RIR 0 — mantener peso próxima sesión`);
    }
  });

  lines.push(``);
  lines.push(`────────────────────────────`);
  lines.push(`FIN DEL INFORME`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

  return lines.join("\n");
}

export function getWeekKey(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  const weekNum = 1 + Math.round(((d - week1) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return `${d.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;
}

/**
 * Duración de una sesión a partir de la hora de sus series hechas. El
 * cronómetro vive en el localStorage del teléfono que lo arrancó: al recargar,
 * en otro dispositivo o con series cargadas desde Claude decía "sin iniciar" y
 * el informe salía con 00:00. Los huecos de más de 20 minutos no cuentan
 * (una pausa larga o una serie corregida horas después no es entrenamiento).
 */
export function sessionSpanSeconds(exercises, maxGapMs = 20 * 60 * 1000) {
  const times = Object.values(exercises || {})
    .flatMap(ex => (ex?.sets || []).filter(s => s.done && s.doneAt).map(s => s.doneAt))
    .sort((a, b) => a - b);
  let total = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    if (gap <= maxGapMs) total += gap;
  }
  return Math.round(total / 1000);
}

/** 4260 → "1h 11m"; 540 → "9m". */
export function formatSpan(seconds) {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m}m`;
}

const volumeOf = exercises => Object.values(exercises || {}).reduce((sum, ex) =>
  sum + (ex?.sets || []).filter(s => s.done)
    .reduce((a, s) => a + (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0), 0), 0);

/**
 * Lo importante del día para mostrar arriba del informe: volumen frente a la
 * sesión anterior, récords, estancados y series al fallo. El informe en texto
 * es para Claude; esto es para leerlo de un vistazo en el teléfono.
 */
export function reportSummary({ session, lastSession, bests, stagnations }) {
  const entries = Object.entries(session?.exercises || {});
  const volume = volumeOf(session?.exercises);
  const prevVolume = lastSession ? volumeOf(lastSession.exercises) : null;
  const records = [], stagnated = [], toFailure = [];
  let doneSets = 0, totalSets = 0;
  for (const [name, ex] of entries) {
    const sets = ex?.sets || [];
    const done = sets.filter(s => s.done);
    totalSets += sets.length;
    doneSets += done.length;
    if (!done.length) continue;
    const rec = recordStatus(sets, bests?.[name]);
    if (rec.isRecord) records.push(name);
    else if (stagnations?.[name]) stagnated.push(name);
    if (done.filter(s => s.rir === 0).length > 1) toFailure.push(name);
  }
  const deltaPct = prevVolume ? Math.round(((volume - prevVolume) / prevVolume) * 100) : null;
  return { volume, prevVolume, deltaPct, doneSets, totalSets, records, stagnated, toFailure };
}
