import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SceneRunner, type Frame } from "../../../src/core/scene";
import { checkoutScene, type CheckoutState } from "../checkout.scene";
import { MotionSwitch } from "./motion-preferences";

type Snapshot = Frame<CheckoutState>;
function makeStore() {
  const runner = new SceneRunner(checkoutScene);
  const params = new URLSearchParams(location.search);
  runner.setParam("declined", params.get("scenario") === "declined" ? 1 : 0);
  runner.setParam("slow", params.get("scenario") === "slow" ? 1 : 0);
  const at = Number(params.get("at") ?? 1);
  runner.seekProgress(Number.isFinite(at) ? at : 1);
  let snapshot = runner.frame();
  const listeners = new Set<() => void>();
  return {
    runner,
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    connect: () => runner.subscribe((next) => { snapshot = next; listeners.forEach((listener) => listener()); }),
  };
}
type Store = ReturnType<typeof makeStore>;
const Context = createContext<Store | null>(null);
const noopSubscribe = () => () => {};

export function Playback({ children }: { children: ReactNode }) {
  const store = useMemo(makeStore, [checkoutScene]);
  useEffect(() => {
    const disconnect = store.connect();
    const stopWhenHidden = () => { if (document.hidden) store.runner.pause(); };
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const stopForMotion = () => { if (motion.matches) store.runner.pause(); };
    document.addEventListener("visibilitychange", stopWhenHidden);
    motion.addEventListener("change", stopForMotion);
    return () => {
      disconnect();
      store.runner.destroy();
      document.removeEventListener("visibilitychange", stopWhenHidden);
      motion.removeEventListener("change", stopForMotion);
    };
  }, [store]);
  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function usePlayback() { return useContext(Context); }
// Keep selectors primitive or return an existing immutable reference. The scene
// snapshot is cached; only a component whose selected value changes rerenders.
export function useSceneValue<T>(selector: (frame: Snapshot) => T, fallback: T): T {
  const store = usePlayback();
  return useSyncExternalStore(store?.subscribe ?? noopSubscribe, () => store ? selector(store.getSnapshot()) : fallback);
}

export function QuickPlay() {
  const store = usePlayback();
  const playing = useSceneValue((f) => f.playing, false);
  const end = useSceneValue((f) => f.progress === 1, true);
  if (!store) return null;
  const label = playing ? "Pause" : end ? "Replay" : "Play";
  return <button className="quick-play" aria-label={`${label} animation`} onClick={() => store.runner.toggle()}>{label}</button>;
}

export function Transport() {
  const store = usePlayback();
  const playing = useSceneValue((f) => f.playing, false);
  const progress = useSceneValue((f) => f.progress, 0);
  const index = useSceneValue((f) => f.index, 0);
  const label = useSceneValue((f) => f.label, "Static diagram");
  const declined = useSceneValue((f) => f.params.declined === 1, false);
  const slow = useSceneValue((f) => f.params.slow === 1, false);
  if (!store) return null;
  return <section className="transport" aria-label="Playback">
    <div className="transport-actions">
      <button onClick={() => store.runner.toggle()}>{playing ? "Pause" : progress === 1 ? "Replay" : "Play"}</button>
      <button aria-label="Previous step" disabled={progress === 0} onClick={() => store.runner.prev()}>Back</button>
      <button aria-label="Next step" disabled={index === store.runner.stepCount - 1} onClick={() => store.runner.next()}>Next</button>
      <MotionSwitch />
      <label className="scenario">Scenario <select value={declined ? "declined" : slow ? "slow" : "approved"} onChange={(event) => {
        store.runner.pause(); store.runner.setParam("declined", Number(event.target.value === "declined"));
        store.runner.setParam("slow", Number(event.target.value === "slow")); store.runner.end();
      }}><option value="approved">Payment approved</option><option value="declined">Payment declined</option><option value="slow">Slow consumer</option></select></label>
    </div>
    <div className="seek"><label htmlFor="timeline">{index + 1} / {store.runner.stepCount}</label>
      <input id="timeline" aria-label="Timeline" type="range" min="0" max="1000" value={Math.round(progress * 1000)} onChange={(event) => {
        store.runner.pause(); store.runner.seekProgress(Number(event.target.value) / 1000);
      }} /><output>{Math.round(progress * 100)}%</output></div>
    <p aria-live="polite">{label}</p>
  </section>;
}

export function Verdict() {
  const verdict = useSceneValue((f) => f.state.verdict, "Static topology. No scene or clock is mounted.");
  return <p className="verdict" aria-live="polite"><span>Conclusion</span>{verdict}</p>;
}

export function StateReadout() {
  const state = useSceneValue((f) => f.state, null);
  const progress = useSceneValue((f) => Math.round(f.progress * 1000) / 1000, 0);
  const playing = useSceneValue((f) => f.playing, false);
  const stepProgress = useSceneValue((f) => Math.round(f.t * 1000) / 1000, 0);
  return <pre data-testid="scene-state">{JSON.stringify({ progress, stepProgress, playing, state }, null, 2)}</pre>;
}
