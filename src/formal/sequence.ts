import type {
  FlowSpec,
  SceneSpec,
  SequenceActivationSpec,
  SequenceFragmentSpec,
  SequenceMessageSpec,
  SequenceParticipantSpec,
  StepSpec,
  Tone,
  TourStop,
} from '../ir/types';

export interface SequencePhaseDef {
  id: string;
  /** Message IDs firing in this narrative beat (sequentially or in parallel if sharing a row). */
  messages: string[];
  narrative: string;
  duration?: number;
  tone?: Tone;
}

export interface SequenceDiagramDef {
  id: string;
  title: string;
  subtitle?: string;
  hint?: string;
  participants: SequenceParticipantSpec[];
  messages: SequenceMessageSpec[];
  fragments?: SequenceFragmentSpec[];
  activations?: SequenceActivationSpec[];
  /** Optional grouped causal phases; if omitted, each message row becomes one step automatically. */
  phases?: SequencePhaseDef[];
  rowHeight?: number;
  colGap?: number;
  width?: number;
  tour?: TourStop[];
}

/**
 * Formal UML/MSC Sequence Diagram compiler -> standard composable SceneSpec.
 * Supports lifelines, activation bars, combined fragments (alt/opt/loop/par/critical),
 * self-calls, parallel rows, drill-down composite participants, and progressive causal steps.
 */
export function sequenceDiagram(def: SequenceDiagramDef): SceneSpec {
  // Resolve message row numbers
  const msgById = new Map<string, { msg: SequenceMessageSpec; row: number }>();
  let nextRow = 0;
  for (const m of def.messages) {
    const row = m.row !== undefined ? m.row : nextRow;
    msgById.set(m.id, { msg: m, row });
    nextRow = Math.max(nextRow, row + 1);
  }

  // Build default phases grouped by row if caller didn't supply explicit phases
  const phases: SequencePhaseDef[] =
    def.phases ??
    (() => {
      const byRow = new Map<number, SequenceMessageSpec[]>();
      for (const m of def.messages) {
        const r = msgById.get(m.id)!.row;
        if (!byRow.has(r)) byRow.set(r, []);
        byRow.get(r)!.push(m);
      }
      return [...byRow.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([r, list]) => ({
          id: `row-${r}`,
          messages: list.map((m) => m.id),
          narrative: list.map((m) => `${m.from} → ${m.to}: ${m.label}`).join('; '),
          duration: 2100,
        }));
    })();

  const steps: StepSpec[] = phases.map((phase) => {
    const resolved = phase.messages
      .map((id) => msgById.get(id))
      .filter((x): x is { msg: SequenceMessageSpec; row: number } => Boolean(x));

    const maxRow = resolved.length ? Math.max(...resolved.map((x) => x.row)) : 0;
    const nodeStates: NonNullable<StepSpec['nodes']> = {};
    const edgeStates: NonNullable<StepSpec['edges']> = {};
    const flows: FlowSpec[] = [];

    // Partition flows cleanly: messages on the same row fire in parallel; sequential rows stagger
    const distinctRows = [...new Set(resolved.map((x) => x.row))].sort((a, b) => a - b);
    const slice = 0.9 / Math.max(1, distinctRows.length);

    for (const { msg, row } of resolved) {
      const tone = phase.tone ?? msg.tone ?? 'accent';
      const isFault = tone === 'alert';
      nodeStates[msg.from] = { tone, state: isFault ? 'fault' : 'active' };
      nodeStates[msg.to] = { tone, state: isFault ? 'fault' : 'active' };
      edgeStates[msg.id] = { tone, state: isFault ? 'fault' : 'active' };

      const slotIdx = distinctRows.indexOf(row);
      const start = 0.05 + slotIdx * slice;
      const end = Math.min(0.97, start + slice * 0.92);

      flows.push({
        edge: msg.id,
        token: msg.payload ? 'pill' : 'pulse',
        label: msg.payload,
        mono: msg.mono,
        tone,
        start,
        end,
      });
    }

    return {
      id: phase.id,
      duration: phase.duration ?? 2300,
      narrative: phase.narrative,
      activeRow: maxRow,
      nodes: nodeStates,
      edges: edgeStates,
      flows,
    };
  });

  return {
    id: def.id,
    title: def.title,
    subtitle: def.subtitle,
    hint: def.hint,
    layout: {
      kind: 'sequence',
      width: def.width,
      sequence: {
        participants: def.participants,
        messages: def.messages,
        fragments: def.fragments,
        activations: def.activations,
        rowHeight: def.rowHeight,
        colGap: def.colGap,
      },
    },
    steps,
    tour: def.tour,
    settledStep: Math.max(0, steps.length - 1),
    settledProgress: 0.55,
  };
}
