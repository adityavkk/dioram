/** Shared vocabulary for the primitive kit. */

export type Tone = "neutral" | "accent" | "ok" | "wait" | "risk" | "info" | "muted";

/**
 * Primitives never take colours. They take a *tone* and a *state*, which land
 * on the element as data attributes; the stylesheet maps those to tokens. That
 * indirection is what makes a diagram themeable and what keeps "risk is red"
 * a single decision instead of one per figure.
 */
export interface Marked {
  key: string;
  tone?: Tone;
  /** Free-form lifecycle state, e.g. `pending` / `active` / `visited`. */
  state?: string;
  /** Extra class names, appended after the primitive's own. */
  class?: string;
  /** Opacity multiplier, for fade-in driven by step progress. */
  opacity?: number;
}

/** Approximate advance width of the mono label face, in user units per char. */
export const CHAR_W = 5.95;

export const textWidth = (text: string, size = 9.5): number =>
  text.length * CHAR_W * (size / 9.5);
