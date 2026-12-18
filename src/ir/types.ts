/**
 * Canonical Dioram Scene Intermediate Representation (IR).
 * Purely JSON-serializable, layout-decoupled, time-deterministic, and recursively composable.
 * Supports flow graphs, formal UML/MSC sequence diagrams, Harel statecharts, and guided clicker tours.
 */

export type Tone = 'neutral' | 'muted' | 'accent' | 'alert' | 'series3' | 'series4';

export type ElementState = 'idle' | 'active' | 'dim' | 'fault';

export type NodeKind =
  | 'box'
  | 'composite'
  | 'diamond'
  | 'agent'
  | 'person'
  | 'system'
  | 'doc'
  | 'sandbox'
  | 'log'
  | 'state'
  | 'initial'
  | 'final';

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export type BoundaryAnchor =
  | 'in:left'
  | 'in:right'
  | 'in:top'
  | 'in:bottom'
  | 'out:left'
  | 'out:right'
  | 'out:top'
  | 'out:bottom';

export type EdgeKind = 'directed' | 'bidirectional' | 'undirected' | 'loop';

export type EdgeRoute = 'straight' | 'ortho' | 'curve' | 'arc' | 'loop';

export type CrowKind = 'one' | 'many' | 'zmany' | 'zone';

export type TokenKind = 'pulse' | 'pill';

export type StageMode = 'play' | 'paused' | 'static';

export type ControlsMode = 'ring' | 'bar' | 'none';

export type LayoutKind = 'row' | 'column' | 'branch' | 'grid' | 'table' | 'sequence' | 'manual';

export interface SlotsWidgetSpec {
  kind: 'slots';
  capacity: number;
  filled: number;
  tone?: Tone;
}

export interface TimerWidgetSpec {
  kind: 'timer';
  status: string;
  label: string;
  progress: number; // 0..1
  tone?: Tone;
}

export interface LogCellsWidgetSpec {
  kind: 'logCells';
  count: number;
  filled: number;
  cursor?: number; // index where acked cursor sits (0..count)
}

export interface StatusWidgetSpec {
  kind: 'status';
  variant: 'ok' | 'no';
  label: string;
}

export interface CounterWidgetSpec {
  kind: 'counter';
  label: string;
  value: string | number;
}

export type NodeWidgetSpec =
  | SlotsWidgetSpec
  | TimerWidgetSpec
  | LogCellsWidgetSpec
  | StatusWidgetSpec
  | CounterWidgetSpec;

export interface MeterRowSpec {
  id: string;
  label: string;
  value: number;
  max: number;
  unit?: string;
  threshold?: number;
  tone?: Tone;
}

export interface MeterTableSpec {
  title?: string;
  columns: [string, string];
  rows: MeterRowSpec[];
}

// ── Formal Sequence Diagram IR ────────────────────────────────────────────────

export type SequenceFragmentKind = 'alt' | 'opt' | 'loop' | 'par' | 'critical';

export interface SequenceParticipantSpec {
  id: string;
  label: string;
  sublabel?: string;
  kind?: 'box' | 'composite' | 'person' | 'agent' | 'system' | 'log';
  tone?: Tone;
  /** Optional nested scene (e.g., a Harel Statechart or internal pipeline) opened on click! */
  subgraph?: SceneSpec;
}

export interface SequenceMessageSpec {
  id: string;
  from: string;
  to: string;
  label: string;
  /** Optional traveling pill label (defaults to square pulse if omitted). */
  payload?: string;
  mono?: boolean;
  kind?: 'sync' | 'async' | 'reply' | 'self';
  dashed?: boolean;
  tone?: Tone;
  /** Optional explicit row index (0-based). Messages sharing a row execute in parallel. */
  row?: number;
  /** Optional quiet side note rendered in the right margin on this row. */
  note?: string;
}

export interface SequenceFragmentSpec {
  id: string;
  kind: SequenceFragmentKind;
  label: string;
  /** Inclusive 0-based message row span. */
  fromRow: number;
  toRow: number;
  /** Optional row index where an 'else' dashed divider appears (for 'alt'). */
  elseRow?: number;
  elseLabel?: string;
  /** Subset of participants enclosed (defaults to all participants). */
  participants?: string[];
}

