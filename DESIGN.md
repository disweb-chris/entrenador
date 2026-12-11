---
name: Ferrex
description: Progressive overload tracker for athletes who measure everything.
colors:
  canvas: "#0c0c0d"
  surface: "#161618"
  raised: "#1f1f22"
  raised-hi: "#2a2a2e"
  line: "#232326"
  ink: "#f2f2f2"
  ink-2: "#bdbdc2"
  muted: "#8a8a8f"
  faint: "#5c5c62"
  done: "#22c55e"
  on-done: "#08260f"
  target: "#3b82f6"
  danger: "#ef4444"
  danger-soft: "#fca5a5"
  danger-surface: "#2a1414"
  warning: "#eab308"
  rir-failure: "#ef4444"
  rir-objective: "#f97316"
  rir-ok: "#eab308"
  rir-light: "#22c55e"
  rir-easy: "#6b7280"
typography:
  text:
    fontFamily: "'DM Sans', system-ui, sans-serif"
    weights: [400, 500]
  numbers:
    fontFamily: "'DM Mono', monospace"
    weights: [400, 500]
rounded:
  card: "22px"
  control: "14px"
  pill: "999px"
  circle: "50%"
---

# Design System: Ferrex

The tokens live in `src/lib/theme.js` (`C` colors, `R` corners, `F` fonts). Components use them instead of hex literals.

## 1. Overview

**North star: "The Quiet Instrument."** Ferrex is used between sets, with tired hands and an elevated pulse. The interface stays calm and gets out of the way: dark, round, airy, and with color only when the data calls for it. It is still a precise tool (numbers in mono, large targets, no decoration), but it does not shout.

Since December 2026 this replaces the earlier "Competition Sheet" style (bordered boxes, uppercase with letter-spacing, Bebas Neue). Every screen uses it: HOY, Informe, Objetivos, the session picker, login, the loading screen and the progress chart.

