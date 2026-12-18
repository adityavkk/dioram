import type {
  EvaluatedEdgeState,
  EvaluatedFrame,
  EvaluatedNodeState,
  EvaluatedToken,
  MeterTableSpec,
  NodeWidgetSpec,
  SceneSpec,
  StepSpec,
} from '../ir/types';
import { applyEase, clamp, lerp } from '../primitives/geometry';

export interface StepTiming {
  index: number;
  step: StepSpec;
  startT: number;
  endT: number;
  durationMs: number;
}

export interface TimelineSchedule {
  totalMs: number;
  steps: StepTiming[];
}

export function compileSchedule(spec: SceneSpec): TimelineSchedule {
  const steps = spec.steps ?? [];
  if (steps.length === 0) {
    return { totalMs: 1000, steps: [] };
  }
  const durations = steps.map((s) => Math.max(200, s.duration ?? 2200));
  const totalMs = durations.reduce((a, b) => a + b, 0);
  let cursor = 0;
  const timed: StepTiming[] = steps.map((step, index) => {
    const durationMs = durations[index]!;
    const startT = cursor / totalMs;
    cursor += durationMs;
    const endT = index === steps.length - 1 ? 1 : cursor / totalMs;
    return { index, step, startT, endT, durationMs };
  });
  return { totalMs, steps: timed };
}

function cloneWidget(w: NodeWidgetSpec | undefined): NodeWidgetSpec | undefined {
  if (!w) return undefined;
  return { ...w };
}

function applyWidgetPatch(
  base: NodeWidgetSpec | undefined,
  patch: NonNullable<StepSpec['widgets']>[string],
  localT: number,
  committed: boolean,
): NodeWidgetSpec | undefined {
  if (!base) return undefined;
  const u = committed ? 1 : clamp(localT, 0, 1);

  if (base.kind === 'slots') {
    return {
      ...base,
      filled: patch.filled !== undefined ? clamp(Math.round(patch.filled), 0, base.capacity) : base.filled,
      tone: patch.tone ?? base.tone,
    };
  }
  if (base.kind === 'timer') {
    let progress = base.progress;
    if (patch.progress !== undefined) {
      progress = Array.isArray(patch.progress)
        ? lerp(patch.progress[0], patch.progress[1], u)
        : patch.progress;
    }
    let label = patch.label ?? base.label;
    if (patch.countdown) {
      const [fromVal, toVal, unit = 's'] = patch.countdown;
      const cur = lerp(fromVal, toVal, u);
      const rounded = Math.max(0, Math.ceil(cur));
      label = `${rounded}${unit}`;
    }
    return {
      ...base,
      status: patch.status ?? base.status,
      label,
      progress: clamp(progress, 0, 1),
      tone: patch.tone ?? base.tone,
    };
  }
  if (base.kind === 'logCells') {
    return {
      ...base,
      filled: patch.filled !== undefined ? clamp(Math.round(patch.filled), 0, base.count) : base.filled,
      cursor: patch.cursor !== undefined ? clamp(Math.round(patch.cursor), 0, base.count) : base.cursor,
    };
  }
  if (base.kind === 'status') {
    return {
      ...base,
      variant: patch.variant ?? base.variant,
      label: patch.label ?? base.label,
    };
  }
  if (base.kind === 'counter') {
    return {
      ...base,
      label: patch.label ?? base.label,
      value: patch.value ?? base.value,
    };
  }
  return base;
}

/**
 * Pure deterministic evaluator: given a SceneSpec and normalized t ∈ [0, 1],
 * returns the exact state of every node, edge, widget, meter row, narrative caption, and token.
 */