export interface SequenceActivationSpec {
  participant: string;
  fromRow: number;
  toRow: number;
  tone?: Tone;
}

export interface SequenceSpec {
  participants: SequenceParticipantSpec[];
  messages: SequenceMessageSpec[];
  fragments?: SequenceFragmentSpec[];
  activations?: SequenceActivationSpec[];
  rowHeight?: number;
  colGap?: number;
}

// ── Guided Clicker Tour ───────────────────────────────────────────────────────

export interface TourStop {
  /** Hierarchy path of composite node IDs ([] = root, ['router'] = level 1, ['router', 'rules'] = level 2). */
  path: string[];
  /** Optional step index within the target scope. */
  step?: number;
  /** Normalized progress within the step when paused/locked by clicker (default 0.55). */
  progress?: number;
  /** Whether the local timeline should keep playing at this tour stop (default true). */
  play?: boolean;
  /** Optional narrative override for this tour stop. */
  narrative?: string;
}

// ── Core Graph IR ─────────────────────────────────────────────────────────────

export interface NodeSpec {
  id: string;
  label: string;
  sublabel?: string;
  kind?: NodeKind;
  tone?: Tone;
  state?: ElementState;
  /** Solid or outlined hex for 'agent' kind. */
  variant?: 'solid' | 'outline';
  /** Internal Harel state actions shown under a divider hairline (e.g. 'entry / start timer'). */
  actions?: string[];
  /** Embedded live widget rendered inside the node. */
  widget?: NodeWidgetSpec;
  /** Optional explicit size override in SVG units. */
  w?: number;
  h?: number;
  /** Explicit coordinates (used in 'manual' layout or to pin inside auto layouts). */
  x?: number;
  y?: number;
  /** Grid placement [col, row] (0-indexed) used in 'grid' layout. */
  at?: [number, number];
  /** Grid column/row span [colSpan, rowSpan]. */
  span?: [number, number];
  /** Branch placement hint in 'branch' layout: rank (column/row) & lane offset. */
  rank?: number;
  lane?: number;
  /** Nested child scene. Automatically promotes node to double-bordered clickable 'composite'. */
  subgraph?: SceneSpec;
}

export interface EdgeSpec {
  id: string;
  from: string; // Node ID or BoundaryAnchor (e.g. 'in:left')
  to: string; // Node ID or BoundaryAnchor (e.g. 'out:right')
  fromPort?: PortSide;
  toPort?: PortSide;
  label?: string;
  /** Optional guard expression rendered quietly in brackets (e.g. 'count < 3') for statecharts. */
  guard?: string;
  /** Optional transition action rendered in Go Mono (e.g. 'reset()') for statecharts. */
  action?: string;
  labelSide?: 'above' | 'below' | 'right' | 'left';
  kind?: EdgeKind;
  route?: EdgeRoute;
  /** Signed perpendicular bow in SVG units for 'arc' edges (separates bidirectional state transitions). */
  bow?: number;
  tone?: Tone;
  state?: ElementState;
  dashed?: boolean;
  /** For 'loop' edges: which side of the node the arch mounts on. */
  loopSide?: 'top' | 'bottom' | 'right' | 'left';
  /** Optional ER crow's-foot cardinality ends. */
  crowFrom?: CrowKind;
  crowTo?: CrowKind;
}

export interface ZoneSpec {
  id: string;
  label?: string;
  members: string[];
  variant?: 'dashed' | 'solid' | 'wall' | 'muted' | 'superstate';
  pad?: number;
}

export interface LayoutSpec {
  kind: LayoutKind;
  /** Primary axis direction for 'branch' layout ('TB' | 'LR', default 'TB'). */
  dir?: 'LR' | 'TB';
  /** Horizontal gap between nodes in SVG units. */
  gapX?: number;
  /** Vertical gap between nodes in SVG units. */
  gapY?: number;
  /** Number of columns for 'grid' layout. */
  cols?: number;
  /** Equalize sibling heights in 'row' or widths in 'column' (default true). */
  equalize?: boolean;
  /** Explicit viewBox width hint for wide layouts / tables. */
  width?: number;
  /** Standalone meter table specification when layout.kind === 'table'. */
  table?: MeterTableSpec;
  /** Formal sequence diagram specification when layout.kind === 'sequence'. */
  sequence?: SequenceSpec;
}

