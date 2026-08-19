/**
 * Capture harness for the README animations.
 *
 * Not part of the library. It exists because the engine is deterministic:
 * a frame is `seekProgress(i / n)`, so a GIF is a loop over indices rather
 * than a screen recording, and re-running it produces identical output.
 */

import "../src/styles/tokens.css";
import "../src/styles/dioram.css";

import { mount, applyTheme, themes, type SceneDef, type ThemeName } from "../src";
import { objectWalk } from "./scenes/object-walk";
import { quorumWrite } from "./scenes/quorum-write";
import { groupCommit } from "./scenes/group-commit";

const SCENES: Record<string, SceneDef<never>> = {
  "object-walk": objectWalk as unknown as SceneDef<never>,
  "quorum-write": quorumWrite as unknown as SceneDef<never>,
  "group-commit": groupCommit as unknown as SceneDef<never>,
};

const query = new URLSearchParams(location.search);
const id = query.get("scene") ?? "object-walk";
const theme = query.get("theme") ?? "briefs";
const mode = query.get("mode") ?? "light";

document.documentElement.dataset.theme = mode;
if (theme !== "briefs") applyTheme(document.body, themes[theme as ThemeName]);

const def = SCENES[id];
if (!def) throw new Error(`unknown scene: ${id}`);

const host = document.querySelector<HTMLElement>("#app");
if (!host) throw new Error("missing #app");

const stage = mount(host, def, { autoplay: false, controls: false, pauseOffscreen: false });

// Params can be pinned per capture, so one scene can produce several GIFs.
for (const [key, value] of query.entries()) {
  if (key.startsWith("p.")) stage.runner.setParam(key.slice(2), Number(value));
}

interface CaptureApi {
  seek: (progress: number) => void;
  frames: number;
  ready: boolean;
}

const api: CaptureApi = {
  seek: (progress) => stage.runner.seekProgress(progress),
  frames: stage.runner.stepCount,
  ready: true,
};

(window as unknown as { cap: CaptureApi }).cap = api;
stage.runner.seekProgress(0);
