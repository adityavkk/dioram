/** Geometry and easing helpers shared by primitives and scenes. */

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Side = "top" | "right" | "bottom" | "left" | "center";

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const lerpPoint = (a: Point, b: Point, t: number): Point => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
});

/** Map `t` from [from, to] onto [0, 1], clamped. Handy for staggering. */
export const phase = (t: number, from: number, to: number): number =>
  to <= from ? (t >= to ? 1 : 0) : clamp((t - from) / (to - from), 0, 1);

export const easeInOut = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);

export const easeIn = (t: number): number => t * t * t;

export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** A point on a rect's edge (or its centre). */
export function anchor(r: Rect, side: Side): Point {
  switch (side) {
    case "top":
      return { x: r.x + r.w / 2, y: r.y };
    case "bottom":
      return { x: r.x + r.w / 2, y: r.y + r.h };
    case "left":
      return { x: r.x, y: r.y + r.h / 2 };
    case "right":
      return { x: r.x + r.w, y: r.y + r.h / 2 };
    default:
      return center(r);
  }
}

/** Shrink a segment at both ends so an arrow does not touch the box. */
export function inset(a: Point, b: Point, startGap: number, endGap: number): [Point, Point] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return [
    { x: a.x + ux * startGap, y: a.y + uy * startGap },
    { x: b.x - ux * endGap, y: b.y - uy * endGap },
  ];
}

export interface PathResult {
  /** The `d` attribute. */
  d: string;
  /** Endpoint of the path, where an arrowhead belongs. */
  end: Point;
  /** Incoming angle at `end`, in degrees. */
  angle: number;
}

/**
 * A straight or gently curved connector.
 * `curve` bows the line perpendicular to its own direction, in user units, so
 * parallel edges between the same pair of nodes stay individually readable.
 */
export function linkPath(a: Point, b: Point, curve = 0): PathResult {
  if (curve === 0) {
    return {
      d: `M ${round(a.x)} ${round(a.y)} L ${round(b.x)} ${round(b.y)}`,
      end: b,
      angle: degrees(Math.atan2(b.y - a.y, b.x - a.x)),
    };
  }
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const control = { x: mid.x - (dy / len) * curve, y: mid.y + (dx / len) * curve };
  return {
    d: `M ${round(a.x)} ${round(a.y)} Q ${round(control.x)} ${round(control.y)} ${round(b.x)} ${round(b.y)}`,
    end: b,
    angle: degrees(Math.atan2(b.y - control.y, b.x - control.x)),
  };
}

/** An orthogonal (elbow) connector: out, across, in. */
export function elbowPath(a: Point, b: Point, axis: "h" | "v" = "h"): PathResult {
  const knee = axis === "h" ? { x: (a.x + b.x) / 2, y: a.y } : { x: a.x, y: (a.y + b.y) / 2 };
  const knee2 = axis === "h" ? { x: (a.x + b.x) / 2, y: b.y } : { x: b.x, y: (a.y + b.y) / 2 };
  const d = [
    `M ${round(a.x)} ${round(a.y)}`,
    `L ${round(knee.x)} ${round(knee.y)}`,
    `L ${round(knee2.x)} ${round(knee2.y)}`,
    `L ${round(b.x)} ${round(b.y)}`,
  ].join(" ");
  return { d, end: b, angle: degrees(Math.atan2(b.y - knee2.y, b.x - knee2.x)) };
}

/** Position along a `linkPath`, used to fly packets down a connector. */
export function pointOnLink(a: Point, b: Point, curve: number, t: number): Point {
  if (curve === 0) return lerpPoint(a, b, t);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const c = { x: mid.x - (dy / len) * curve, y: mid.y + (dx / len) * curve };
  const inv = 1 - t;
  return {
    x: inv * inv * a.x + 2 * inv * t * c.x + t * t * b.x,
    y: inv * inv * a.y + 2 * inv * t * c.y + t * t * b.y,
  };
}

export type Axis = "auto" | "h" | "v";

/** Pick the dominant axis of a run, so a connector leaves a box sensibly. */
const resolveAxis = (a: Point, b: Point, axis: Axis): "h" | "v" =>
  axis !== "auto" ? axis : Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? "h" : "v";

/** Control points for the house S-curve: tangents leave along the dominant axis. */
export function bezierControls(a: Point, b: Point, axis: Axis = "auto"): [Point, Point] {
  if (resolveAxis(a, b, axis) === "h") {
    const d = Math.max(30, Math.abs(b.x - a.x) * 0.45);
    return [
      { x: a.x + d, y: a.y },
      { x: b.x - d, y: b.y },
    ];
  }
  const d = Math.max(26, Math.abs(b.y - a.y) * 0.45);
  return [
    { x: a.x, y: a.y + d },
    { x: b.x, y: b.y - d },
  ];
}

/**
 * A cubic S-curve. This is the house connector: it reads as a routed circuit
 * rather than a graph edge, and it leaves and enters boxes square-on, which
 * keeps arrowheads legible without any orthogonal elbow bookkeeping.
 */
export function bezierPath(a: Point, b: Point, axis: Axis = "auto"): PathResult {
  const [c1, c2] = bezierControls(a, b, axis);
  return {
    d: `M ${round(a.x)} ${round(a.y)} C ${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(b.x)} ${round(b.y)}`,
    end: b,
    angle: degrees(Math.atan2(b.y - c2.y, b.x - c2.x)),
  };
}

/** Position along a cubic, for flying a pulse or packet down the wire. */
export function pointOnBezier(a: Point, b: Point, t: number, axis: Axis = "auto"): Point {
  const [c1, c2] = bezierControls(a, b, axis);
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
    y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
  };
}

/** Lay `count` items out in a column, centred on `cy`. */
export function column(cy: number, count: number, gap: number): number[] {
  const span = (count - 1) * gap;
  return Array.from({ length: count }, (_, i) => cy - span / 2 + i * gap);
}

/** Lay `count` items out in rows of `perRow`. */
export function grid(
  origin: Point,
  count: number,
  perRow: number,
  dx: number,
  dy: number,
): Point[] {
  return Array.from({ length: count }, (_, i) => ({
    x: origin.x + (i % perRow) * dx,
    y: origin.y + Math.floor(i / perRow) * dy,
  }));
}

const degrees = (rad: number): number => (rad * 180) / Math.PI;

export const round = (n: number): number => Math.round(n * 100) / 100;
