import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SceneRunner } from "../../../src/core/scene";
import type { Frame, Params, ParamDef, SceneProgram } from "./program";
import { EMPTY_MOTION, type DiagramMotion } from "./motion";

interface Source<T> { subscribe: (listener: () => void) => () => void; getSnapshot: () => T }
export interface PlaybackView { frame: Frame<unknown>; motion: DiagramMotion; steps: string[]; verdict: string | null }
type Commands = Pick<SceneRunner<unknown>, "toggle" | "pause" | "play" | "next" | "prev" | "end" | "seekStep" | "seekProgress" | "stepCount" | "duration">;
interface SharedStore extends Source<PlaybackView> { runner: Commands; setParams: (params: Params) => void; parameters: ParamDef[] }
export interface PlaybackProps { children: ReactNode; initialParams?: Params; initialProgress?: number }
const Shared = createContext<SharedStore | null>(null);
const noopSubscribe = () => () => {};

// Cache the selected result per snapshot, including freshly allocated arrays or
// objects. A getSnapshot call must not allocate again during the same render.
function useSelection<S, T>(source: Source<S> | null, selector: (snapshot: S) => T, fallback: T): T {
  const getSelection = useMemo(() => {
    let ready = false;
    let previous: S;
    let selected: T;
    return () => {
      if (!source) return fallback;
      const next = source.getSnapshot();
      if (!ready || !Object.is(next, previous)) {
        previous = next; selected = selector(next); ready = true;
      }
      return selected;
    };
  }, [source, selector, fallback]);
  return useSyncExternalStore(source?.subscribe ?? noopSubscribe, getSelection, () => fallback);
}
export const usePlayback = () => useContext(Shared);
export function usePlaybackValue<T>(selector: (view: PlaybackView) => T, fallback: T): T {
  return useSelection(usePlayback(), selector, fallback);
}

export function createPlayback<S>(program: SceneProgram<S>, { project = () => EMPTY_MOTION }: { project?: (frame: Frame<S>) => DiagramMotion } = {}) {
  const Typed = createContext<Source<Frame<S>> | null>(null);
  function makeStore(params: Params, progress: number) {
    const runner = new SceneRunner({ ...program, width: 1, height: 1, render: () => [] });
    const parameters = program.params ?? [];
    const listeners = new Set<() => void>();
    let batching = false;
    function validate(values: Params) {
      for (const [id, value] of Object.entries(values)) {
        const parameter = parameters.find((p) => p.id === id);
        if (!parameter || !Number.isFinite(value) || value < parameter.min || value > parameter.max) throw new Error(`Invalid scene parameter: ${id}`);
        const step = parameter.step ?? 1;
        if (Math.abs((value - parameter.min) / step - Math.round((value - parameter.min) / step)) > 1e-8) throw new Error(`Invalid parameter step: ${id}`);
      }
    }
    validate(params);
    for (const [id, value] of Object.entries(params)) runner.setParam(id, value);
    runner.seekProgress(Number.isFinite(progress) ? progress : 1);
    let snapshot = runner.frame();
    let paramKey = JSON.stringify(snapshot.params);
    let steps = program.steps(snapshot.params).map((step) => step.label);
    let view: PlaybackView = { frame: snapshot, motion: project(snapshot), steps, verdict: program.verdict?.(snapshot) ?? null };
    function update(next: Frame<S>) {
      snapshot = next;
      const nextKey = JSON.stringify(next.params);
      if (nextKey !== paramKey) { paramKey = nextKey; steps = program.steps(next.params).map((step) => step.label); }
      view = { frame: next, motion: project(next), steps, verdict: program.verdict?.(next) ?? null };
      listeners.forEach((listener) => listener());
    }
    const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
    const shared: SharedStore = {
      runner, parameters, subscribe, getSnapshot: () => view,
      setParams(values) {
        validate(values); runner.pause(); batching = true;
        try { for (const [id, value] of Object.entries(values)) runner.setParam(id, value); }
        finally { batching = false; update(runner.frame()); }
      },
    };
    return { shared, typed: { subscribe, getSnapshot: () => snapshot }, runner,
      connect: () => runner.subscribe((frame) => { if (!batching) update(frame); }),
    };
  }
  function Playback({ children, initialParams = {}, initialProgress = 1 }: PlaybackProps) {
    // Initial values apply on mount. Change parameters through the shared
    // controls; key/remount the provider when opening a different document.
    const initial = useMemo(() => ({ params: initialParams, progress: initialProgress }), []);
    const store = useMemo(() => makeStore(initial.params, initial.progress), [initial]);
    useEffect(() => {
      const disconnect = store.connect();
      const stopWhenHidden = () => { if (document.hidden) store.runner.pause(); };
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      const stopForMotion = () => { if (motion.matches) store.runner.pause(); };
      document.addEventListener("visibilitychange", stopWhenHidden);
      motion.addEventListener("change", stopForMotion);
      return () => {
        disconnect(); store.runner.destroy();
        document.removeEventListener("visibilitychange", stopWhenHidden);
        motion.removeEventListener("change", stopForMotion);
      };
    }, [store]);
    return <Shared.Provider value={store.shared}><Typed.Provider value={store.typed}>{children}</Typed.Provider></Shared.Provider>;
  }
  function useSceneValue<T>(selector: (frame: Frame<S>) => T, fallback: T): T {
    return useSelection(useContext(Typed), selector, fallback);
  }
  return { Playback, useSceneValue, program };
}
