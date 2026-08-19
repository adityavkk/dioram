/**
 * dioram — staged SVG diagrams.
 *
 * Two halves that only meet at `mount`:
 *   1. a primitive kit that renders tone-and-state, never colour;
 *   2. a scene engine that folds steps into states and resolves a clock.
 *
 * Import the stylesheets once per app:
 *   import "dioram/tokens.css";
 *   import "dioram/styles.css";
 */

export { h, g, render, type VNode, type Props, type Child } from "./core/h";
export * from "./core/geom";
export {
  SceneRunner,
  defineScene,
  type SceneDef,
  type Step,
  type Frame,
  type ParamDef,
  type Params,
} from "./core/scene";
export { mount, type Stage, type StageOptions } from "./core/stage";
export {
  applyTheme,
  clearTheme,
  briefsTheme,
  slateTheme,
  themes,
  type Theme,
  type ThemeOverrides,
  type ThemeName,
} from "./core/theme";
export * from "./primitives";