export function evaluateScene(spec: SceneSpec, normalizedT: number): EvaluatedFrame {
  const t = clamp(normalizedT, 0, 1);
  const schedule = compileSchedule(spec);

  // Initialize base states from spec defaults (graph nodes + sequence participants)
  const nodes: Record<string, EvaluatedNodeState> = {};
  for (const n of spec.nodes ?? []) {
    nodes[n.id] = {
      tone: n.tone ?? 'neutral',
      state: n.state ?? 'idle',
      sublabel: n.sublabel,
      widget: cloneWidget(n.widget),
    };
  }
  for (const p of spec.layout.sequence?.participants ?? []) {
    nodes[p.id] = {
      tone: p.tone ?? 'neutral',
      state: 'idle',
      sublabel: p.sublabel,
    };
  }

  const edges: Record<string, EvaluatedEdgeState> = {};
  for (const e of spec.edges ?? []) {
    edges[e.id] = {
      tone: e.tone ?? 'neutral',
      state: e.state ?? 'idle',
      dashed: Boolean(e.dashed),
    };
  }
  for (const m of spec.layout.sequence?.messages ?? []) {
    edges[m.id] = {
      tone: m.tone ?? 'neutral',
      state: 'idle',
      dashed: Boolean(m.dashed || m.kind === 'reply'),
    };
  }

  let table: MeterTableSpec | undefined = spec.layout.table
    ? {
        ...spec.layout.table,
        rows: spec.layout.table.rows.map((r) => ({ ...r })),
      }
    : undefined;

  if (schedule.steps.length === 0) {
    return {
      t,
      stepIndex: 0,
      stepCount: 0,
      stepLocalT: 1,
      stepId: 'static',
      narrative: spec.subtitle ?? '',
      nodes,
      edges,
      tokens: [],
      table,
    };
  }

  // Locate active step
  let active = schedule.steps[schedule.steps.length - 1]!;
  for (const st of schedule.steps) {
    if (t <= st.endT || st === active) {
      active = st;
      break;
    }
  }

  const span = Math.max(0.0001, active.endT - active.startT);
  const localT = clamp((t - active.startT) / span, 0, 1);

  // Fold persistent widget & meter state from earlier completed steps
  for (let i = 0; i < active.index; i++) {
    const prevStep = schedule.steps[i]!.step;
    if (prevStep.widgets) {
      for (const [nid, patch] of Object.entries(prevStep.widgets)) {
        const cur = nodes[nid];
        if (cur) cur.widget = applyWidgetPatch(cur.widget, patch, 1, true);
      }
    }
    if (prevStep.meters && table) {
      for (const row of table.rows) {
        const m = prevStep.meters[row.id];
        if (!m) continue;
        row.value = Array.isArray(m.value) ? m.value[1] : m.value;
        if (m.tone) row.tone = m.tone;
      }
    }
  }

  // Apply active step overrides
  const step = active.step;
  if (step.nodes) {
    for (const [nid, override] of Object.entries(step.nodes)) {
      const cur = nodes[nid];
      if (!cur) continue;
      if (override.tone !== undefined) cur.tone = override.tone;
      if (override.state !== undefined) cur.state = override.state;
      if (override.sublabel !== undefined) cur.sublabel = override.sublabel;
    }
  }

  if (step.edges) {
    for (const [eid, override] of Object.entries(step.edges)) {
      const cur = edges[eid];
      if (!cur) continue;
      if (override.tone !== undefined) cur.tone = override.tone;
      if (override.state !== undefined) cur.state = override.state;
      if (override.dashed !== undefined) cur.dashed = override.dashed;
    }
  }

  if (step.widgets) {
    for (const [nid, patch] of Object.entries(step.widgets)) {
      const cur = nodes[nid];
      if (cur) cur.widget = applyWidgetPatch(cur.widget, patch, localT, false);
    }
  }

  if (step.meters && table) {
    for (const row of table.rows) {
      const m = step.meters[row.id];
      if (!m) continue;
      row.value = Array.isArray(m.value)
        ? lerp(m.value[0], m.value[1], applyEase(localT, 'easeInOut'))
        : m.value;
      if (m.tone) row.tone = m.tone;
    }
  }

  // Evaluate active flows -> tokens
  const tokens: EvaluatedToken[] = [];
  for (let i = 0; i < (step.flows ?? []).length; i++) {
    const f = step.flows![i]!;
    const fStart = f.start ?? 0;
    const fEnd = f.end ?? 1;
    if (localT < fStart || localT > fEnd) continue;

    const rawProgress = clamp((localT - fStart) / Math.max(0.0001, fEnd - fStart), 0, 1);
    const eased = applyEase(rawProgress, f.ease ?? 'easeInOut');
    const dir = f.direction ?? 'forward';
    const directed = dir === 'reverse' ? 1 - eased : eased;

    // Slight opacity feathering only at the very outer ends of the hidden pad
    const fadeEdge = 0.04;
    let opacity = 1;
    if (rawProgress < fadeEdge) opacity = rawProgress / fadeEdge;
    else if (rawProgress > 1 - fadeEdge) opacity = (1 - rawProgress) / fadeEdge;

    tokens.push({
      key: `tok:${step.id}:${i}:${f.edge}`,
      edgeId: f.edge,
      token: f.token,
      label: f.label,
      mono: f.mono,
      tone: f.tone ?? 'neutral',
      u: directed,
      direction: dir,
      opacity: clamp(opacity, 0, 1),
    });
  }

  return {
    t,
    stepIndex: active.index,
    stepCount: schedule.steps.length,
    stepLocalT: localT,
    stepId: step.id,
    narrative: step.narrative,
    nodes,
    edges,
    tokens,
    table,
    activeRow: step.activeRow,
    settled: false,
  };
}

/**
 * Computes the canonical settled frame (for static/print/SSR/reduced-motion).
 */
export function evaluateSettled(spec: SceneSpec): EvaluatedFrame {
  const schedule = compileSchedule(spec);
  if (schedule.steps.length === 0) return { ...evaluateScene(spec, 1), settled: true };
  const idx = clamp(spec.settledStep ?? schedule.steps.length - 1, 0, schedule.steps.length - 1);
  const st = schedule.steps[idx]!;
  const frac = clamp(spec.settledProgress ?? 0.55, 0, 1);
  const t = lerp(st.startT, st.endT, frac);
  // Settled frame shows the complete sequence diagram (activeRow undefined = no dimmed future rows)
  return { ...evaluateScene(spec, t), activeRow: undefined, settled: true };
}

/**
 * Maps a step index to its normalized timeline position (defaulting just inside the step start).
 */
export function stepStartT(spec: SceneSpec, stepIndex: number, localFrac = 0.001): number {
  const schedule = compileSchedule(spec);
  if (schedule.steps.length === 0) return 0;
  const idx = clamp(stepIndex, 0, schedule.steps.length - 1);
  const st = schedule.steps[idx]!;
  return clamp(lerp(st.startT, st.endT, clamp(localFrac, 0.001, 0.999)), 0, 1);
}
