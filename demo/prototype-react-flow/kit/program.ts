import type { SceneDef } from "../../../src/core/scene";
export type { Frame, Params, Step, ParamDef } from "../../../src/core/scene";

// Renderer-neutral author input. The existing runner still uses SceneDef;
// the private playback adapter supplies its legacy SVG fields.
export type SceneProgram<S> = Omit<SceneDef<S>, "width" | "height" | "render">;
export const defineScene = <S>(program: SceneProgram<S>): SceneProgram<S> => program;
