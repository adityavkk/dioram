/**
 * The transport bar: play/pause, step, scrub, and any parameters the scene
 * declares. Plain DOM rather than the SVG vnode kit — these are real controls
 * and want real focus, labels, and keyboard behaviour.
 */

import type { Frame, ParamDef, SceneRunner } from "./scene";

const ICONS = {
  play: "M4 2.5 L12.5 8 L4 13.5 Z",
  pause: "M4 2.5 H6.5 V13.5 H4 Z M9.5 2.5 H12 V13.5 H9.5 Z",
  prev: "M5 3 H6.8 V13 H5 Z M12.5 3 V13 L7 8 Z",
  next: "M11.2 3 H13 V13 H11.2 Z M3.5 3 L9 8 L3.5 13 Z",
  restart: "M8 3.4 V1 L4.6 3.6 L8 6.2 V4.8 A3.4 3.4 0 1 1 4.6 8.2 H3.2 A4.8 4.8 0 1 0 8 3.4 Z",
};

function icon(path: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  p.setAttribute("d", path);
  svg.appendChild(p);
  return svg;
}

function button(label: string, path: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "dio-btn";
  el.title = label;
  el.setAttribute("aria-label", label);
  el.appendChild(icon(path));
  el.addEventListener("click", onClick);
  return el;
}

export interface TransportHandle {
  el: HTMLElement;
  update: (frame: Frame<unknown>) => void;
}

export function createTransport<S>(runner: SceneRunner<S>): TransportHandle {
  const root = document.createElement("div");
  root.className = "dio-transport";

  const playBtn = button("Play", ICONS.play, () => runner.toggle());
  const playIcon = playBtn.querySelector("path") as SVGPathElement;

  const row = document.createElement("div");
  row.className = "dio-transport-row";
  row.append(
    button("Restart", ICONS.restart, () => runner.restart()),
    button("Previous step", ICONS.prev, () => runner.prev()),
    playBtn,
    button("Next step", ICONS.next, () => runner.next()),
  );

  const scrub = document.createElement("input");
  scrub.type = "range";
  scrub.className = "dio-scrub";
  scrub.min = "0";
  scrub.max = "1000";
  scrub.step = "1";
  scrub.value = "0";
  scrub.setAttribute("aria-label", "Scrub scene");
  scrub.addEventListener("input", () => {
    runner.pause();
    runner.seekProgress(Number(scrub.value) / 1000);
  });

  const step = document.createElement("p");
  step.className = "dio-step-label";
  step.setAttribute("aria-live", "polite");

  row.append(scrub);
  root.append(row, step);

  const params = runner.def.params ?? [];
  if (params.length > 0) root.append(paramPanel(runner, params));

  let lastLabel = "";
  let lastPlaying: boolean | null = null;

  return {
    el: root,
    update(frame) {
      const pct = Math.round(frame.progress * 1000);
      if (document.activeElement !== scrub) scrub.value = String(pct);
      if (frame.playing !== lastPlaying) {
        lastPlaying = frame.playing;
        playIcon.setAttribute("d", frame.playing ? ICONS.pause : ICONS.play);
        playBtn.title = frame.playing ? "Pause" : "Play";
        playBtn.setAttribute("aria-label", frame.playing ? "Pause" : "Play");
      }
      const label = `${String(frame.index + 1).padStart(2, "0")} · ${frame.label}`;
      if (label !== lastLabel) {
        lastLabel = label;
        step.textContent = label;
      }
    },
  };
}

function paramPanel<S>(runner: SceneRunner<S>, params: ParamDef[]): HTMLElement {
  const panel = document.createElement("div");
  panel.className = "dio-params";

  for (const def of params) {
    const wrap = document.createElement("label");
    wrap.className = "dio-param";

    const name = document.createElement("span");
    name.className = "dio-param-label";

    const setText = (value: number): void => {
      name.textContent = def.format ? def.format(value) : `${def.label}: ${value}`;
    };
    setText(def.value);

    if (def.kind === "toggle") {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "dio-toggle";
      box.checked = def.value >= 1;
      box.addEventListener("change", () => {
        const v = box.checked ? 1 : 0;
        runner.setParam(def.id, v);
        setText(v);
      });
      wrap.append(box, name);
    } else {
      const input = document.createElement("input");
      input.type = "range";
      input.className = "dio-slider";
      input.min = String(def.min);
      input.max = String(def.max);
      input.step = String(def.step ?? 1);
      input.value = String(def.value);
      input.addEventListener("input", () => {
        const v = Number(input.value);
        runner.setParam(def.id, v);
        setText(v);
      });
      wrap.append(name, input);
    }
    panel.append(wrap);
  }
  return panel;
}
