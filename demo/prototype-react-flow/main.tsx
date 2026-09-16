import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "../../src/styles/tokens.css";
import "./style.css";
import "./animation.css";
import { MotionPreferences } from "./kit/motion-preferences";
import { Workbench } from "./Workbench";
import { examples } from "./examples";
import { exampleId, scenarios } from "./examples/catalog";

const query = new URLSearchParams(location.search);
const example = examples[exampleId(query.get("example"))];
const preset = scenarios[example.id].find((s) => s.id === query.get("scenario")) ?? scenarios[example.id][0]!;
const initialParams: Record<string, number> = { ...preset.params };
for (const parameter of example.playback.program.params ?? []) {
  const value = query.get(`p.${parameter.id}`);
  if (value !== null) initialParams[parameter.id] = Number(value);
}
const { Playback } = example.playback;
const staticOnly = query.has("static");
createRoot(document.getElementById("root")!).render(
  <StrictMode><MotionPreferences>{staticOnly ? <Workbench example={example} /> : <Playback initialParams={initialParams} initialProgress={Number(query.get("at") ?? 1)}><Workbench example={example} /></Playback>}</MotionPreferences></StrictMode>,
);
