/**
 * Stage: mounts a scene into the page.
 *
 * Responsibilities are deliberately thin — build the figure shell, subscribe
 * the renderer to the runner, and decide when the clock should be running.
 * Everything visual lives in the scene's `render`; everything temporal lives
 * in the runner.
 *
 * Autoplay is viewport-gated: a figure below the fold does not burn frames,
 * and a figure scrolled away pauses rather than finishing unseen. Readers who
 * ask for reduced motion get the final state, statically, and the transport is
 * still there if they want to play it deliberately.
 */

import { render } from "./h";
import { SceneRunner, type SceneDef, type Frame } from "./scene";
import { applyTheme, type ThemeOverrides } from "./theme";
import { createTransport } from "./transport";

export interface StageOptions {
  /** Start playing when scrolled into view. Default true. */
  autoplay?: boolean;
  /** Show the transport bar. Default true. */
  controls?: boolean;
  /** Inline theme overrides, scoped to this figure. */
  theme?: ThemeOverrides;
  /** Pause when scrolled out of view. Default true. */
  pauseOffscreen?: boolean;
}

export interface Stage<S> {
  runner: SceneRunner<S>;
  el: HTMLElement;
  destroy: () => void;
}

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function mount<S>(
  host: HTMLElement,
  def: SceneDef<S>,
  options: StageOptions = {},
): Stage<S> {
  const { autoplay = true, controls = true, pauseOffscreen = true } = options;
  const runner = new SceneRunner(def);
  const reduced = prefersReducedMotion();

  const figure = document.createElement("figure");
  figure.className = "dio-figure";
  figure.dataset.dioram = def.id;
  if (options.theme) applyTheme(figure, options.theme);

  const shell = document.createElement("div");
  shell.className = "dio-shell";

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "dio-stage");
  svg.setAttribute("viewBox", `0 0 ${def.width} ${def.height}`);
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", def.description);

  shell.append(svg);
  figure.append(shell);

  // The verdict strip lives between figure and controls: it is part of the
  // argument, not part of the chrome.
  let verdictEl: HTMLParagraphElement | null = null;
  if (def.verdict) {
    verdictEl = document.createElement("p");
    verdictEl.className = "dio-verdict";
    verdictEl.setAttribute("aria-live", "polite");
    figure.append(verdictEl);
  }

  const transport = controls ? createTransport(runner) : null;
  if (transport) figure.append(transport.el);

  if (def.caption) {
    const caption = document.createElement("figcaption");
    caption.className = "dio-caption";
    caption.textContent = def.caption;
    figure.append(caption);
  }

  host.append(figure);

  let lastVerdict: string | null = null;
  const draw = (frame: Frame<S>): void => {
    render(svg, def.render(frame));
    if (verdictEl && def.verdict) {
      const next = def.verdict(frame);
      if (next !== lastVerdict) {
        lastVerdict = next;
        verdictEl.textContent = next ?? "";
        if (next) verdictEl.setAttribute("data-showing", "");
        else verdictEl.removeAttribute("data-showing");
      }
    }
    transport?.update(frame as Frame<unknown>);
  };
  const unsubscribe = runner.subscribe(draw);

  // Reduced motion: show the finished diagram rather than a first frame that
  // reads as an empty or half-built figure.
  if (reduced) runner.end();

  let observer: IntersectionObserver | null = null;
  if ((autoplay || pauseOffscreen) && typeof IntersectionObserver === "function") {
    let hasPlayed = false;
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (autoplay && !reduced && !hasPlayed) {
              hasPlayed = true;
              runner.play();
            }
          } else if (pauseOffscreen) {
            runner.pause();
          }
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(figure);
  }

  return {
    runner,
    el: figure,
    destroy() {
      observer?.disconnect();
      unsubscribe();
      runner.destroy();
      figure.remove();
    },
  };
}
