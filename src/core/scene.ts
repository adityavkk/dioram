/**
 * The scene engine.
 *
 * MODEL
 * A scene is a fold, not an animation script. You give an initial state and an
 * ordered list of steps, each of which *transforms* that state. The runner
 * folds them once into an array of concrete states — `states[i]` is the state
 * that holds for the whole of step `i`. Playback then becomes pure lookup:
 * a clock picks `(index, t)` and rendering is `render(states[index], t)`.
 *
 * That determinism is the point. Scrubbing, stepping backwards, restarting and
 * changing a parameter mid-flight are all the same operation — recompute or
 * re-index, never replay. Nothing accumulates, so nothing drifts.
 *
 * WHAT ANIMATES WHAT
 *   - Discrete change (a node becomes `visited`) is a state change between
 *     steps. CSS transitions on the primitives do the easing, for free.
 *   - Continuous motion (a packet crossing a wire) reads `t`, the 0..1 progress
 *     within the current step, and computes a position.
 */

import type { Child } from "./h";

export interface Step<S> {
  /** Shown in the transport bar; also the step's a11y announcement. */
  label: string;
  /** Milliseconds this step occupies. Defaults to the scene's `stepDuration`. */
  duration?: number;
  /** Transform applied at the start of this step. Must be pure. */
  enter?: (state: S) => S;
}

export interface ParamDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  /** Render the current value, e.g. `(v) => `${v} replicas``. */
  format?: (value: number) => string;
  /** Render as a checkbox rather than a slider. */
  kind?: "range" | "toggle";
}

export type Params = Record<string, number>;

export interface Frame<S> {
  state: S;
  /** Progress within the current step, 0..1. */
  t: number;
  index: number;
  label: string;
  params: Params;
  /** Progress across the whole scene, 0..1. */
  progress: number;
  /** True while the clock is running. */
  playing: boolean;
}

export interface SceneDef<S> {
  id: string;
  title: string;
  /** One line under the figure. */
  caption?: string;
  /** The figure's `aria-label`. Describe what the animation shows. */
  description: string;
  width: number;
  height: number;
  params?: ParamDef[];
  stepDuration?: number;
  loop?: boolean;
  init: (params: Params) => S;
  steps: (params: Params) => Step<S>[];
  render: (frame: Frame<S>) => Child[];
  /**
   * The one-line claim for the current frame, shown under the figure.
   *
   * A diagram that moves is easy to watch and hard to conclude from, so each
   * frame gets to state its own claim in words. Returning
   * null leaves the strip empty rather than collapsing it, so the figure does
   * not reflow mid-scene.
   */
  verdict?: (frame: Frame<S>) => string | null;
}

export type Listener<S> = (frame: Frame<S>) => void;

export class SceneRunner<S> {
  readonly def: SceneDef<S>;
  private params: Params;
  private states: S[] = [];
  private stepList: Step<S>[] = [];
  private starts: number[] = [];
  private total = 0;
  private clock = 0;
  private playing = false;
  private raf = 0;
  private last = 0;
  private listeners = new Set<Listener<S>>();

  constructor(def: SceneDef<S>) {
    this.def = def;
    this.params = Object.fromEntries((def.params ?? []).map((p) => [p.id, p.value]));
    this.rebuild();
  }

  /** Fold the steps into concrete states and precompute the timeline. */
  private rebuild(): void {
    const steps = this.def.steps(this.params);
    const fallback = this.def.stepDuration ?? 900;
    let state = this.def.init(this.params);
    const states: S[] = [];
    const starts: number[] = [];
    let elapsed = 0;
    for (const step of steps) {
      state = step.enter ? step.enter(state) : state;
      states.push(state);
      starts.push(elapsed);
      elapsed += step.duration ?? fallback;
    }
    this.stepList = steps;
    this.states = states;
    this.starts = starts;
    this.total = Math.max(elapsed, 1);
    this.clock = Math.min(this.clock, this.total);
  }

  get stepCount(): number {
    return this.stepList.length;
  }

  get duration(): number {
    return this.total;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** Resolve the clock to a renderable frame. */
  frame(): Frame<S> {
    const fallback = this.def.stepDuration ?? 900;
    let index = 0;
    for (let i = 0; i < this.starts.length; i += 1) {
      if (this.clock >= (this.starts[i] ?? 0)) index = i;
      else break;
    }
    const start = this.starts[index] ?? 0;
    const dur = this.stepList[index]?.duration ?? fallback;
    const raw = dur <= 0 ? 1 : (this.clock - start) / dur;
    const state = this.states[index] as S;
    return {
      state,
      t: raw < 0 ? 0 : raw > 1 ? 1 : raw,
      index,
      label: this.stepList[index]?.label ?? "",
      params: { ...this.params },
      progress: this.clock / this.total,
      playing: this.playing,
    };
  }

  subscribe(fn: Listener<S>): () => void {
    this.listeners.add(fn);
    fn(this.frame());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const frame = this.frame();
    for (const fn of this.listeners) fn(frame);
  }

  play(): void {
    if (this.playing) return;
    if (this.clock >= this.total) this.clock = 0;
    this.playing = true;
    this.last = performance.now();
    const tick = (now: number): void => {
      if (!this.playing) return;
      const dt = Math.min(now - this.last, 64); // clamp: tab-switch must not skip a scene
      this.last = now;
      this.clock += dt;
      if (this.clock >= this.total) {
        if (this.def.loop) this.clock = 0;
        else {
          this.clock = this.total;
          this.playing = false;
        }
      }
      this.emit();
      if (this.playing) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    this.emit();
  }

  pause(): void {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.emit();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  /** Jump to the start of a step. */
  seekStep(index: number): void {
    this.pause();
    const clamped = Math.max(0, Math.min(index, this.stepList.length - 1));
    this.clock = this.starts[clamped] ?? 0;
    this.emit();
  }

  /** Seek by overall progress, 0..1. */
  seekProgress(p: number): void {
    this.clock = Math.max(0, Math.min(p, 1)) * this.total;
    this.emit();
  }

  next(): void {
    this.seekStep(this.frame().index + 1);
  }

  prev(): void {
    const { index, t } = this.frame();
    // Mid-step, "previous" means back to this step's own start.
    this.seekStep(t > 0.05 ? index : index - 1);
  }

  restart(): void {
    this.clock = 0;
    this.emit();
  }

  /** Jump to the final state without playing through. */
  end(): void {
    this.pause();
    this.clock = this.total;
    this.emit();
  }

  setParam(id: string, value: number): void {
    if (this.params[id] === value) return;
    this.params = { ...this.params, [id]: value };
    this.clock = 0;
    this.rebuild();
    this.emit();
  }

  getParams(): Params {
    return { ...this.params };
  }

  destroy(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.listeners.clear();
  }
}

/** Identity helper so scene definitions get inference without a cast. */
export const defineScene = <S>(def: SceneDef<S>): SceneDef<S> => def;
