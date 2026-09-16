import { useId } from "react";
import { usePlayback, usePlaybackValue } from "./playback";
import { MotionSwitch } from "./motion-preferences";
import type { Params } from "./program";

export interface Scenario { id: string; label: string; params: Params }
export function QuickPlay() {
  const store = usePlayback();
  const playing = usePlaybackValue((v) => v.frame.playing, false);
  const end = usePlaybackValue((v) => v.frame.progress === 1, true);
  if (!store) return null;
  const label = playing ? "Pause" : end ? "Replay" : "Play";
  return <button className="quick-play" aria-label={`${label} animation`} onClick={() => store.runner.toggle()}>{label}</button>;
}
export function Transport({ scenarios = [] }: { scenarios?: readonly Scenario[] }) {
  const store = usePlayback();
  const frame = usePlaybackValue((v) => v.frame, null);
  const timelineId = useId();
  if (!store || !frame) return null;
  const { progress, playing, index, label, params } = frame;
  const selected = scenarios.find((s) => Object.entries(s.params).every(([id, value]) => params[id] === value))?.id ?? "custom";
  const parameters = store.parameters.filter((p) => !scenarios.some((s) => p.id in s.params));
  return <section className="transport" aria-label="Playback">
    <div className="transport-actions">
      <button onClick={() => store.runner.toggle()}>{playing ? "Pause" : progress === 1 ? "Replay" : "Play"}</button>
      <button aria-label="Previous step" disabled={progress === 0} onClick={() => store.runner.prev()}>Back</button>
      <button aria-label="Next step" disabled={index === store.runner.stepCount - 1} onClick={() => store.runner.next()}>Next</button>
      <MotionSwitch />
      {scenarios.length > 0 && <label className="scenario">Scenario <select value={selected} onChange={(event) => {
        const scenario = scenarios.find((s) => s.id === event.target.value);
        if (scenario) { store.setParams(scenario.params); store.runner.end(); }
      }}>{selected === "custom" && <option value="custom" disabled>Custom parameters</option>}{scenarios.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}
    </div>
    {parameters.length > 0 && <div className="scene-parameters">{parameters.map((parameter) => <label key={parameter.id}>
      {parameter.label}<input aria-label={parameter.label} type={parameter.kind === "toggle" ? "checkbox" : "range"}
        min={parameter.min} max={parameter.max} step={parameter.step ?? 1} value={params[parameter.id]}
        checked={parameter.kind === "toggle" ? params[parameter.id] === 1 : undefined}
        onChange={(event) => { store.setParams({ [parameter.id]: parameter.kind === "toggle" ? Number(event.target.checked) : Number(event.target.value) }); store.runner.end(); }} />
      <output>{parameter.format?.(params[parameter.id]!) ?? params[parameter.id]}</output>
    </label>)}</div>}
    <div className="seek"><label htmlFor={timelineId}>{index + 1} / {store.runner.stepCount}</label>
      <input id={timelineId} aria-label="Timeline" type="range" min="0" max="1000" value={Math.round(progress * 1000)} onChange={(event) => {
        store.runner.pause(); store.runner.seekProgress(Number(event.target.value) / 1000);
      }} /><output>{Math.round(progress * 100)}%</output></div>
    <p aria-live="polite">{label}</p>
  </section>;
}
export function Verdict() {
  const verdict = usePlaybackValue((v) => v.verdict, "Static topology. No scene or clock is mounted.");
  return <p className="verdict" aria-live="polite"><span>Conclusion</span>{verdict ?? ""}</p>;
}
// Diagnostic output, not a required serialization format for scene state.
function describeState(value: unknown) {
  const seen = new WeakSet<object>();
  try {
    return JSON.stringify(value, (_key, item: unknown) => {
      if (typeof item === "bigint") return `${item}n`;
      if (typeof item === "function") return "[Function]";
      if (item && typeof item === "object") {
        if (seen.has(item)) return "[Reference]";
        seen.add(item);
      }
      return item;
    }, 2);
  } catch { return JSON.stringify({ note: "State cannot be represented as JSON. Use a custom inspector." }); }
}
export function StateReadout() {
  const frame = usePlaybackValue((v) => v.frame, null);
  return <pre data-testid="scene-state">{describeState({ progress: frame ? Math.round(frame.progress * 1000) / 1000 : 0, stepProgress: frame ? Math.round(frame.t * 1000) / 1000 : 0, playing: frame?.playing ?? false, params: frame?.params ?? {}, state: frame?.state ?? null })}</pre>;
}
