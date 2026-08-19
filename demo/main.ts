import "../src/styles/tokens.css";
import "../src/styles/dioram.css";
import "./demo.css";

import { mount, applyTheme, themes, type SceneDef, type Stage, type ThemeName } from "../src";
import { objectWalk } from "./scenes/object-walk";
import { quorumWrite } from "./scenes/quorum-write";
import { groupCommit } from "./scenes/group-commit";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("missing #app");

/** Generic so each scene keeps its own state type all the way to `mount`. */
function add<S>(scene: SceneDef<S>): void {
  const section = document.createElement("section");
  section.className = "figure-block";

  const head = document.createElement("div");
  head.className = "figure-head";
  const title = document.createElement("h2");
  title.textContent = scene.title;
  head.append(title);
  section.append(head);

  const holder = document.createElement("div");
  section.append(holder);
  app!.append(section);

  const stage = mount(holder, scene);
  stages.push(stage as unknown as Stage<unknown>);
}

const stages: Stage<unknown>[] = [];

add(objectWalk);
add(quorumWrite);
add(groupCommit);

// Handy from a console or a browser-driving test.
(window as unknown as { dioram: Stage<unknown>[] }).dioram = stages;

// Theming is a runtime concern: writing custom properties on <body> reaches
// every figure at once, with no scene rebuild and no re-render.
const themeSelect = document.querySelector<HTMLSelectElement>("#theme-select");
const modeSelect = document.querySelector<HTMLSelectElement>("#mode-select");

themeSelect?.addEventListener("change", () => {
  const name = themeSelect.value as ThemeName;
  // Dark mode is expressed by the stylesheet, so only override the palette
  // when the reader has asked for a non-default one.
  for (const key of Object.keys(themes.briefs)) {
    document.body.style.removeProperty(`--dio-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
  }
  if (name !== "briefs") applyTheme(document.body, themes[name]);
});

modeSelect?.addEventListener("change", () => {
  document.documentElement.dataset.theme = modeSelect.value;
});
