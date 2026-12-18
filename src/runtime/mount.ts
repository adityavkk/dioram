import { hasAnyComposite, ScopeStack } from '../hierarchy/stack';
import type { ControlsMode, EvaluatedFrame, SceneSpec, StageMode } from '../ir/types';
import { layoutScene, type SceneLayout } from '../layout/solver';
import { clamp, r1 } from '../primitives/geometry';
import { renderSceneSVG } from '../primitives/renderer';
import { patchSVG, SVG_NS } from '../primitives/vdom';
import { SceneClock } from '../timeline/clock';
import { compileSchedule, evaluateScene, evaluateSettled } from '../timeline/evaluate';
import type { DioramTheme } from '../tokens/theme';

export interface MountOptions {
  mode?: StageMode;
  controls?: ControlsMode;
  theme?: DioramTheme;
  loop?: boolean;
  frameless?: boolean;
  /** Initial normalized progress t ∈ [0, 1] (ignored if mode === 'static'). */
  initialT?: number;
  /** Pause automatically when scrolled out of viewport (default true). */
  observeVisibility?: boolean;
  /** Callback fired whenever active scope or step changes. */
  onChange?: (info: StageState) => void;
}

export interface StageState {
  t: number;
  playing: boolean;
  stepIndex: number;
  stepCount: number;
  depth: number;
  breadcrumbs: ReadonlyArray<{ index: number; label: string; current: boolean }>;
  narrative: string;
}

export interface StageController {
  play(): void;
  pause(): void;
  toggle(): void;
  seek(t: number): void;
  seekStep(index: number, localFrac?: number): void;
  nextStep(): void;
  prevStep(): void;
  drillInto(nodeId: string): boolean;
  popTo(index: number): boolean;
  pop(): boolean;
  /** Jump to a guided clicker tour stop (automatically FLIP-zooms in/out across hierarchy paths). */
  goToTourStop(index: number): boolean;
  nextTourStop(): boolean;
  prevTourStop(): boolean;
  readonly tourLength: number;
  setScene(spec: SceneSpec): void;
  setMode(mode: StageMode): void;
  setControls(controls: ControlsMode): void;
  getState(): StageState;
  destroy(): void;
}

const RING_R = 17;
const RING_C = 2 * Math.PI * RING_R;