**Key characteristics**
- Layers are separated by tone, not by borders: canvas → surface (cards) → raised (fields, panels, buttons inside a card).
- Rounded: three corner sizes and nothing more (22 / 14 / pill).
- One color at a time: gray for information; green only for a completed set; RIR colors only on the selected value or as a dot; red only for real alerts.
- DM Sans for text, DM Mono for numbers. Sentence case, no uppercase with letter-spacing.
- Touch first: every target ≥ 44 px, numbers ≥ 15 px (inputs 16 px so iOS doesn't zoom).

## 2. Colors

- **Canvas `#0c0c0d`**: app background.
- **Surface `#161618`**: cards and large blocks (session notes, report, summary).
- **Raised `#1f1f22`**: inputs, panels inside a card, secondary buttons, the RIR/fatigue track, the bottom bar.
- **Raised-hi `#2a2a2e`**: an element on top of raised (options in the swap panel, the toast, the timer border).
- **Ink `#f2f2f2` / Ink-2 `#bdbdc2` / Muted `#8a8a8f`**: primary text, secondary text, labels and support data. Muted gives 5:1 on surface. **Faint `#5c5c62`** is for decoration and placeholders only, never information.
- **Done `#22c55e`** with **on-done `#08260f`**: the completed-set check, "✓ Completo", records.
- **RIR**: 0 red, 1 orange, 2 yellow, 3 green, 4+ gray. Shown as a fill on the selected value and as an 8 px dot on compact sets and next to the average.
- **Danger**: the card border when RIR 0 repeats (`#7f1d1d`), "Cerrar sesión", the timer warning. **Warning**: stagnation, editing a past session.
- **Target `#3b82f6`**: used sparingly (links). The target in the card is now gray text.

**One-color rule.** If a row needs more than one saturated color, there's too much. The information goes in gray, and the color stays for the single thing that needs to stand out.

## 3. Typography

- **DM Sans** 400/500 for all text: exercise name 17/500, day title 26/500, body 14–15, labels 12–13 in muted.
- **DM Mono** for numbers: weight and reps (inputs and compact sets), volume, timer, percentages, summary tiles, the report text.
- **Sentence case** everywhere ("Siguiente", "Agregar ejercicio", "Saltear"). Short day labels in title case ("Lun").
- No Bebas Neue, no `letterSpacing` on labels, no `textTransform: uppercase`.

## 4. Shape and depth

- **Corners:** card 22 px; control (inputs, panels, menu, summary tiles) 14 px; pill (day selector, tabs, RIR/fatigue track, buttons, bottom bar, toast) 999 px; circle for the check and the ⋯ button.
- **No borders** for grouping or depth: tone only. Exceptions: the card's red border with repeated RIR 0, the timer border (raised-hi; red or green by state), a 1 px `line` separator inside menus, and the dashed "+ Agregar ejercicio".
- **No shadows.** What floats (bottom bar, toast, timer, menus) does so through position and tone.
- **Spacing:** cards with 18 px padding and 12 px between them; content with 14 px side margin.

## 5. Components

### Header
The Ferrex wordmark (SVG, 18 px tall: brasa F + hueso ERREX, see `src/components/Logo.jsx`) and the volume in DM Mono. Below that: date ▾ (opens the session picker), duration (green while the stopwatch runs) and ⋯ (account and sign out). A thin pill-shaped progress bar: ink-2 while in progress, green at 100%.

### Day selector and tabs
Days as a segmented pill control on surface: the active day is filled with ink and canvas text. Tabs (Hoy / Informe / Objetivos) as text, with the active one in ink, weight 500 and a 2 px underline.

### ExerciseCard
- Surface, 22 px, 18 px padding, no border.
- Header: name 17/500 with "· por lado / total" in muted. The data line is one line of muted text: "Objetivo 3 × 13 · 115 kg", RIR dot + average, volume in mono, "⇄ en lugar de X", and "⚠ RIR 0 repetido" in red.
- Buttons: "⇄ Cambiar" (only when there are alternatives) and ⋯, both raised and pill-shaped.
- Reference block (previous, suggestion, record, stagnation) on raised, 14 px.
- **Compact set**: green check plus "115 × 12" in mono, then the RIR dot and "RIR 1 · F3" in muted.
- **Open set**: check, weight and reps inputs (raised, 14 px, 48 px tall, mono 16), and a × in faint.
- **RIR / fatigue**: one raised pill-shaped track per scale. The selected value is filled with its color, at weight 500. Label to the left ("RIR", "Fat").
- **Folded card** (finished): a raised row with a ✓ in a circle, the summary in mono, and "Ver".
- "+ Serie" as a raised pill button. "+ Nota" and "▸ Progreso" as text.

### Check (done)
A 44 px circle. Empty: a 2 px `#3a3a3e` border. Done: green fill with an on-done check.

### RestTimer
A floating card at the top right, raised, 22 px, with a raised-hi border (red when ≤ 5 s, green when finished). A 72 px ring with the time in mono. "−15 s / +15 s" as raised-hi pills; "Saltear" as a primary pill (ink fill).

### Bottom bar
A floating raised pill with a 12 px margin. Before the first set: the RIR and fatigue legend. During the session: "Siguiente" + exercise · set, and the % in a circle (tapping it goes to that card). At the end: series · volume and "✓ Completo" in green.

### Toast (undo)
A raised-hi pill above the bottom bar, with the text and "Deshacer" in ink/500.

### Report
A summary on top (three surface tiles: volume with % vs the previous session, sets, duration; records, stagnated exercises and RIR 0 lists). Then the text for Claude in mono, on surface 22 px. "Copiar" as a primary pill.

### Routine editing (paste)

The routine lives in the user's data (`routines/{uid}`), not in code. The paste panel in the routine tab accepts a JSON where **the array order is the exercise order** — no explicit index field, which is the first thing to desynchronise when the JSON is edited by hand.

- Routine fields (`nombre`, `tipo`, `descanso`, `notas`, position) are permanent; a nested `objetivo` is routed to that week's targets instead
- Applying replaces the day in full. The preview lists additions in `#22c55e`, removals in `#eab308`, plus reordering and rest changes — replacing a day without seeing what goes would be too sharp an edge
- Changes take effect from that day's next session, and logged sets are never touched
- The older formats (flat target JSON, `Press: 3x8@80kg` line by line) still parse

### SessionPicker

Overlay for reviewing or correcting past sessions. It hangs off the date in the header, not off the Hoy / Informe / Objetivos row: moving between sessions is navigation, not another view of the current one.

- Backdrop `rgba(12,12,13,0.82)`, panel on surface with 22 px corners, `z-index: Z.picker`. Title "Sesiones anteriores" and a round ✕.
- Rows are 56 px tall with 14 px corners (raised when it is the open session): date in mono, focus in ink-2 (truncated), sets · volume in muted mono, and a green "Hoy" on today's.
- Only sessions with completed sets are listed — an empty session is not history.
- While a past session is open, the header date and a rounded band above the day title turn warning — "Editando una sesión anterior", with a way back. Editing yesterday without knowing it is the failure this prevents.

### Objetivos

- "Editar / Pegar" as a segmented pill on surface; the week key in muted mono.
- The targets list is one surface card; each exercise is a row with its name (alternatives indented and muted) and series × reps @ kg as raised 14 px number buttons. Separators are 1 px `line`.
- Paste mode: textarea on surface 22 px (raised-hi border on focus), preview on surface 14 px, "Aplicar (n)" as a primary pill.

### ProgressionChart

Max weight per session: one ink-2 line with a faint fill, points ringed in ink-2, the last value in mono. Mín / Máx / delta below in muted with the numbers in mono. Green stays for completion, not for charts.

### Login

The Ferrex wordmark (SVG, 220 px wide) with a one-line subtitle, a surface card with a segmented pill (Ingresar / Registrarse), raised 52 px inputs and a primary "Entrar" pill.

### Records

- Standing record renders in the reference block as `Récord: 82.5kg × 8 · 1RM 104kg` in muted
- Beating it swaps the line to `★ Récord: …` in green (`C.done`) with the previous mark for contrast
- Records are measured by estimated 1RM (Epley), never raw weight: 5×100 and 8×90 are not comparable by weight alone. The formula is not applied above 12 reps, where it overstates, nor at 1 rep, where the lift already is the max.
- With no prior mark nothing is announced: everything would be a record in week one and the signal would stop meaning anything.

### Stagnation

Sits under the record line in the reference block, in `#eab308`, and only when there is something to say: three or more sessions since the exercise last beat its own record.

- `⚠ 4 sesiones sin superar el récord, yendo al fallo` — stuck at RIR ≤ 1
- `⚠ 4 sesiones sin superar el récord, con RIR de sobra` — stuck with margin left
- Without RIR logged it states the fact and stops there

The two readings call for opposite responses, which is the whole point of separating them. The wording states what the numbers show and stops; prescribing the training is not the app's job.


## 6. Do's and Don'ts

### Do
- Use `C`, `R`, `F` from `lib/theme.js`. A loose hex literal means a missing token.
- Keep every touch target ≥ 44 px (check, RIR/fatigue, days, ⋯).
- Use DM Mono for every number shown or typed.
- Separate by tone and space before adding a border.
- Animate only `transform` and `opacity`; `scale(0.97)` on `:active`.

### Don't
- Don't use uppercase with letter-spacing, Bebas Neue, or `box-shadow`.
- Don't use more than one saturated color in the same row of information.
- Don't use corners outside 22 / 14 / pill / circle.
- Don't copy MyFitnessPal or Hevy: no badges, illustrations, colorful gradients, or motivational copy.
- Don't use `transition: all`.
