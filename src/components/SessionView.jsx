import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { DAYS, getDateKey, getTodayDayKey, getNextDayKey, sortedExercises, makeEmptySet, Z } from "../lib/constants";
import { withDefaults, seedRoutine, sessionExercisesFromRoutine, findRoutineEntry, switchVariant, moveToVariant, syncSessionExercises, sameExercise } from "../lib/routine";
import { saveSession, getSession, getLastSession, getTargets, overwriteTargets, getRecentSessions, exerciseHistoryFrom, setUserProfile, getRoutine, saveRoutine } from "../lib/db";
import { generateReport, getWeekKey, sessionSpanSeconds, formatSpan, reportSummary } from "../lib/report";
import { useRestTimer, useSessionTimer } from "../hooks/useTimer";
import { useWakeLock } from "../hooks/useWakeLock";
import ExerciseCard from "./ExerciseCard";
import RestTimer from "./RestTimer";
import ObjetivosTab from "./ObjetivosTab";
import SessionPicker from "./SessionPicker";
import { computeBests, latestExerciseData } from "../lib/records";
import { stagnationStatus } from "../lib/stagnation";

export default function SessionView({ user, profile, onSignOut }) {
  const dateKey = getDateKey();

  // Arranca en la sesión que toca según la rotación, no según el calendario:
  // faltar un día no debería correr la rutina. Abrir la app no cuesta un tap.
  const [activeDay, setActiveDay] = useState(() => getNextDayKey(profile, dateKey));
  const [activeDateKey, setActiveDateKey] = useState(dateKey);
  // Fecha que se está mirando; null es la sesión de hoy. Va en estado y no en
  // un argumento suelto para que el efecto de carga sea la única puerta de
  // entrada: si no, elegir del historial dispara dos loadDay que compiten.
  const [viewDate, setViewDate] = useState(null);
  // Si el usuario elige un día a mano, deja de ser la sugerencia de la rotación.
  const [autoSelected, setAutoSelected] = useState(true);
  const [session, setSession] = useState(null);
  const [lastSession, setLastSession] = useState(null);
  const [targets, setTargets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("session");
  const [reportText, setReportText] = useState("");
  const [showAddExercise, setShowAddExercise] = useState(false);
  const [newExName, setNewExName] = useState("");
  const [newExType, setNewExType] = useState("isolation");
  const [sessionNotes, setSessionNotes] = useState("");
  const [copied, setCopied] = useState(false);
  // Sesiones recientes: una sola lectura alimenta récords, historial y gráficos.
  const [recent, setRecent] = useState(null);
  const [recentError, setRecentError] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [routine, setRoutine] = useState(null);

  const timer = useRestTimer();
  const sessionTimer = useSessionTimer();
  useWakeLock(sessionTimer.running);

  // ── Auto-guardado con debounce ─────────────────────────────────────────────
  // Cada edición actualiza el estado al instante; la escritura a Firestore se
  // difiere 800ms para no escribir por cada tecla. pendingRef guarda lo no
  // escrito para poder hacer flush al cambiar de día o cerrar la app.
  const saveTimerRef = useRef(null);
  const pendingRef = useRef(null);
  const skipSaveRef = useRef(true);
  // Sólo se persiste una sesión que el usuario tocó. El autocompletado de
  // pesos escribía por su cuenta, así que abrir un día para mirarlo dejaba
  // una sesión guardada sin haber entrenado.
  const touchedRef = useRef(false);

  const flushSave = useCallback(() => {
    clearTimeout(saveTimerRef.current);
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    saveSession(p.uid, p.dateKey, p.dayKey, p.session)
      .catch(err => console.error("Error guardando sesión:", err));
  }, []);

  useEffect(() => {
    if (!session || !activeDay) return;
    if (skipSaveRef.current) { skipSaveRef.current = false; return; }
    if (!touchedRef.current) return; // nada que el usuario haya hecho todavía
    pendingRef.current = { uid: user.uid, dateKey: activeDateKey, dayKey: activeDay, session };
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(flushSave, 800);
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    window.addEventListener("pagehide", flushSave);
    return () => {
      window.removeEventListener("pagehide", flushSave);
      flushSave();
    };
  }, [flushSave]);

  // La sesión también se escribe desde afuera (el MCP). Al volver a la app se
  // relee: si no, la próxima edición guardaría el estado en memoria y pisaría
  // esas series. Sólo sin ediciones pendientes, que son más nuevas que la DB.
  // Lo mismo con objetivos y rutina: si Claude los cambió mientras la app
  // estaba en segundo plano, la sesión se pone al día (series y orden) sin
  // tener que recargar ni tocar nada.
  useEffect(() => {
    async function refresh() {
      if (document.visibilityState !== "visible" || pendingRef.current || !activeDay) return;
      const [remote, days, tg] = await Promise.all([
        getSession(user.uid, activeDateKey, activeDay).catch(() => null),
        getRoutine(user.uid).catch(() => null),
        fetchTargets().catch(() => null),
      ]);
      if (pendingRef.current) return;
      if (days) {
        const next = withDefaults(days);
        // Una rutina distinta vuelve a cargar el día entero (efecto de carga).
        if (JSON.stringify(next) !== JSON.stringify(routine)) { setRoutine(next); return; }
      }
      if (tg) {
        setTargets(tg.merged);
        targetsCacheRef.current = { at: Date.now(), value: tg };
      }
      const isToday = activeDateKey === dateKey;
      const sync = exercises => (isToday && tg)
        ? syncSessionExercises(exercises, routine?.[activeDay], { targets: tg.merged, dayKey: activeDay })
        : exercises;
      if (remote) {
        const exercises = sync(remote.exercises);
        const fresh = exercises === remote.exercises ? remote : { ...remote, exercises };
        if (fresh !== remote) {
          saveSession(user.uid, activeDateKey, activeDay, fresh)
            .catch(err => console.error("Error guardando sesión:", err));
        }
        skipSaveRef.current = true;
        setSession(fresh);
        setSessionNotes(fresh.sessionNotes || "");
      } else {
        // Sesión todavía sin guardar: se acomoda en memoria y sigue sin escribirse.
        setSession(prev => {
          if (!prev) return prev;
          const exercises = sync(prev.exercises);
          return exercises === prev.exercises ? prev : { ...prev, exercises };
        });
      }
    }
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [user.uid, activeDay, activeDateKey, routine]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sumar una alternativa desde la tarjeta cambia la rutina, pero la sesión en
  // memoria ya tiene el cambio: recargar el día lo pisaría antes de guardarse.
  const skipRoutineReloadRef = useRef(false);
  const targetsCacheRef = useRef(null);
  useEffect(() => {
    if (!activeDay) { setLoading(false); return; }
    if (!routine) return; // sin rutina una sesión nueva saldría sin ejercicios
    if (skipRoutineReloadRef.current) { skipRoutineReloadRef.current = false; return; }
    loadDay(activeDay, viewDate);
  }, [activeDay, viewDate, routine]);

  // Historial completo: alimenta los récords, el selector de sesiones y los
  // gráficos con una sola lectura en vez de una consulta por ejercicio.
  useEffect(() => {
    let cancelled = false;
    getRecentSessions(user.uid)
      .then(rows => { if (!cancelled) { setRecent(rows); setRecentError(null); } })
      .catch(err => {
        if (cancelled) return;
        console.error("No se pudo leer el historial:", err);
        // Firestore devuelve el link para crear el índice dentro del mensaje.
        setRecentError({
          indexUrl: err?.code === "failed-precondition"
            ? err.message.match(/https:\/\/\S+/)?.[0]?.replace(/[).]+$/, "") ?? null
            : null,
        });
        setRecent([]);
      });
    return () => { cancelled = true; };
  }, [user.uid]);

  // La rutina se lee después del historial: quien todavía no tiene una guardada
  // recibe la sembrada desde sus propias sesiones, que es su rutina real.
  useEffect(() => {
    if (recent === null) return;
    let cancelled = false;
    getRoutine(user.uid)
      .then(days => { if (!cancelled) setRoutine(days ? withDefaults(days) : seedRoutine(recent)); })
      .catch(err => {
        console.error("No se pudo leer la rutina:", err);
        if (!cancelled) setRoutine(seedRoutine(recent));
      });
    return () => { cancelled = true; };
  }, [user.uid, recent]);

  /**
   * Objetivos que muestra la app: los de esta semana (o, si todavía no hay, los
   * de la anterior) con los de la próxima encima, que es donde Claude deja los
   * que salen del informe de la última sesión.
   */
  async function fetchTargets() {
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const lastWeek = new Date();
    lastWeek.setDate(lastWeek.getDate() - 7);
    const [current, next, last] = await Promise.all([
      getTargets(user.uid, getWeekKey()),
      getTargets(user.uid, getWeekKey(nextWeek)),
      getTargets(user.uid, getWeekKey(lastWeek)),
    ]);
    return { merged: { ...(current || last || {}), ...(next || {}) } };
  }

  /**
   * Carga una sesión. Sin `targetDate` es la de hoy; con `targetDate` es una
   * sesión pasada, que se abre editable para poder corregirla.
   */
  async function loadDay(dayKey, targetDate = null) {
    flushSave(); // no perder ediciones pendientes del día anterior
    setLoading(true);
    const viewingDate = targetDate || dateKey;
    const isPast = viewingDate !== dateKey;
    // Todo en paralelo. Antes: la sesión de hoy y, si no existía, hasta 7
    // lecturas más de días anteriores, una tras otra, que después se
    // descartaban; recién entonces la sesión anterior. Cambiar a un día sin
    // hacer tardaba ~5 s. Los objetivos son de la semana: se reusan al cambiar
    // de día (la recarga al volver a la app los trae de nuevo).
    const cachedTargets = targetsCacheRef.current;
    const freshTargets = cachedTargets && Date.now() - cachedTargets.at < 120000;
    const [snap, { merged: dayTargets }, last] = await Promise.all([
      getSession(user.uid, viewingDate, dayKey),
      freshTargets ? cachedTargets.value : fetchTargets(),
      getLastSession(user.uid, dayKey, viewingDate),
    ]);
    if (!freshTargets) targetsCacheRef.current = { at: Date.now(), value: { merged: dayTargets } };

    // Only use a saved session if it belongs to the date being viewed; older
    // ones are reference material, not the session you are editing.
    const loaded = snap?.dateKey === viewingDate ? snap : null;

    skipSaveRef.current = true; // lo que viene de la DB no hay que re-escribirlo
    touchedRef.current = false;
    if (loaded) {
      // La sesión de hoy se pone al día con los objetivos y la rutina vigentes:
      // si cambiaron después de crearla, faltaban series o quedaba otro orden.
      // Una sesión pasada es historial y no se toca.
      let current = loaded;
      if (!isPast) {
        const exercises = syncSessionExercises(loaded.exercises, routine?.[dayKey], { targets: dayTargets, dayKey });
        if (exercises !== loaded.exercises) {
          current = { ...loaded, exercises };
          saveSession(user.uid, viewingDate, dayKey, current)
            .catch(err => console.error("Error guardando sesión:", err));
        }
      }
      setSession(current);
      setActiveDateKey(viewingDate);
      setSessionNotes(current.sessionNotes || "");
    } else {
      // La sesión se arma desde la rutina del usuario: orden, tipo, descanso y
      // cuántas series pre-crear salen de ahí.
      setSession({
        exercises: sessionExercisesFromRoutine(routine?.[dayKey], { lastSession: last, targets: dayTargets }),
        sessionNotes: "",
      });
      setActiveDateKey(viewingDate);
      setSessionNotes("");
    }

    setLastSession(last);
    setTargets(dayTargets);
    setLoading(false);
  }

  // Updates funcionales: varios ExerciseCard pueden actualizar en el mismo
  // ciclo (ej. auto-fill al montar) sin pisarse entre sí.
  function updateExercise(name, data, { autofill = false } = {}) {
    if (!autofill) touchedRef.current = true;
    setSession(prev => ({ ...prev, exercises: { ...prev.exercises, [name]: data } }));
  }

  // Cambios a partir del estado más reciente (para deshacer sin pisar lo
  // que se registró mientras tanto).
  function patchExercise(name, fn) {
    touchedRef.current = true;
    setSession(prev => prev?.exercises?.[name]
      ? { ...prev, exercises: { ...prev.exercises, [name]: fn(prev.exercises[name]) } }
      : prev);
  }

  // Aviso abajo con DESHACER. Eliminar un ejercicio o una serie era inmediato
  // y sin vuelta atrás, con el botón a un dedo de los campos.
  const [toast, setToast] = useState(null);
  const [showAccount, setShowAccount] = useState(false);
  function notify(text, undo) {
    setToast({ text, undo, id: Date.now() });
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  function deleteExercise(name) {
    touchedRef.current = true;
    const snapshot = session?.exercises?.[name];
    setSession(prev => {
      const { [name]: _, ...rest } = prev.exercises;
      return { ...prev, exercises: rest };
    });
    if (snapshot) {
      notify(`Eliminaste ${name}`, () => {
        touchedRef.current = true;
        setSession(prev => prev.exercises[name] ? prev : { ...prev, exercises: { ...prev.exercises, [name]: snapshot } });
      });
    }
  }

  // Lo último hecho con un ejercicio: la sesión anterior del mismo día y, si
  // ahí no estaba (una alternativa que se usa de vez en cuando), la más
  // reciente donde se hizo.
  function lastDataFor(exName) {
    return lastSession?.exercises?.[exName] ?? latestExerciseData(recent, exName, activeDateKey);
  }

  // Un toque en la tarjeta cambia a otra máquina o variante en el mismo lugar.
  // Devuelve un mensaje si no se puede, para mostrarlo en la tarjeta.
  function switchExercise(fromName, variant, baseName, { isNew = false, move = false } = {}) {
    const existing = session?.exercises?.[variant.nombre];
    // Pasar las series hechas a otra variante del lugar (corregir dónde se hizo).
    if (move) {
      if (existing && !(sameExercise(variant.nombre, baseName) || sameExercise(existing.variantOf, baseName))) {
        return `"${variant.nombre}" ya está en la sesión de hoy.`;
      }
      if (isNew && baseName) addAlternative(baseName, { nombre: variant.nombre });
      touchedRef.current = true;
      setSession(prev => ({ ...prev, exercises: moveToVariant(prev.exercises, fromName, variant, { baseName }) }));
      return null;
    }
    // Volver a una variante que ya tiene series hechas hoy está bien (switchVariant
    // no la duplica); chocar con otro ejercicio distinto de la sesión, no.
    const sameSlot = existing && (sameExercise(variant.nombre, baseName) || sameExercise(existing.variantOf, baseName));
    if (existing && !sameSlot) return `"${variant.nombre}" ya está en la sesión de hoy.`;
    if (existing) {
      // Ya está: alcanza con dejar la actual si no tiene series hechas.
      touchedRef.current = true;
      setSession(prev => {
        const cur = prev.exercises[fromName];
        if (!cur || (cur.sets || []).some(s => s.done)) return prev;
        const { [fromName]: _, ...rest } = prev.exercises;
        return { ...prev, exercises: rest };
      });
      return null;
    }
    // Una máquina escrita a mano queda como alternativa de ese lugar en la
    // rutina, para que la próxima vez aparezca en la lista.
    if (isNew && baseName) addAlternative(baseName, { nombre: variant.nombre });
    touchedRef.current = true;
    setSession(prev => ({
      ...prev,
      exercises: switchVariant(prev.exercises, fromName, variant, {
        baseName,
        targets,
        restTime: lastDataFor(variant.nombre)?.restTime,
      }),
    }));
    return null;
  }

  function addAlternative(baseName, alt) {
    const day = routine?.[activeDay];
    if (!day?.ejercicios?.some(e => sameExercise(e.nombre, baseName))) return;
    const ejercicios = day.ejercicios.map(e => {
      if (!sameExercise(e.nombre, baseName)) return e;
      const alts = e.alternativas || [];
      if (alts.some(a => sameExercise(a.nombre, alt.nombre))) return e;
      return { ...e, alternativas: [...alts, alt] };
    });
    const next = { ...routine, [activeDay]: { ...day, ejercicios } };
    skipRoutineReloadRef.current = true;
    setRoutine(next);
    saveRoutine(user.uid, next)
      .catch(err => console.error("No se pudo guardar la alternativa:", err));
  }

  function addExercise() {
    const exName = newExName.trim();
    if (!exName) return;
    touchedRef.current = true;
    setSession(prev => ({
      ...prev,
      exercises: {
        ...prev.exercises,
        [exName]: {
          type: newExType, sets: [makeEmptySet()], notes: "",
          // Al final de la rutina, que es donde lo estás agregando.
          order: Object.keys(prev.exercises || {}).length,
          restTime: lastSession?.exercises?.[exName]?.restTime ?? null,
        },
      },
    }));
    setNewExName("");
    setShowAddExercise(false);
  }

  function handleStartRest(seconds) {
    if (!sessionTimer.running) sessionTimer.startSession();
    timer.start(seconds);
  }

  // El gráfico se arma con el historial que ya está en memoria: antes cada
  // tarjeta que abrías disparaba su propia consulta de 30 documentos.
  const loadHistory = useCallback(
    async (exName) => exerciseHistoryFrom(recent, exName),
    [recent]
  );

  function handleAdjustTimer(delta) {
    timer.start(Math.max(5, timer.remaining + delta));
  }

  const stats = (() => {
    // Mientras carga otro día, `session` todavía es la del anterior: mostrar sus
    // números bajo el nombre del nuevo día confundía (30/30 en un día sin hacer).
    if (!session || loading) return { totalSets: 0, doneSets: 0, totalVol: 0, pct: 0 };
    let totalSets = 0, doneSets = 0, totalVol = 0;
    Object.values(session.exercises || {}).forEach(ex => {
      (ex.sets || []).forEach(s => {
        totalSets++;
        if (s.done) {
          doneSets++;
          totalVol += (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0);
        }
      });
    });
    return { totalSets, doneSets, totalVol, pct: totalSets ? Math.round((doneSets / totalSets) * 100) : 0 };
  })();

  // La rotación avanza con la primera serie registrada de la sesión: es la señal
  // más confiable de que la hiciste, sin depender de que toques FINALIZAR.
  const routineMarkedRef = useRef(false);
  useEffect(() => { routineMarkedRef.current = false; }, [activeDay, activeDateKey]);
  useEffect(() => {
    // Corregir una sesión pasada no avanza la rotación.
    if (routineMarkedRef.current || stats.doneSets === 0 || !activeDay) return;
    if (activeDateKey !== dateKey) return;
    routineMarkedRef.current = true;
    setUserProfile(user.uid, { lastWorkedDay: activeDay, lastWorkedDate: activeDateKey })
      .catch(err => console.error("No se pudo registrar el avance de la rutina:", err));
  }, [stats.doneSets, activeDay, activeDateKey, user.uid]);

  // La sesión que estás editando se excluye: si no, cada serie se compararía
  // contra sí misma y nunca habría récord.
  const bests = useMemo(
    () => computeBests(recent, activeDateKey),
    [recent, activeDateKey]
  );

  function pickSession(picked) {
    setShowPicker(false);
    setAutoSelected(false);
    setView("session");
    // Los dos setState se agrupan en un render, así que el efecto de carga
    // corre una sola vez y ya con el día y la fecha nuevos.
    setActiveDay(picked.dayKey);
    setViewDate(picked.dateKey === dateKey ? null : picked.dateKey);
  }

  // Se calcula sobre el historial ya cargado, excluyendo la sesión en curso:
  // una sesión a medio registrar cortaría la racha antes de tiempo.
  const stagnations = useMemo(() => {
    if (!recent || !session) return {};
    const past = recent.filter(s => s.dateKey !== activeDateKey);
    const out = {};
    for (const name of Object.keys(session.exercises || {})) {
      const st = stagnationStatus(name, past);
      if (st) out[name] = st;
    }
    return out;
  }, [recent, session, activeDateKey]);

  function buildReport() {
    if (!session) return;
    const text = generateReport({
      session,
      lastSession,
      dayKey: activeDay,
      focus: routine?.[activeDay]?.foco,
      dateKey: activeDateKey,
      sessionDuration: sessionTimer.running ? sessionTimer.formatted : (spanSeconds ? formatSpan(spanSeconds) : "—"),
      userName: profile?.name || user.email,
      bests,
      stagnations,
    });
    setReportText(text);
    setView("report");
  }

  function copyReport() {
    navigator.clipboard.writeText(reportText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  // Cambiar un objetivo arma las series de la sesión de hoy: pasar de 3 a 4
  // series agrega la que falta, sin volver a la pestaña HOY a tocar "+ SERIE".
  function applyTargets(newTargets) {
    const prevTargets = targets || {};
    setTargets(newTargets);
    targetsCacheRef.current = { at: Date.now(), value: { merged: newTargets } };
    overwriteTargets(user.uid, getWeekKey(), newTargets);
    if (activeDateKey !== dateKey || !activeDay) return;
    setSession(prev => {
      if (!prev) return prev;
      const exercises = syncSessionExercises(prev.exercises, routine?.[activeDay], { targets: newTargets, prevTargets, dayKey: activeDay });
      if (exercises === prev.exercises) return prev;
      touchedRef.current = true;
      return { ...prev, exercises };
    });
  }

  function handleTargetChange(exName, updated) {
    applyTargets({ ...(targets || {}), [exName]: updated });
  }

  function handleTargetRemove(exName) {
    const { [exName]: _, ...rest } = (targets || {});
    applyTargets(rest);
  }

  /**
   * Aplica una rutina pegada. Reemplaza los días que vengan en el JSON y deja
   * intactos los demás; los cambios entran en la próxima sesión de cada día,
   * así que lo que estés entrenando ahora no se mueve bajo tus pies.
   */
  function handleRoutineChange(days) {
    const merged = { ...(routine || {}) };
    for (const [dayKey, dayRoutine] of Object.entries(days)) {
      merged[dayKey] = {
        // El foco es opcional en el JSON: si no viene, se conserva el vigente.
        foco: dayRoutine.foco ?? merged[dayKey]?.foco,
        ejercicios: dayRoutine.ejercicios,
      };
    }
    setRoutine(merged);
    saveRoutine(user.uid, merged)
      .catch(err => console.error("No se pudo guardar la rutina:", err));
  }

  function handleTargetsMerge(newTargets) {
    applyTargets({ ...(targets || {}), ...newTargets });
  }

  const dayInfo = DAYS.find(d => d.key === activeDay);
  // Lo que duró la sesión según las series hechas, cuando el cronómetro no corre.
  const spanSeconds = sessionSpanSeconds(session?.exercises);
  // El ejercicio en curso: el de la última serie hecha. Su tarjeta queda
  // abierta; las de los ejercicios ya terminados se pliegan.
  const activeExercise = (() => {
    let best = null, at = -1;
    for (const [n, ex] of Object.entries(session?.exercises || {})) {
      for (const st of ex?.sets || []) {
        if (st.done && (st.doneAt ?? 0) > at) { at = st.doneAt ?? 0; best = n; }
      }
    }
    return best;
  })();

  // Lo que sigue: la próxima serie sin hacer del ejercicio en curso o, si ya
  // lo terminaste, la primera pendiente en el orden de la rutina.
  const nextUp = (() => {
    if (!session?.exercises) return null;
    const list = sortedExercises(session.exercises, activeDay);
    const pendingIdx = ex => (ex?.sets || []).findIndex(st => !st.done);
    const pick = ([n, ex]) => ({ name: n, setNo: pendingIdx(ex) + 1, total: ex.sets.length });
    const cur = list.find(([n]) => n === activeExercise);
    if (cur && pendingIdx(cur[1]) >= 0) return pick(cur);
    const first = list.find(([, ex]) => pendingIdx(ex) >= 0);
    return first ? pick(first) : null;
  })();

  function scrollToExercise(name) {
    const el = document.querySelector(`[data-exercise="${CSS.escape(name)}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Al terminar un ejercicio (última serie con RIR y fatiga), la pantalla baja
  // sola al siguiente: antes había que buscarlo scrolleando con la mano cansada.
  const activeEx = session?.exercises?.[activeExercise];
  const activeFinished = !!activeEx?.sets?.length && activeEx.sets.every(st => st.done) && (() => {
    const last = activeEx.sets.reduce((a, b) => ((b.doneAt ?? 0) >= (a.doneAt ?? 0) ? b : a));
    return last.rir != null && last.fatigue != null;
  })();
  const finishedRef = useRef({ key: null, done: false });
  useEffect(() => {
    const key = `${activeDay}_${activeDateKey}_${activeExercise}`;
    const prev = finishedRef.current;
    finishedRef.current = { key, done: activeFinished };
    if (loading || prev.key !== key || prev.done || !activeFinished || !nextUp) return;
    const t = setTimeout(() => scrollToExercise(nextUp.name), 500);
    return () => clearTimeout(t);
  }, [activeFinished, activeExercise, activeDay, activeDateKey, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al volver a la app a mitad de sesión (recarga, otro día y vuelta), abre en
  // lo que sigue en vez de arriba de todo.
  const resumedRef = useRef(null);
  useEffect(() => {
    if (loading || view !== "session" || !session) return;
    const key = `${activeDay}_${activeDateKey}`;
    if (resumedRef.current === key) return;
    resumedRef.current = key;
    if (activeExercise && nextUp) setTimeout(() => scrollToExercise(nextUp.name), 300);
  }, [loading, view, session, activeDay, activeDateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const isPastSession = viewDate !== null;

  return (
    <div style={{
      minHeight: "100vh", background: "#0a0a0a", color: "#f0f0f0",
      fontFamily: "'DM Mono', monospace", fontSize: "15px", paddingBottom: "90px",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Bebas+Neue&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 4px; } ::-webkit-scrollbar-thumb { background: #222; }
        input, textarea { box-sizing: border-box; }
        button { touch-action: manipulation; transition: transform 120ms ease-out; }
        button:active { transform: scale(0.97); }
        @keyframes nudge-up { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        .day-nudge { animation: nudge-up 1.8s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { button { transition: none; } .day-nudge { animation: none; } }
      `}</style>

      <RestTimer timer={timer} onSkip={timer.skip} onAdjust={handleAdjustTimer} />

      {showPicker && (
        <SessionPicker
          sessions={recent}
          activeDateKey={activeDateKey}
          todayDateKey={dateKey}
          loading={recent === null}
          error={recentError}
          onPick={pickSession}
          onClose={() => setShowPicker(false)}
        />
      )}

      {/* HEADER */}
      <div style={{ padding: "18px 18px 14px", borderBottom: "1px solid #1a1a1a" }}>
        {/* El wordmark cede tamaño al dato: a 38px no entraba junto al volumen
            en pantallas de 320px, y competía con las cifras que son el contenido. */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
          <div style={{ fontFamily: "'Bebas Neue'", fontSize: "26px", letterSpacing: "4px", lineHeight: 1, flexShrink: 0 }}>OVERLOAD</div>
          <div style={{ fontFamily: "'Bebas Neue'", fontSize: "28px", lineHeight: 1, color: stats.totalVol > 0 ? "#f0f0f0" : "#888" }}>
            {stats.totalVol > 0 ? `${stats.totalVol.toLocaleString()}kg` : "—"}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginTop: "2px" }}>
          {/* La fecha no se trunca: en una app de un solo usuario dice más que el
              nombre, y en 320px sólo entra uno de los dos. */}
          <div style={{ color: "#888", fontSize: "13px", letterSpacing: "1px", display: "flex", alignItems: "center", gap: "6px", minWidth: 0 }}>
            {/* Revisar o corregir una sesión anterior es navegar entre sesiones,
                no otra vista de la actual: por eso cuelga de la fecha y no de
                la fila de HOY / INFORME / OBJETIVOS. */}
            <button onClick={() => setShowPicker(true)}
              aria-haspopup="dialog"
              style={{
                background: "transparent", border: "none", cursor: "pointer",
                color: isPastSession ? "#eab308" : "#888",
                fontFamily: "'DM Mono'", fontSize: "13px", letterSpacing: "1px",
                minHeight: "44px", padding: "0 2px", flexShrink: 0,
              }}>
              {activeDateKey} ▾
            </button>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
            <span style={{ fontSize: "13px", color: sessionTimer.running ? "#22c55e" : "#888", letterSpacing: "0.5px" }}>
              {sessionTimer.running ? `⏱ ${sessionTimer.formatted}` : spanSeconds ? `⏱ ${formatSpan(spanSeconds)}` : "sin iniciar"}
            </span>
            {/* La cuenta va en un menú: el mail ocupaba media fila en cada
                pantalla y SALIR quedaba a un toque de la fecha. */}
            <div style={{ position: "relative" }}>
              <button onClick={() => setShowAccount(!showAccount)}
                aria-expanded={showAccount}
                aria-label="Cuenta"
                style={{
                  background: showAccount ? "#1a1a1a" : "transparent", border: "none", color: "#888",
                  fontFamily: "'DM Mono'", fontSize: "18px", cursor: "pointer",
                  minHeight: "44px", minWidth: "44px", borderRadius: "6px", padding: 0,
                }}>
                ⋯
              </button>
              {showAccount && (
                <>
                  <div onClick={() => setShowAccount(false)}
                    style={{ position: "fixed", inset: 0, zIndex: Z.picker - 1 }} />
                  <div style={{
                    position: "absolute", right: 0, top: "48px", zIndex: Z.picker, minWidth: "220px",
                    background: "#111", border: "1px solid #333", borderRadius: "10px", padding: "6px 14px",
                  }}>
                    <div style={{ fontSize: "12px", color: "#888", padding: "10px 0", borderBottom: "1px solid #1a1a1a", overflowWrap: "anywhere" }}>
                      {profile?.name && <div style={{ color: "#ccc", marginBottom: "2px" }}>{profile.name}</div>}
                      {user.email}
                    </div>
                    <button onClick={() => { setShowAccount(false); onSignOut(); }}
                      style={{
                        display: "block", width: "100%", minHeight: "48px", textAlign: "left",
                        background: "transparent", border: "none", color: "#fca5a5",
                        fontFamily: "'DM Mono'", fontSize: "14px", cursor: "pointer", padding: 0,
                      }}>
                      Cerrar sesión
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "#888", fontSize: "12px", letterSpacing: "2px" }}>PROGRESO</span>
            <span style={{ color: stats.pct === 100 ? "#22c55e" : "#ccc", fontSize: "13px" }}>
              {loading ? "…" : `${stats.doneSets}/${stats.totalSets} · ${stats.pct}%`}
            </span>
          </div>
          <div style={{ height: "5px", background: "#1a1a1a", borderRadius: "3px", overflow: "hidden" }}>
            <div style={{
              height: "100%", borderRadius: "3px",
              background: stats.pct === 100 ? "#22c55e" : "linear-gradient(90deg,#3b82f6,#22c55e)",
              width: "100%",
              transform: `scaleX(${stats.pct / 100})`,
              transformOrigin: "left center",
              transition: "transform 0.4s ease-out",
            }} />
          </div>
        </div>
      </div>

      {/* DAY SELECTOR */}
      <div style={{ padding: "8px 18px", display: "flex", gap: "8px", overflowX: "auto", borderBottom: "1px solid #1a1a1a" }}>
        {DAYS.map(d => (
          <button key={d.key}
            onClick={() => { setActiveDay(d.key); setViewDate(null); setAutoSelected(false); setView("session"); }}
            style={{
              padding: "0 14px", minHeight: "44px", borderRadius: "6px", border: "1px solid",
              borderColor: activeDay === d.key ? "#f0f0f0" : "#1e1e1e",
              background: activeDay === d.key ? "#f0f0f0" : "transparent",
              color: activeDay === d.key ? "#0a0a0a" : "#ccc",
              fontFamily: "'DM Mono'", fontSize: "13px", letterSpacing: "1px",
              cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0,
            }}
            aria-current={activeDay === d.key ? "true" : undefined}>
            {d.label}
          </button>
        ))}
      </div>

      {/* Editar una sesión vieja sin que se note llevaría a cargar el
          entrenamiento de hoy sobre la fecha equivocada. */}
      {isPastSession && (
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          gap: "12px", padding: "0 18px", background: "#111",
          borderBottom: "1px solid #1a1a1a",
        }}>
          <span style={{ color: "#eab308", fontSize: "12px", letterSpacing: "1px" }}>
            EDITANDO UNA SESIÓN ANTERIOR
          </span>
          <button onClick={() => { setViewDate(null); setAutoSelected(false); }}
            style={{
              background: "transparent", border: "none", color: "#eab308",
              fontFamily: "'DM Mono'", fontSize: "12px", letterSpacing: "1px",
              cursor: "pointer", minHeight: "44px", padding: "0 2px",
            }}>
            VOLVER A HOY →
          </button>
        </div>
      )}

      {/* DAY TITLE */}
      <div style={{ padding: "14px 18px 8px", display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap" }}>
        <span style={{ fontFamily: "'DM Mono', monospace", fontWeight: 500, fontSize: "22px", letterSpacing: "2px" }}>{dayInfo?.full}</span>
        <span style={{ color: "#888", fontSize: "13px", letterSpacing: "1px" }}>
          {(routine?.[activeDay]?.foco || dayInfo?.focus || "").toUpperCase()}
        </span>
        {/* Abrir en una sesión que no es la del calendario sin decir por qué
            sería confuso: el sistema dice en qué estado está. */}
        {autoSelected && activeDay !== getTodayDayKey() && (
          <span style={{ color: "#888", fontSize: "12px", letterSpacing: "1px" }}>· TE TOCA ESTA</span>
        )}
      </div>

      {/* VIEW TABS — fila propia: compartiendo línea con el título del día se
          superponían a 393px, el ancho de teléfono más común. */}
      <div style={{ padding: "0 18px", display: "flex", borderBottom: "1px solid #1a1a1a" }}>
        {["session", "report", "targets"].map(v => (
          <button key={v}
            onClick={() => { if (v === "report") buildReport(); else setView(v); }}
            style={{
              flex: 1, minHeight: "44px", background: "transparent", border: "none",
              fontFamily: "'DM Mono'", fontSize: "13px", letterSpacing: "1px",
              textTransform: "uppercase", cursor: "pointer",
              color: view === v ? "#f0f0f0" : "#888",
              boxShadow: view === v ? "inset 0 -2px 0 #f0f0f0" : "none",
            }}
            aria-current={view === v ? "page" : undefined}>
            {v === "session" ? "HOY" : v === "report" ? "INFORME" : "OBJETIVOS"}
          </button>
        ))}
      </div>

      {/* CONTENT */}
      <div style={{ padding: "8px 18px" }}>
        {!activeDay ? (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <div className="day-nudge" style={{ color: "#444", fontSize: "20px", marginBottom: "10px" }}>↑</div>
            <div style={{ color: "#555", letterSpacing: "2px", fontSize: "14px" }}>SELECCIONÁ UN DÍA</div>
          </div>
        ) : loading ? (
          <div style={{ textAlign: "center", padding: "60px", color: "#555", letterSpacing: "3px", fontSize: "14px" }}>CARGANDO...</div>
        ) : view === "session" ? (
          <>

            {sortedExercises(session?.exercises, activeDay).map(([name, data]) => {
              const slot = findRoutineEntry(routine?.[activeDay], name, data.variantOf);
              return (
              // Con el descanso en pantalla (arriba a la derecha) la tarjeta queda
              // más abajo al saltar a ella, para que no le tape el encabezado.
              <div key={name} data-exercise={name} style={{ scrollMarginTop: timer.active ? "132px" : "12px" }}>
              <ExerciseCard
                name={name}
                type={data.type || "isolation"}
                data={data}
                load={data.load ?? slot?.variant?.carga}
                variants={slot?.options}
                baseName={slot?.entry.nombre ?? data.variantOf}
                canSaveVariant={!!slot}
                // Siempre disponible: un ejercicio sin alternativas en la
                // rutina (o agregado a mano) también se puede cambiar.
                onSwitchVariant={(v, opts) => switchExercise(name, v, slot?.entry.nombre ?? data.variantOf ?? name, opts)}
                lastData={lastDataFor(name)}
                target={targets?.[name]}
                // Reenvía las opciones: descartarlas hacía pasar el
                // autocompletado por una edición del usuario y se guardaba.
                onUpdate={(updated, opts) => updateExercise(name, updated, opts)}
                onPatch={fn => patchExercise(name, fn)}
                onNotify={notify}
                isActive={name === activeExercise}
                onDelete={() => deleteExercise(name)}
                onStartRest={handleStartRest}
                loadHistory={loadHistory}
                best={bests[name]}
                stagnation={stagnations[name]}
              />
              </div>
              );
            })}

            {/* Al final: se escriben al terminar, y arriba empujaban el primer
                ejercicio hacia abajo en cada sesión. */}
            <textarea
              // El placeholder largo se partía en dos líneas y quedaba cortado
              // dentro del alto de una fila.
              placeholder="Notas de la sesión (cómo te sentiste, cambios…)"
              value={sessionNotes}
              onChange={e => {
                const value = e.target.value;
                setSessionNotes(value);
                setSession(prev => ({ ...prev, sessionNotes: value }));
              }}
              rows={2}
              style={{
                width: "100%", marginBottom: "12px", background: "#0f0f0f",
                border: "1px solid #1a1a1a", color: "#ccc", padding: "12px 14px",
                borderRadius: "8px", fontFamily: "'DM Mono'", fontSize: "16px",
                minHeight: "44px", resize: "none", outline: "none",
              }}
            />

            {showAddExercise ? (
              <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: "12px", padding: "16px", marginBottom: "10px" }}>
                <input
                  placeholder="Nombre del ejercicio"
                  value={newExName}
                  onChange={e => setNewExName(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && addExercise()}
                  autoFocus
                  style={{ ...inputBase, width: "100%", marginBottom: "10px" }}
                />
                <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                  {["compound", "isolation"].map(t => (
                    <button key={t}
                      onClick={() => setNewExType(t)}
                      style={{
                        flex: 1, padding: "12px 8px", border: "1px solid",
                        borderColor: newExType === t ? "#f0f0f0" : "#333",
                        background: newExType === t ? "#f0f0f0" : "transparent",
                        color: newExType === t ? "#0a0a0a" : "#ccc",
                        fontFamily: "'DM Mono'", fontSize: "12px", borderRadius: "6px", cursor: "pointer",
                        letterSpacing: "1px",
                      }}>
                      {t === "compound" ? "COMPUESTO (90s)" : "AISLAMIENTO (60s)"}
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button onClick={addExercise} style={{ ...actionBtn, flex: 1, background: "#f0f0f0", color: "#0a0a0a" }}>AGREGAR</button>
                  <button onClick={() => setShowAddExercise(false)} style={{ ...actionBtn, padding: "12px 16px", border: "1px solid #333", color: "#ccc" }}>✕</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowAddExercise(true)}
                style={{ background: "transparent", border: "1px dashed #1e1e1e", color: "#888", borderRadius: "8px", padding: "16px", width: "100%", marginBottom: "10px", fontFamily: "'DM Mono'", fontSize: "14px", letterSpacing: "1px", cursor: "pointer" }}>
                + AGREGAR EJERCICIO
              </button>
            )}

            <button
              onClick={sessionTimer.running ? sessionTimer.stopSession : sessionTimer.startSession}
              style={{
                ...actionBtn, width: "100%", marginBottom: "10px",
                border: `1px solid ${sessionTimer.running ? "#7f1d1d" : "#222"}`,
                background: sessionTimer.running ? "#1a0a0a" : "#1a1a1a",
                color: sessionTimer.running ? "#fca5a5" : "#ccc",
                padding: "16px",
              }}>
              {sessionTimer.running ? `■ FINALIZAR SESIÓN · ${sessionTimer.formatted}` : "▶ INICIAR SESIÓN"}
            </button>
          </>
        ) : view === "report" ? (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <span style={{ fontSize: "13px", color: "#ccc", letterSpacing: "1px" }}>INFORME</span>
              <button onClick={copyReport}
                style={{ ...actionBtn, background: copied ? "#22c55e" : "#f0f0f0", color: "#0a0a0a", minHeight: "44px", padding: "0 22px" }}>
                {copied ? "✓ COPIADO" : "COPIAR"}
              </button>
            </div>
            <ReportSummary
              summary={reportSummary({ session, lastSession, bests, stagnations })}
              duration={sessionTimer.running ? sessionTimer.formatted : spanSeconds ? formatSpan(spanSeconds) : null}
            />
            <pre style={{
              background: "#0f0f0f", border: "1px solid #1e1e1e", borderRadius: "8px",
              padding: "16px", fontSize: "13px", color: "#ccc", whiteSpace: "pre-wrap",
              lineHeight: "1.7", overflowX: "auto",
            }}>
              {reportText}
            </pre>
          </div>
        ) : (
          <ObjetivosTab
            session={session}
            targets={targets}
            activeDay={activeDay}
            weekKey={getWeekKey()}
            routine={routine}
            onRoutineChange={handleRoutineChange}
            onTargetChange={handleTargetChange}
            onTargetRemove={handleTargetRemove}
            onTargetsMerge={handleTargetsMerge}
          />
        )}
      </div>

      {toast && view === "session" && (
        <div key={toast.id} role="status" aria-live="polite" style={{
          position: "fixed", left: "12px", right: "12px", zIndex: Z.toast,
          bottom: "calc(60px + env(safe-area-inset-bottom, 0px))",
          maxWidth: "560px", margin: "0 auto",
          background: "#1a1a1a", border: "1px solid #333", borderRadius: "10px",
          padding: "4px 4px 4px 14px", display: "flex", alignItems: "center", gap: "10px",
          fontFamily: "'DM Mono'", fontSize: "13px", color: "#f0f0f0",
        }}>
          <span style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>{toast.text}</span>
          {toast.undo && (
            <button onClick={() => { toast.undo(); setToast(null); }}
              style={{
                minHeight: "44px", padding: "0 14px", border: "none", borderRadius: "8px",
                background: "transparent", color: "#3b82f6", fontFamily: "'DM Mono'",
                fontSize: "13px", letterSpacing: "1px", cursor: "pointer", flexShrink: 0,
              }}>
              DESHACER
            </button>
          )}
        </div>
      )}

      {/* Barra de estado. Con la sesión sin arrancar explica la escala — es el
          onboarding de las escalas RIR/fatiga. Apenas hay una serie registrada
          la escala ya se aprendió, y el espacio pasa al estado real de la sesión. */}
      {view === "session" && (
        <div style={{
          position: "fixed", bottom: 0, left: 0, right: 0, zIndex: Z.statusBar,
          padding: "10px 18px calc(10px + env(safe-area-inset-bottom, 0px))",
          background: "#0a0a0a", borderTop: "1px solid #1a1a1a",
          display: "flex", justifyContent: "space-between", alignItems: "center",
          gap: "12px", flexWrap: "wrap",
        }}>
          {stats.doneSets === 0 ? (
            <span style={{ fontSize: "12px", color: "#888", letterSpacing: "0.5px" }}>
              RIR 0=FALLO · 4+=FÁCIL &nbsp;·&nbsp; FATIGA 1=FRESCO · 5=LÍMITE
            </span>
          ) : nextUp ? (
            // Qué sigue, a un toque: lleva la pantalla a esa tarjeta.
            <button onClick={() => scrollToExercise(nextUp.name)}
              style={{
                flex: 1, minWidth: 0, minHeight: "44px", display: "flex", alignItems: "center", gap: "10px",
                background: "transparent", border: "none", padding: 0, cursor: "pointer", textAlign: "left",
                fontFamily: "'DM Mono'", color: "#f0f0f0",
              }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: "10px", color: "#888", letterSpacing: "1.5px" }}>SIGUIENTE</span>
                <span style={{ display: "block", fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {nextUp.name} · serie {nextUp.setNo}/{nextUp.total}
                </span>
              </span>
              <span style={{ fontSize: "12px", color: "#888", flexShrink: 0 }}>{stats.pct}% ↓</span>
            </button>
          ) : (
            <>
              <span style={{ fontSize: "12px", color: "#888", letterSpacing: "0.5px" }}>
                {stats.doneSets}/{stats.totalSets} series · {stats.totalVol.toLocaleString()}kg
              </span>
              <span style={{
                fontSize: "12px", letterSpacing: "0.5px",
                color: stats.pct === 100 ? "#22c55e" : "#888",
              }}>
                {stats.pct === 100 ? "✓ COMPLETO" : `${stats.pct}%`}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const inputBase = {
  background: "#0f0f0f", border: "1px solid #1e1e1e", color: "#ccc",
  padding: "12px 14px", borderRadius: "8px", fontFamily: "'DM Mono'",
  fontSize: "14px", outline: "none",
};

const actionBtn = {
  border: "none", borderRadius: "8px", padding: "12px 18px",
  fontFamily: "'DM Mono'", fontSize: "13px", letterSpacing: "1px",
  cursor: "pointer", background: "transparent",
};

// Resumen del informe: lo que importa de la sesión, antes del texto largo.
function ReportSummary({ summary, duration }) {
  const { volume, deltaPct, doneSets, totalSets, records, stagnated, toFailure } = summary;
  const tile = (label, value, color = "#f0f0f0", sub) => (
    <div style={{ background: "#111", border: "1px solid #1e1e1e", borderRadius: "8px", padding: "10px 12px", minWidth: 0 }}>
      <div style={{ fontSize: "10px", color: "#888", letterSpacing: "1.5px" }}>{label}</div>
      <div style={{ fontFamily: "'Bebas Neue'", fontSize: "26px", lineHeight: 1.1, color }}>{value}</div>
      {sub && <div style={{ fontSize: "11px", color: "#888" }}>{sub}</div>}
    </div>
  );
  const list = (icon, color, title, names) => names.length > 0 && (
    <div style={{ fontSize: "13px", lineHeight: 1.6, marginBottom: "6px" }}>
      <span style={{ color }}>{icon} {title}:</span>{" "}
      <span style={{ color: "#ccc" }}>{names.join(", ")}</span>
    </div>
  );
  return (
    <div style={{ marginBottom: "14px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", marginBottom: "10px" }}>
        {tile("VOLUMEN", `${volume.toLocaleString()}kg`, "#f0f0f0",
          deltaPct == null ? "sin sesión anterior" : `${deltaPct > 0 ? "+" : ""}${deltaPct}% vs anterior`)}
        {tile("SERIES", `${doneSets}/${totalSets}`, doneSets === totalSets && totalSets > 0 ? "#22c55e" : "#f0f0f0")}
        {tile("DURACIÓN", duration || "—")}
      </div>
      {list("★", "#22c55e", records.length === 1 ? "Récord" : "Récords", records)}
      {list("⚠", "#eab308", "Estancados", stagnated)}
      {list("⚠", "#fca5a5", "Al fallo (RIR 0)", toFailure)}
    </div>
  );
}
