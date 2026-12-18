import type {
  EdgeSpec,
  NodeSpec,
  NodeWidgetSpec,
  PortSide,
  SceneSpec,
  StepSpec,
  Tone,
  TourStop,
  WidgetPatch,
  ZoneSpec,
} from '../ir/types';

export interface StateDef {
  id: string;
  label: string;
  sublabel?: string;
  /** Formal Harel internal behaviors (e.g. 'entry / start timer', 'exit / release lock'). */
  actions?: string[];
  /** Optional live embedded widget (e.g. cooldown timer bar). */
  widget?: NodeWidgetSpec;
  tone?: Tone;
  /** Optional compound superstate ID that encloses this atomic state inline. */
  parent?: string;
  /** Optional drill-down child SceneSpec (promotes state to double-bordered composite superstate). */
  subgraph?: SceneSpec;
  /** Optional grid/branch placement hints. */
  at?: [number, number];
  rank?: number;
  lane?: number;
  w?: number;
  h?: number;
}

export interface SuperstateDef {
  id: string;
  label: string;
  members: string[];
  pad?: number;
}

export interface TransitionDef {
  id: string;
  from: string;
  to: string;
  event: string;
  guard?: string;
  action?: string;
  tone?: Tone;
  /** Optional perpendicular bow override (auto-computed for bidirectional pairs). */
  bow?: number;
  fromPort?: PortSide;
  toPort?: PortSide;
  loopSide?: 'top' | 'bottom' | 'right' | 'left';
}

export interface StateTraceStep {
  id: string;
  /** State currently occupied (or target state entered after transition fires). */
  state: string;
  /** Transition ID firing during this step (optional for initial entry). */
  transition?: string;
  /** Optional token pill label overriding the default pulse on the firing transition. */
  payload?: string;
  narrative: string;
  duration?: number;
  tone?: Tone;
  widgets?: Record<string, WidgetPatch>;
}

export interface StatechartDef {
  id: string;
  title: string;
  subtitle?: string;
  hint?: string;
  /** ID of the initial state (automatically receives a ● initial pseudostate entry arrow). */
  initial: string;
  /** Optional list of states that transition to a ◉ final state pseudostate. */
  finalFrom?: Array<{ from: string; event: string; guard?: string; action?: string; id?: string }>;
  /** Layout mode: 'row' (default for 3-state machines) or 'grid' or 'branch'. */
  layout?: 'row' | 'grid' | 'branch';
  cols?: number;
  gapX?: number;
  gapY?: number;
  states: StateDef[];
  superstates?: SuperstateDef[];
  transitions: TransitionDef[];
  trace: StateTraceStep[];
  tour?: TourStop[];
}

/**
 * Formal Harel Statechart compiler -> standard composable SceneSpec.
 * Automatically adds ● initial pseudostate, optional ◉ final state, internal entry/exit actions,
 * inline compound superstates, double-bordered drill-down superstates, non-overlapping bowed
 * bidirectional transition arcs, and deterministic execution trace playback.
 */
