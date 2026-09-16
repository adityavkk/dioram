import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@xyflow/react/dist/style.css";
import "../../src/styles/tokens.css";
import "./style.css";
import "./animation.css";
import { MotionPreferences } from "./kit/motion-preferences";
import { Workbench } from "./Workbench";
import { Playback } from "./kit/playback";

const staticOnly = new URLSearchParams(location.search).has("static");
createRoot(document.getElementById("root")!).render(
  <StrictMode><MotionPreferences>{staticOnly ? <Workbench /> : <Playback key="burst-v2"><Workbench /></Playback>}</MotionPreferences></StrictMode>,
);
