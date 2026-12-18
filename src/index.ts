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
  SlotsWidgetSpec,
  StageMode,
  StatusWidgetSpec,
  StepSpec,
  TimerWidgetSpec,
  TokenKind,
  Tone,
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

// Authoring: Fluent Builder & Composable Archetypes
export { scene, SceneBuilder } from './builder/scene';
export {
  ARCHETYPES,
  cacheBranch,
  drilldownSystem,
  durableLog,
  enforcementLayers,
  entityModel,
  loadMeters,
  processStrip,
  queueWorker,
  requestResponse,
  retryLoop,
  waitingTimeout,
  type ArchetypeName,
} from './archetypes/index';

// Runtime & Themes
export { mountDioram, type MountOptions, type StageController, type StageState } from './runtime/mount';
export { renderStaticSVG, type StaticRenderOptions } from './runtime/static';
export { getDioramTheme, setDioramTheme, type DioramTheme } from './tokens/theme';
