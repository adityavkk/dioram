import type { SceneSpec } from '../ir/types';
import { layoutScene } from '../layout/solver';
import { renderSceneSVG } from '../primitives/renderer';
import { renderToString } from '../primitives/vdom';
import { evaluateScene, evaluateSettled, stepStartT } from '../timeline/evaluate';

export interface StaticRenderOptions {
  /** Normalized progress t ∈ [0, 1]. If omitted, renders the canonical settled frame. */
  t?: number;
  /** Render a specific step index (with optional local progress, default 0.55). */
  step?: number;
  /** Depth level for rendering a nested subgraph standalone (default 0). */
  depth?: number;
  /** Optional prefix for SVG clipPath IDs to avoid collisions across multiple figures on one page. */
  clipPrefix?: string;
}

/**
 * Pure zero-DOM static SVG renderer for Astro SSR, print/PDF, Markdown, and headless tests.
 * Defaults to the settled final frame (honoring Longhand's settled-frame-first invariant).
 */
export function renderStaticSVG(spec: SceneSpec, opts: StaticRenderOptions = {}): string {
  const depth = opts.depth ?? 0;
  const layout = layoutScene(spec, depth);
  let frame;
  if (opts.t !== undefined) {
    frame = evaluateScene(spec, opts.t);
  } else if (opts.step !== undefined) {
    frame = evaluateScene(spec, stepStartT(spec, opts.step) + 0.05);
  } else {
    frame = evaluateSettled(spec);
  }
  const vnode = renderSceneSVG(spec, layout, frame, undefined, opts.clipPrefix ?? 'dio-ssr');
  return renderToString(vnode);
}