export function statechart(def: StatechartDef): SceneSpec {
  const layoutKind = def.layout ?? 'row';
  const nodes: NodeSpec[] = [];
  const edges: EdgeSpec[] = [];

  const initNodeId = '__init__';
  const initialState = def.states.find((s) => s.id === def.initial);

  // Place ● initial pseudostate cleanly to the left of the initial state
  nodes.push({
    id: initNodeId,
    label: '',
    kind: 'initial',
    at: initialState?.at ? [Math.max(0, initialState.at[0] - 1), initialState.at[1]] : undefined,
    rank: initialState?.rank !== undefined ? Math.max(0, initialState.rank - 1) : 0,
    lane: initialState?.lane ?? 0,
  });

  // Shift states slightly if grid column 0 is occupied by initial state
  const needGridShift = layoutKind === 'grid' && initialState?.at && initialState.at[0] === 0;
  const needRankShift = layoutKind === 'branch' && initialState?.rank === 0;

  for (const s of def.states) {
    nodes.push({
      id: s.id,
      label: s.label,
      sublabel: s.sublabel,
      kind: s.subgraph ? 'composite' : 'state',
      actions: s.actions,
      widget: s.widget,
      tone: s.tone,
      subgraph: s.subgraph,
      at: s.at ? [s.at[0] + (needGridShift ? 1 : 0), s.at[1]] : undefined,
      rank: s.rank !== undefined ? s.rank + (needRankShift ? 1 : 0) : undefined,
      lane: s.lane,
      w: s.w,
      h: s.h,
    });
  }

  // Initial entry transition ● -> initial state
  edges.push({
    id: '__init_edge__',
    from: initNodeId,
    to: def.initial,
    kind: 'directed',
    route: 'straight',
  });

  // Optional ◉ final pseudostate
  const hasFinal = Boolean(def.finalFrom?.length);
  const finalNodeId = '__final__';
  if (hasFinal) {
    const lastState = def.states[def.states.length - 1];
    nodes.push({
      id: finalNodeId,
      label: '',
      kind: 'final',
      at: lastState?.at ? [lastState.at[0] + (needGridShift ? 2 : 1), lastState.at[1]] : undefined,
      rank: lastState?.rank !== undefined ? lastState.rank + (needRankShift ? 2 : 1) : undefined,
      lane: lastState?.lane ?? 0,
    });
    def.finalFrom!.forEach((f, idx) => {
      edges.push({
        id: f.id ?? `__final_edge_${idx}`,
        from: f.from,
        to: finalNodeId,
        label: f.event,
        guard: f.guard,
        action: f.action,
        kind: 'directed',
        route: 'straight',
      });
    });
  }

  // Detect bidirectional transition pairs (A -> B and B -> A) so they bow cleanly apart!
  const pairSet = new Set(def.transitions.filter((t) => t.from !== t.to).map((t) => `${t.from}->${t.to}`));

  for (const tr of def.transitions) {
    const isSelf = tr.from === tr.to;
    if (isSelf) {
      edges.push({
        id: tr.id,
        from: tr.from,
        to: tr.to,
        label: tr.event,
        guard: tr.guard,
        action: tr.action,
        kind: 'loop',
        route: 'loop',
        loopSide: tr.loopSide ?? 'top',
        tone: tr.tone,
      });
      continue;
    }

    const hasReverse = pairSet.has(`${tr.to}->${tr.from}`);
    const bow = tr.bow !== undefined ? tr.bow : hasReverse ? 34 : undefined;
    edges.push({
      id: tr.id,
      from: tr.from,
      to: tr.to,
      label: tr.event,
      guard: tr.guard,
      action: tr.action,
      kind: 'directed',
      route: bow !== undefined ? 'arc' : 'straight',
      bow,
      fromPort: tr.fromPort,
      toPort: tr.toPort,
      tone: tr.tone,
    });
  }

  // Compound Harel superstates -> 'superstate' zones
  const zones: ZoneSpec[] = (def.superstates ?? []).map((sup) => ({
    id: sup.id,
    label: sup.label,
    members: sup.members,
    variant: 'superstate',
    pad: sup.pad ?? 28,
  }));

  // Also auto-group states specifying `parent` if not already in superstates
  const explicitZoneIds = new Set(zones.map((z) => z.id));
  const byParent = new Map<string, string[]>();
  for (const s of def.states) {
    if (s.parent && !explicitZoneIds.has(s.parent)) {
      if (!byParent.has(s.parent)) byParent.set(s.parent, []);
      byParent.get(s.parent)!.push(s.id);
    }
  }
  for (const [pid, members] of byParent) {
    zones.push({ id: pid, label: pid, members, variant: 'superstate', pad: 28 });
  }

  // Compile deterministic execution trace into StepSpecs
  const allStateIds = def.states.map((s) => s.id);
  const steps: StepSpec[] = def.trace.map((step) => {
    const tone = step.tone ?? 'accent';
    const isFault = tone === 'alert';
    const nodeOverrides: NonNullable<StepSpec['nodes']> = {};
    for (const sid of allStateIds) {
      if (sid === step.state) {
        nodeOverrides[sid] = { tone, state: isFault ? 'fault' : 'active' };
      } else {
        nodeOverrides[sid] = { state: 'idle' };
      }
    }

    const edgeOverrides: NonNullable<StepSpec['edges']> = {};
    const flows: NonNullable<StepSpec['flows']> = [];
    if (step.transition) {
      edgeOverrides[step.transition] = { tone, state: isFault ? 'fault' : 'active' };
      flows.push({
        edge: step.transition,
        token: step.payload ? 'pill' : 'pulse',
        label: step.payload,
        tone,
        start: 0.06,
        end: 0.92,
      });
    } else if (step.state === def.initial) {
      edgeOverrides['__init_edge__'] = { tone, state: 'active' };
      flows.push({
        edge: '__init_edge__',
        token: 'pulse',
        tone,
        start: 0.08,
        end: 0.88,
      });
    }

    return {
      id: step.id,
      duration: step.duration ?? 2400,
      narrative: step.narrative,
      nodes: nodeOverrides,
      edges: edgeOverrides,
      flows,
      widgets: step.widgets,
    };
  });

  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    hint: def.hint,
    layout: {
      kind: layoutKind,
      dir: layoutKind === 'branch' ? 'LR' : undefined,
      cols: def.cols ? def.cols + (needGridShift ? 1 : 0) : undefined,
      gapX: def.gapX ?? 118,
      gapY: def.gapY ?? 88,
      equalize: false,
    },
    nodes,
    edges,
    zones,
    steps,
    tour: def.tour,
    settledStep: Math.max(0, steps.length - 1),
    settledProgress: 0.52,
  };
}