export interface FlowSpec {
  edge: string;
  token: TokenKind;
  label?: string;
  mono?: boolean;
  direction?: 'forward' | 'reverse';
  /** Local step start/end window [0..1] (defaults [0, 1]). */
  start?: number;
  end?: number;
  tone?: Tone;
  /** Easing curve name (default 'easeInOut'). */
  ease?: 'linear' | 'easeInOut' | 'easeOut';
}

export interface WidgetPatch {
  filled?: number;
  progress?: number | [number, number];
  status?: string;
  label?: string;
  /** Countdown numeric interpolation [fromSec, toSec] formatted with unit (e.g. "3s"). */
  countdown?: [number, number, string?];
  cursor?: number;
  variant?: 'ok' | 'no';
  value?: string | number;
  tone?: Tone;
}

export interface MeterRowPatch {
  value: number | [number, number];
  tone?: Tone;
}

export interface StepSpec {
  id: string;
  /** Duration in milliseconds (default 2000). */
  duration?: number;
  /** Live narrative subtitle shown beneath the diagram title/breadcrumb. */
  narrative: string;
  /** Token motions active during this step. */
  flows?: FlowSpec[];
  /** Per-node tone/state overrides active during this step. */
  nodes?: Record<string, { tone?: Tone; state?: ElementState; sublabel?: string }>;
  /** Per-edge tone/state overrides active during this step. */
  edges?: Record<string, { tone?: Tone; state?: ElementState; dashed?: boolean }>;
  /** Per-node widget state/animation tracks active during this step. */
  widgets?: Record<string, WidgetPatch>;
  /** Per-row meter table targets when layout.kind === 'table'. */
  meters?: Record<string, MeterRowPatch>;
  /** For sequence diagrams: active causal row horizon (rows > activeRow dim quietly during playback). */
  activeRow?: number;
}

export interface SceneSpec {
  id: string;
  title: string;
  subtitle?: string;
  layout: LayoutSpec;
  nodes?: NodeSpec[];
  edges?: EdgeSpec[];
  zones?: ZoneSpec[];
  steps?: StepSpec[];
  /** Optional guided clicker camera tour (zoom in, step, zoom out with Next/Prev clicker buttons). */
  tour?: TourStop[];
  /** Index of the settled frame for static/print/reduced-motion (defaults to last step). */
  settledStep?: number;
  /** Normalized progress within settledStep for static rendering (default 1). */
  settledProgress?: number;
  /** Optional hint shown under interactive composite diagrams. */
  hint?: string;
}

// ── Evaluated Runtime Types ───────────────────────────────────────────────────

export interface EvaluatedToken {
  key: string;
  edgeId: string;
  token: TokenKind;
  label?: string;
  mono?: boolean;
  tone: Tone;
  /** Normalized position along the edge; may extend slightly outside [0, 1] for border clipping. */
  u: number;
  direction: 'forward' | 'reverse';
  opacity: number;
}

export interface EvaluatedNodeState {
  tone: Tone;
  state: ElementState;
  sublabel?: string;
  widget?: NodeWidgetSpec;
}

export interface EvaluatedEdgeState {
  tone: Tone;
  state: ElementState;
  dashed: boolean;
}

export interface EvaluatedFrame {
  t: number; // global normalized 0..1
  stepIndex: number;
  stepCount: number;
  stepLocalT: number; // 0..1 within active step
  stepId: string;
  narrative: string;
  nodes: Record<string, EvaluatedNodeState>;
  edges: Record<string, EvaluatedEdgeState>;
  tokens: EvaluatedToken[];
  table?: MeterTableSpec;
  /** Sequence diagram active causal row horizon (undefined = all rows settled/visible). */
  activeRow?: number;
  settled?: boolean;
}

export interface ValidationIssue {
  level: 'error' | 'warning';
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}
