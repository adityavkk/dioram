import type { DioramSceneElement } from './element';

export interface CueBridgeOptions {
  /** Force settled static frames when URL includes ?still (default true). */
  respectStillQuery?: boolean;
  /** Sync Cue .fragment reveal count on a slide to step or tour index (default true). */
  syncFragments?: boolean;
}

/**
 * Lightweight integration bridge for Cue HTML and Astro slide decks.
 * - Pauses off-slide <dioram-scene> figures and resumes when active.
 * - Forces static settled frames under ?still, Overview thumbnails, and print mode.
 * - Maps Cue click .fragment reveals to guided clicker tours (data-cue-tour) or steps (data-cue-fragments).
 * - Captures Escape / Backspace to zoom out of nested Dioram subgraphs before Cue handles them.
 */
export function attachCueDeck(root: Document | HTMLElement = document, opts: CueBridgeOptions = {}): () => void {
  const respectStill = opts.respectStillQuery !== false;
  const syncFragments = opts.syncFragments !== false;
  const isStill =
    respectStill && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('still');

  // Track last applied sync signature per element so syncSlide is strictly idempotent
  const lastSync = new WeakMap<DioramSceneElement, string>();

  const syncSlide = (slide: Element) => {
    const isActive = slide.classList.contains('is-active');
    const isOverview = Boolean(slide.closest('.ov-thumb, .ov-grid, dialog'));
    const isStatic = isStill || isOverview;
    const revealed = slide.querySelectorAll('.fragment:not(.is-pending)').length;
    const diagrams = Array.from(slide.querySelectorAll('dioram-scene')) as DioramSceneElement[];

    for (const el of diagrams) {
      const stage = el.stage;
      if (!stage) continue;

      const sig = `${isActive ? 1 : 0}:${isStatic ? 1 : 0}:${revealed}`;
      if (lastSync.get(el) === sig) continue;
      lastSync.set(el, sig);

      if (isStatic) {
        stage.setMode('static');
        continue;
      }

      if (!isActive) {
        stage.pause();
        continue;
      }

      if (syncFragments && el.hasAttribute('data-cue-tour') && stage.tourLength > 0) {
        stage.setMode('play');
        stage.goToTourStop(revealed);
      } else if (syncFragments && el.hasAttribute('data-cue-fragments')) {
        stage.setMode('paused');
        stage.seekStep(revealed, 0.54);
      } else if (el.getAttribute('mode') !== 'paused' && el.getAttribute('mode') !== 'static') {
        stage.setMode('play');
      }
    }
  };

  const slides = Array.from(root.querySelectorAll('.slide'));
  slides.forEach(syncSlide);

  const observer = new MutationObserver((mutations) => {
    const dirtySlides = new Set<Element>();
    for (const m of mutations) {
      const el = m.target instanceof Element ? m.target : null;
      if (!el) continue;
      // Ignore all internal Dioram DOM mutations (FLIP transitions, caption swaps, etc.)
      if (el.closest('dioram-scene')) continue;
      if (!el.classList.contains('slide') && !el.classList.contains('fragment')) continue;
      const slide = el.closest('.slide');
      if (slide) dirtySlides.add(slide);
    }
    dirtySlides.forEach(syncSlide);
  });

  for (const slide of slides) {
    observer.observe(slide, {
      attributes: true,
      attributeFilter: ['class'],
      subtree: true,
    });
  }

  // Capture Escape / Backspace to zoom out of nested Dioram subgraphs on the active slide before Cue handles them.
  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape' && ev.key !== 'Backspace') return;
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    const active = root.querySelector('.slide.is-active');
    if (!active) return;
    const diagrams = Array.from(active.querySelectorAll('dioram-scene')) as DioramSceneElement[];
    for (const el of diagrams) {
      const st = el.stage;
      if (st && st.getState().depth > 0) {
        ev.preventDefault();
        ev.stopPropagation();
        st.pop();
        return;
      }
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown, true);
  }

  return () => {
    observer.disconnect();
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', onKeyDown, true);
    }
  };
}