let instanceCounter = 0;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function mountDioram(host: HTMLElement, initialSpec: SceneSpec, opts: MountOptions = {}): StageController {
  const uid = `dio-${++instanceCounter}`;
  let mode: StageMode = opts.mode ?? (prefersReducedMotion() ? 'static' : 'play');
  let controls: ControlsMode = opts.controls ?? 'ring';
  const loop = opts.loop ?? true;

  const stack = new ScopeStack(initialSpec);
  let currentLayout: SceneLayout = layoutScene(stack.current.spec, stack.depth);
  let lastNarrative = '';
  let captionSwapTimer: number | null = null;
  let flipTimer: number | null = null;
  let isScrubbing = false;
  let tourIndex = 0;
  let currentFrame: EvaluatedFrame =
    mode === 'static' ? evaluateSettled(stack.current.spec) : evaluateScene(stack.current.spec, opts.initialT ?? 0);

  // ── Build Stage Shell DOM ──────────────────────────────────────────────────
  host.innerHTML = '';
  const stage = document.createElement('figure');
  stage.className = 'dio-stage';
  stage.dataset.mode = mode;
  stage.dataset.controls = controls;
  if (opts.frameless) stage.dataset.frameless = 'true';
  if (opts.theme) stage.dataset.dioTheme = opts.theme;
  stage.tabIndex = -1;

  // Header
  const header = document.createElement('div');
  header.className = 'dio-header';

  const headingCol = document.createElement('div');
  headingCol.className = 'dio-heading-col';

  const crumbsEl = document.createElement('nav');
  crumbsEl.className = 'dio-breadcrumbs';
  crumbsEl.setAttribute('aria-label', 'Diagram hierarchy');

  const captionSlot = document.createElement('div');
  captionSlot.className = 'dio-caption-slot';
  const captionText = document.createElement('p');
  captionText.className = 'dio-caption-text';
  captionSlot.appendChild(captionText);

  headingCol.append(crumbsEl, captionSlot);

  // Top-right controls: direct Back button (when zoomed in) + 42px Radial Play/Pause + Drag-Scrub Ring
  const controlsTop = document.createElement('div');
  controlsTop.className = 'dio-controls-top';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'dio-back-btn';
  backBtn.style.display = 'none';
  backBtn.setAttribute('aria-label', 'Zoom out one level');
  backBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    pop();
  });

  const ringBtn = document.createElement('button');
  ringBtn.type = 'button';
  ringBtn.className = 'dio-ring';
  ringBtn.title = 'Click to play or pause; drag horizontally to scrub';
  ringBtn.setAttribute('aria-label', 'Play or pause diagram; drag horizontally to scrub');

  const ringSvg = document.createElementNS(SVG_NS, 'svg');
  ringSvg.setAttribute('viewBox', '0 0 42 42');
  ringSvg.setAttribute('aria-hidden', 'true');

  const ringTrack = document.createElementNS(SVG_NS, 'circle');
  ringTrack.setAttribute('cx', '21');
  ringTrack.setAttribute('cy', '21');
  ringTrack.setAttribute('r', String(RING_R));
  ringTrack.setAttribute('class', 'dio-ring-track');

  const ringArc = document.createElementNS(SVG_NS, 'circle');
  ringArc.setAttribute('cx', '21');
  ringArc.setAttribute('cy', '21');
  ringArc.setAttribute('r', String(RING_R));
  ringArc.setAttribute('class', 'dio-ring-arc');
  ringArc.setAttribute('stroke-dasharray', String(r1(RING_C)));
  ringArc.setAttribute('stroke-dashoffset', String(r1(RING_C)));

  const ringIconGroup = document.createElementNS(SVG_NS, 'g');
  ringIconGroup.setAttribute('class', 'dio-ring-icon');

  ringSvg.append(ringTrack, ringArc, ringIconGroup);
  ringBtn.appendChild(ringSvg);
  controlsTop.append(backBtn, ringBtn);

  header.append(headingCol, controlsTop);

  // Viewport + FLIP Layer + Live SVG
  const viewport = document.createElement('div');
  viewport.className = 'dio-viewport';

  const canvasLayer = document.createElement('div');
  canvasLayer.className = 'dio-canvas-layer';

  const svgRoot = document.createElementNS(SVG_NS, 'svg');
  svgRoot.setAttribute('class', 'dio-svg');
  canvasLayer.appendChild(svgRoot);
  viewport.appendChild(canvasLayer);

  // Optional Bottom Step Bar (controls="bar")
  const barEl = document.createElement('div');
  barEl.className = 'dio-bar';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'dio-bar-btn';
  prevBtn.textContent = 'Prev';

  const stepsTrack = document.createElement('div');
  stepsTrack.className = 'dio-bar-steps';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'dio-bar-btn';
  nextBtn.textContent = 'Next';

  const counterEl = document.createElement('span');
  counterEl.className = 'dio-bar-counter';

  barEl.append(prevBtn, stepsTrack, nextBtn, counterEl);

  // Interactive drill-down hint line (shown only when scene has composite nodes or hint)
  const hintEl = document.createElement('p');
  hintEl.className = 'dio-hint';

  stage.append(header, viewport, barEl, hintEl);
  host.appendChild(stage);

  // ── Helper Renderers ───────────────────────────────────────────────────────

  function updateRingIcon(playing: boolean, scrubbing: boolean): void {
    ringBtn.dataset.scrubbing = scrubbing ? 'true' : 'false';
    if (scrubbing) {
      // Bidirectional horizontal scrub icon ↔ (matching James Long's radial scrubber)
      ringIconGroup.innerHTML =
        '<path d="M13.5 21 H28.5 M17 17.5 L13.5 21 L17 24.5 M25 17.5 L28.5 21 L25 24.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
      ringBtn.setAttribute('aria-label', 'Scrubbing timeline');
    } else if (playing) {
      // Rounded Pause ||
      ringIconGroup.innerHTML =
        '<rect x="16.5" y="15.5" width="3" height="11" rx="1.2" stroke="none"/><rect x="22.5" y="15.5" width="3" height="11" rx="1.2" stroke="none"/>';
      ringBtn.setAttribute('aria-label', 'Pause animation; drag horizontally to scrub');
    } else {
      // Crisp Play triangle
      ringIconGroup.innerHTML =
        '<path d="M17.5 15.2 L26.8 21 L17.5 26.8 Z" stroke="none"/>';
      ringBtn.setAttribute('aria-label', 'Play animation; drag horizontally to scrub');
    }
  }

  function updateRingProgress(t: number): void {
    const offset = RING_C * (1 - clamp(t, 0, 1));
    ringArc.setAttribute('stroke-dashoffset', String(r1(offset)));
  }

  function updateNarrative(text: string, immediate = false): void {
    if (text === lastNarrative) return;
    lastNarrative = text;
    if (captionSwapTimer !== null) {
      window.clearTimeout(captionSwapTimer);
      captionSwapTimer = null;
    }
    if (immediate || mode === 'static' || prefersReducedMotion() || !captionText.textContent) {
      captionText.classList.remove('is-swapping');
      captionText.textContent = text;
      return;
    }
    captionText.classList.add('is-swapping');
    captionSwapTimer = window.setTimeout(() => {
      captionText.textContent = text;
      captionText.classList.remove('is-swapping');
      captionSwapTimer = null;
    }, 110);
  }

  function rebuildBreadcrumbs(): void {
    crumbsEl.innerHTML = '';
    const list = stack.breadcrumbs;
    list.forEach((crumb, i) => {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'dio-crumb-sep';
        sep.textContent = '/';
        sep.setAttribute('aria-hidden', 'true');
        crumbsEl.appendChild(sep);
      }
      if (crumb.current) {
        const span = document.createElement('span');
        span.className = 'dio-crumb-current';
        span.textContent = crumb.label;
        span.setAttribute('aria-current', 'location');
        crumbsEl.appendChild(span);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dio-crumb-btn';
        btn.textContent = crumb.label;
        btn.addEventListener('click', () => {
          void popTo(crumb.index);
        });
        crumbsEl.appendChild(btn);
      }
    });
  }

  function rebuildStepBar(): void {
    stepsTrack.innerHTML = '';
    const spec = stack.current.spec;
    const sched = compileSchedule(spec);
    sched.steps.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dio-step-dot';
      btn.title = `${idx + 1}. ${st.step.narrative}`;
      btn.setAttribute('aria-label', `Step ${idx + 1}`);
      const fill = document.createElement('span');
      fill.className = 'dio-step-dot-fill';
      btn.appendChild(fill);
      btn.addEventListener('click', () => {
        clock.pause();
        clock.seekStep(idx);
      });
      stepsTrack.appendChild(btn);
    });
  }

  function updateStepBar(frame: EvaluatedFrame): void {
    const dots = Array.from(stepsTrack.children) as HTMLElement[];
    dots.forEach((dot, idx) => {
      const fill = dot.firstElementChild as HTMLElement | null;
      if (!fill) return;
      const active = idx === frame.stepIndex;
      dot.dataset.active = active ? 'true' : 'false';
      if (idx < frame.stepIndex) fill.style.width = '100%';
      else if (active) fill.style.width = `${Math.round(frame.stepLocalT * 100)}%`;
      else fill.style.width = '0%';
    });
    counterEl.textContent = frame.stepCount > 0 ? `${frame.stepIndex + 1}/${frame.stepCount}` : '';
  }

  function updateChromeVisibility(): void {
    const hasSteps = (stack.current.spec.steps?.length ?? 0) > 0;
    const hideAll = mode === 'static' || controls === 'none';
    const isZoomed = stack.depth > 0;

    // Keep header uncluttered: top-left border tab + click-outside frame handle direct mouse zoom-out
    backBtn.style.display = 'none';

    ringBtn.style.display = !hideAll && hasSteps ? 'inline-flex' : 'none';
    controlsTop.style.display = !hideAll && hasSteps ? 'flex' : 'none';
    barEl.style.display = !hideAll && hasSteps && controls === 'bar' ? 'flex' : 'none';

    const hasComposites = hasAnyComposite(stack.current.spec);
    const hintText =
      stack.current.spec.hint ??
      (isZoomed
        ? `Click outside the frame, click ← ${stack.parent?.label ?? 'Back'}, or press Esc to zoom out.`
        : hasComposites
          ? 'Click a double-bordered node to inspect its internals.'
          : '');
    hintEl.textContent = hintText;
    hintEl.style.display = mode !== 'static' && hintText ? 'flex' : 'none';
  }

  function emitChange(): void {
    opts.onChange?.(getState());
  }

  function renderFrame(t: number, immediateCaption = false): void {
    const spec = stack.current.spec;
    const frame = mode === 'static' ? evaluateSettled(spec) : evaluateScene(spec, t);
    currentFrame = frame;
    const vnode = renderSceneSVG(
      spec,
      currentLayout,
      frame,
      {
        onDrillDown: (nodeId) => void drillInto(nodeId),
        onStepOut: stack.depth > 0 && mode !== 'static' ? () => void pop() : undefined,
        parentLabel: stack.parent?.label,
      },
      uid,
    );
    patchSVG(svgRoot, vnode);
    updateRingProgress(frame.t);
    updateNarrative(frame.narrative, immediateCaption);
    if (controls === 'bar') updateStepBar(frame);
    emitChange();
  }

  // ── Clock ──────────────────────────────────────────────────────────────────
  const clock = new SceneClock(stack.current.spec, {
    loop,
    initialT: opts.initialT ?? 0,
    onTick: (t) => renderFrame(t),
    onStateChange: (playing) => {
      updateRingIcon(playing, isScrubbing);
      emitChange();
    },
  });

  // ── Radial Play/Pause + Pointer-Drag Horizontal Scrub Interaction ──────────
  let pointerId: number | null = null;
  let downX = 0;
  let startT = 0;
  let moved = false;
  let wasPlayingBeforeScrub = false;

  const onRingPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    pointerId = ev.pointerId;
    downX = ev.clientX;
    startT = clock.progress;
    moved = false;
    wasPlayingBeforeScrub = clock.isPlaying;
    ringBtn.setPointerCapture(ev.pointerId);
  };

  const onRingPointerMove = (ev: PointerEvent) => {
    if (pointerId === null || ev.pointerId !== pointerId) return;
    const dx = ev.clientX - downX;
    if (!moved && Math.abs(dx) >= 4) {
      moved = true;
      isScrubbing = true;
      clock.pause();
      updateRingIcon(false, true);
    }
    if (moved) {
      // 180px horizontal drag maps cleanly across full [0, 1] timeline
      const nextT = clamp(startT + dx / 180, 0, 1);
      clock.seek(nextT);
    }
  };

  const finishRingPointer = (ev: PointerEvent) => {
    if (pointerId === null || ev.pointerId !== pointerId) return;
    if (ringBtn.hasPointerCapture(ev.pointerId)) {
      ringBtn.releasePointerCapture(ev.pointerId);
    }
    pointerId = null;

    if (!moved) {
      clock.toggle();
    } else {
      isScrubbing = false;
      updateRingIcon(clock.isPlaying, false);
      // If it was playing before a quick scrub, leave paused on the inspected frame
      // unless user clicks Play again (matches precise technical inspection UX).
      void wasPlayingBeforeScrub;
    }
  };

  const onRingClick = (ev: MouseEvent) => {
    ev.stopPropagation();
  };
  ringBtn.addEventListener('click', onRingClick);
  ringBtn.addEventListener('pointerdown', onRingPointerDown);
  ringBtn.addEventListener('pointermove', onRingPointerMove);
  ringBtn.addEventListener('pointerup', finishRingPointer);
  ringBtn.addEventListener('pointercancel', finishRingPointer);

  prevBtn.addEventListener('click', () => prevStep());
  nextBtn.addEventListener('click', () => nextStep());

  // ── Two-Phase FLIP Semantic Zoom ───────────────────────────────────────────

  function runFlip(fromRect: DOMRect | null, toRect: DOMRect | null): void {
    if (!fromRect || !toRect || mode === 'static' || prefersReducedMotion()) return;
    if (fromRect.width < 4 || fromRect.height < 4 || toRect.width < 4 || toRect.height < 4) return;

    if (flipTimer !== null) {
      window.clearTimeout(flipTimer);
      flipTimer = null;
    }

    const layerRect = canvasLayer.getBoundingClientRect();
    const fromRelX = fromRect.left - layerRect.left;
    const fromRelY = fromRect.top - layerRect.top;
    const toRelX = toRect.left - layerRect.left;
    const toRelY = toRect.top - layerRect.top;

    const sx = clamp(fromRect.width / toRect.width, 0.18, 4);
    const sy = clamp(fromRect.height / toRect.height, 0.18, 4);
    const dx = fromRelX - toRelX * sx;
    const dy = fromRelY - toRelY * sy;

    canvasLayer.classList.remove('is-transitioning');
    canvasLayer.style.transform = `translate(${r1(dx)}px, ${r1(dy)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    canvasLayer.style.opacity = '0.25';

    // Force layout flush so the inverted start state commits before animating to identity
    void canvasLayer.offsetWidth;

    canvasLayer.classList.add('is-transitioning');
    canvasLayer.style.transform = 'none';
    canvasLayer.style.opacity = '1';

    flipTimer = window.setTimeout(() => {
      canvasLayer.classList.remove('is-transitioning');
      canvasLayer.style.transform = '';
      canvasLayer.style.opacity = '';
      flipTimer = null;
    }, 410);
  }

  function drillInto(nodeId: string): boolean {
    const sourceNode = svgRoot.querySelector(`[data-node-id="${CSS.escape(nodeId)}"]`);
    const sourceRect = sourceNode ? sourceNode.getBoundingClientRect() : null;
    const wasPlaying = clock.isPlaying;

    const pushed = stack.push(nodeId, clock.progress);
    if (!pushed) return false;

    currentLayout = layoutScene(stack.current.spec, stack.depth);
    rebuildBreadcrumbs();
    rebuildStepBar();
    updateChromeVisibility();
    clock.setSpec(stack.current.spec, false, 0);

    const targetFrame = svgRoot.querySelector('.dio-frame-inner') ?? svgRoot;
    const targetRect = targetFrame.getBoundingClientRect();
    runFlip(sourceRect, targetRect);

    if (mode === 'play' && wasPlaying) {
      clock.play();
    }
    return true;
  }

  function popTo(index: number): boolean {
    const outgoingFrame = svgRoot.querySelector('.dio-frame-inner') ?? svgRoot;
    const outgoingRect = outgoingFrame.getBoundingClientRect();
    const wasPlaying = clock.isPlaying;

    const popped = stack.popTo(index);
    if (!popped) return false;

    currentLayout = layoutScene(stack.current.spec, stack.depth);
    rebuildBreadcrumbs();
    rebuildStepBar();
    updateChromeVisibility();
    clock.setSpec(stack.current.spec, false, popped.target.savedT);

    const destNode = popped.collapsedNodeId
      ? svgRoot.querySelector(`[data-node-id="${CSS.escape(popped.collapsedNodeId)}"]`)
      : null;
    const destRect = destNode ? destNode.getBoundingClientRect() : null;
    runFlip(outgoingRect, destRect);

    if (mode === 'play' && wasPlaying) {
      clock.play();
    }
    return true;
  }

  function pop(): boolean {
    if (stack.depth <= 0) return false;
    return popTo(stack.depth - 1);
  }

  function goToTourStop(index: number): boolean {
    const tour = stack.root.tour;
    if (!tour || tour.length === 0) return false;
    const clampedIdx = clamp(index, 0, tour.length - 1);
    const stop = tour[clampedIdx]!;
    tourIndex = clampedIdx;

    // Capture source rect before scope switch for smooth FLIP zoom in or out
    const curPath = stack.path;
    const goingDeeper = stop.path.length > curPath.length;
    const sourceEl = goingDeeper
      ? svgRoot.querySelector(`[data-node-id="${CSS.escape(stop.path[curPath.length] ?? '')}"]`)
      : svgRoot.querySelector('.dio-frame-inner') ?? svgRoot;
    const fromRect = sourceEl ? sourceEl.getBoundingClientRect() : null;

    const moved = stack.setPath(stop.path, clock.progress);
    if (!moved) return false;

    if (moved.direction !== 'none') {
      currentLayout = layoutScene(stack.current.spec, stack.depth);
      rebuildBreadcrumbs();
      rebuildStepBar();
      updateChromeVisibility();
      clock.setSpec(stack.current.spec, false, 0);

      const destEl =
        moved.direction === 'in'
          ? svgRoot.querySelector('.dio-frame-inner') ?? svgRoot
          : moved.focusNodeId
            ? svgRoot.querySelector(`[data-node-id="${CSS.escape(moved.focusNodeId)}"]`)
            : null;
      const toRect = destEl ? destEl.getBoundingClientRect() : null;
      runFlip(fromRect, toRect);
    }

    if (stop.step !== undefined) {
      clock.seekStep(stop.step, stop.progress ?? 0.08);
    }
    if (stop.narrative) {
      updateNarrative(stop.narrative);
    }
    if (stop.play === false || mode === 'paused') {
      clock.pause();
    } else if (mode === 'play') {
      clock.play();
    }
    return true;
  }

  function nextTourStop(): boolean {
    const len = stack.root.tour?.length ?? 0;
    if (len === 0) return false;
    return goToTourStop((tourIndex + 1) % len);
  }

  function prevTourStop(): boolean {
    const len = stack.root.tour?.length ?? 0;
    if (len === 0) return false;
    return goToTourStop((tourIndex - 1 + len) % len);
  }

  function nextStep(): void {
    const count = stack.current.spec.steps?.length ?? 0;
    if (count === 0) return;
    clock.pause();
    clock.seekStep((currentFrame.stepIndex + 1) % count);
  }

  function prevStep(): void {
    const count = stack.current.spec.steps?.length ?? 0;
    if (count === 0) return;
    clock.pause();
    clock.seekStep((currentFrame.stepIndex - 1 + count) % count);
  }

  // Keyboard shortcuts when stage is focused
  const onKeyDown = (ev: KeyboardEvent) => {
    if ((ev.key === 'Escape' || ev.key === 'Backspace') && stack.depth > 0) {
      ev.preventDefault();
      pop();
    } else if (ev.key === ' ' && ev.target === stage) {
      ev.preventDefault();
      clock.toggle();
    } else if (ev.key === 'ArrowRight' && ev.target === stage) {
      ev.preventDefault();
      nextStep();
    } else if (ev.key === 'ArrowLeft' && ev.target === stage) {
      ev.preventDefault();
      prevStep();
    }
  };
  stage.addEventListener('keydown', onKeyDown);

  // Viewport IntersectionObserver (auto-pauses off-screen scenes to save CPU/battery)
  let observer: IntersectionObserver | null = null;
  let pausedByViewport = false;
  if (opts.observeVisibility !== false && typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (!visible && clock.isPlaying) {
          pausedByViewport = true;
          clock.pause();
        } else if (visible && pausedByViewport && mode === 'play') {
          pausedByViewport = false;
          clock.play();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(stage);
  }

  // Print settled-frame listener
  const onBeforePrint = () => {
    clock.pause();
    const prevMode = mode;
    mode = 'static';
    renderFrame(1, true);
    mode = prevMode;
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeprint', onBeforePrint);
  }

  function getState(): StageState {
    return {
      t: clock.progress,
      playing: clock.isPlaying,
      stepIndex: currentFrame.stepIndex,
      stepCount: currentFrame.stepCount,
      depth: stack.depth,
      breadcrumbs: stack.breadcrumbs,
      narrative: currentFrame.narrative,
    };
  }

  // Initial render
  rebuildBreadcrumbs();
  rebuildStepBar();
  updateChromeVisibility();
  updateRingIcon(mode === 'play', false);
  renderFrame(opts.initialT ?? 0, true);
  if (mode === 'play' && (stack.current.spec.steps?.length ?? 0) > 0) {
    clock.play();
  }

  return {
    play() {
      if (mode === 'static') return;
      clock.play();
    },
    pause() {
      clock.pause();
    },
    toggle() {
      if (mode === 'static') return;
      clock.toggle();
    },
    seek(t: number) {
      clock.seek(t);
    },
    seekStep(index: number, localFrac?: number) {
      clock.seekStep(index, localFrac);
    },
    nextStep,
    prevStep,
    drillInto,
    popTo,
    pop,
    goToTourStop,
    nextTourStop,
    prevTourStop,
    get tourLength() {
      return stack.root.tour?.length ?? 0;
    },
    setScene(nextSpec: SceneSpec) {
      tourIndex = 0;
      stack.reset(nextSpec);
      currentLayout = layoutScene(nextSpec, 0);
      rebuildBreadcrumbs();
      rebuildStepBar();
      updateChromeVisibility();
      clock.setSpec(nextSpec, false, 0);
      if (mode === 'play' && (nextSpec.steps?.length ?? 0) > 0) {
        clock.play();
      }
    },
    setMode(nextMode: StageMode) {
      mode = nextMode;
      stage.dataset.mode = nextMode;
      updateChromeVisibility();
      if (nextMode === 'static') {
        clock.pause();
        renderFrame(1, true);
      } else if (nextMode === 'paused') {
        clock.pause();
        renderFrame(clock.progress, true);
      } else {
        renderFrame(clock.progress, true);
        clock.play();
      }
    },
    setControls(nextControls: ControlsMode) {
      controls = nextControls;
      stage.dataset.controls = nextControls;
      updateChromeVisibility();
      if (controls === 'bar') updateStepBar(currentFrame);
    },
    getState,
    destroy() {
      clock.destroy();
      observer?.disconnect();
      if (captionSwapTimer !== null) window.clearTimeout(captionSwapTimer);
      if (flipTimer !== null) window.clearTimeout(flipTimer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeprint', onBeforePrint);
      }
      stage.removeEventListener('keydown', onKeyDown);
      ringBtn.removeEventListener('click', onRingClick);
      ringBtn.removeEventListener('pointerdown', onRingPointerDown);
      ringBtn.removeEventListener('pointermove', onRingPointerMove);
      ringBtn.removeEventListener('pointerup', finishRingPointer);
      ringBtn.removeEventListener('pointercancel', finishRingPointer);
      host.innerHTML = '';
    },
  };
}
