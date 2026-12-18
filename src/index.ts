// Canonical IR & Validation
export type {
  BoundaryAnchor,
  ControlsMode,
  CounterWidgetSpec,
  CrowKind,
  EdgeKind,
  EdgeRoute,
  EdgeSpec,
  ElementState,
  EvaluatedEdgeState,
  EvaluatedFrame,
  EvaluatedNodeState,
  EvaluatedToken,
  FlowSpec,
  LayoutKind,
  LayoutSpec,
  LogCellsWidgetSpec,
  MeterRowPatch,
  MeterRowSpec,
  MeterTableSpec,
  NodeKind,
  NodeSpec,
  NodeWidgetSpec,
  PortSide,
  SceneSpec,
  SequenceActivationSpec,
  SequenceFragmentKind,
  SequenceFragmentSpec,
  SequenceMessageSpec,
  SequenceParticipantSpec,
  SequenceSpec,
  SlotsWidgetSpec,
  StageMode,
  StatusWidgetSpec,
  StepSpec,
  TimerWidgetSpec,
  TokenKind,
  Tone,
  TourStop,
  ValidationIssue,
  ValidationResult,
  WidgetPatch,
  ZoneSpec,
} from './ir/types';
export { isBoundaryAnchor, validateScene } from './ir/validate';
export { buildSceneJsonSchema } from './ir/schema';

// Geometry & VDOM Primitives
export {
  applyEase,
  arcPath,
  arrowHeadPoints,
  clamp,
  crowFootPath,
  curvePath,
  dist,
  easeInOut,
  easeOut,
  headedPath,
  hexPoints,
  lerp,
  orthoPath,
  r1,
  rng,
  selfLoopPath,
  straightPath,
  type Point,
  type RoutePath,
} from './primitives/geometry';
export { monoWidth, pillWidth, serifWidth } from './primitives/measure';
export { patchSVG, renderToString, svgEl, type VAttrValue, type VChild, type VNode } from './primitives/vdom';
export { renderSceneSVG, type RenderCallbacks } from './primitives/renderer';

// Layout Solver
export {
  layoutScene,
  type EdgeLayout,
  type NodeLayout,
  type Rect,
  type SceneLayout,
  type SequenceActivationLayout,
  type SequenceFragmentLayout,
  type SequenceLayoutData,
  type SequenceLifelineLayout,
  type ZoneLayout,
} from './layout/solver';

// Deterministic Timeline & Hierarchy
export {
  compileSchedule,
  evaluateScene,
  evaluateSettled,
  stepStartT,
  type StepTiming,
  type TimelineSchedule,
} from './timeline/evaluate';
export { SceneClock, type ClockOptions } from './timeline/clock';
export { ScopeStack, type ScopeEntry } from './hierarchy/stack';

// Authoring: Fluent Builder, Formal Compilers & Composable Archetypes
export { scene, SceneBuilder } from './builder/scene';
export { sequenceDiagram, type SequenceDiagramDef, type SequencePhaseDef } from './formal/sequence';
export {
  statechart,
  type StatechartDef,
  type StateDef,
  type StateTraceStep,
  type SuperstateDef,
  type TransitionDef,
} from './formal/statechart';
export {
  ARCHETYPES,
  cacheBranch,
  circuitBreaker,
  connectionStatechart,
  drilldownSystem,
  durableLog,
  enforcementLayers,
  entityModel,
  loadMeters,
  processStrip,
  queueWorker,
  requestResponse,
  retryLoop,
  twoPhaseCommit,
  waitingTimeout,
  type ArchetypeName,
} from './archetypes/index';

// Runtime & Themes
export { mountDioram, type MountOptions, type StageController, type StageState } from './runtime/mount';
export { renderStaticSVG, type StaticRenderOptions } from './runtime/static';
export { getDioramTheme, setDioramTheme, type DioramTheme } from './tokens/theme';
