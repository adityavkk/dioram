import type { CrowKind } from '../ir/types';

export interface Point {
  x: number;
  y: number;
}

export interface RoutePath {
  d: string;
  length: number;
  start: Point;
  end: Point;
  startAngle: number;
  endAngle: number;
  /** Samples a point at normalized u. Supports u < 0 and u > 1 via tangent extension for border clipping. */
  pointAt(u: number): Point;
  angleAt(u: number): number;
  labelPoint(at?: number): Point;
}

export const r1 = (n: number): number => Math.round(n * 10) / 10;

export function dist(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOut(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

export function easeOut(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function applyEase(t: number, kind: 'linear' | 'easeInOut' | 'easeOut' = 'easeInOut'): number {
  if (kind === 'linear') return clamp(t, 0, 1);
  if (kind === 'easeOut') return easeOut(t);
  return easeInOut(t);
}

// ── Straight Segment ──────────────────────────────────────────────────────────

export function straightPath(a: Point, b: Point): RoutePath {
  const length = Math.max(1, dist(a, b));
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const d = `M${r1(a.x)},${r1(a.y)} L${r1(b.x)},${r1(b.y)}`;
  return {
    d,
    length,
    start: a,
    end: b,
    startAngle: angle,
    endAngle: angle,
    pointAt(u: number) {
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    },
    angleAt() {
      return angle;
    },
    labelPoint(at = 0.5) {
      return { x: lerp(a.x, b.x, at), y: lerp(a.y, b.y, at) };
    },
  };
}

// ── Rounded Orthogonal Route (exact arc-length sampling) ──────────────────────

interface PathSeg {
  length: number;
  pointAt(t: number): Point;
  angleAt(t: number): number;
}

function lineSeg(a: Point, b: Point): PathSeg {
  const length = Math.max(0.001, dist(a, b));
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  return {
    length,
    pointAt: (t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }),
    angleAt: () => ang,
  };
}

function quadSeg(p0: Point, p1: Point, p2: Point): PathSeg {
  // Approximate length with 6-chord sum (tight for 10px fillets)
  let len = 0;
  let prev = p0;
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const mt = 1 - t;
    const cur = {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
    };
    len += dist(prev, cur);
    prev = cur;
  }
  return {
    length: Math.max(0.001, len),
    pointAt(t) {
      const mt = 1 - t;
      return {
        x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
        y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
      };
    },
    angleAt(t) {
      const dx = 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
      const dy = 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
      return Math.atan2(dy, dx);
    },
  };
}

function buildSegmentedRoute(d: string, segs: PathSeg[], start: Point, end: Point): RoutePath {
  const total = Math.max(1, segs.reduce((s, seg) => s + seg.length, 0));
  const startAngle = segs[0]!.angleAt(0);
  const endAngle = segs[segs.length - 1]!.angleAt(1);

  const pointAt = (u: number): Point => {
    if (u < 0) {
      const extra = -u * total;
      return {
        x: start.x - Math.cos(startAngle) * extra,
        y: start.y - Math.sin(startAngle) * extra,
      };
    }
    if (u > 1) {
      const extra = (u - 1) * total;
      return {
        x: end.x + Math.cos(endAngle) * extra,
        y: end.y + Math.sin(endAngle) * extra,
      };
    }
    let target = u * total;
    for (const seg of segs) {
      if (target <= seg.length || seg === segs[segs.length - 1]) {
        return seg.pointAt(clamp(target / seg.length, 0, 1));
      }
      target -= seg.length;
    }
    return end;
  };

  const angleAt = (u: number): number => {
    if (u <= 0) return startAngle;
    if (u >= 1) return endAngle;
    let target = u * total;
    for (const seg of segs) {
      if (target <= seg.length || seg === segs[segs.length - 1]) {
        return seg.angleAt(clamp(target / seg.length, 0, 1));
      }
      target -= seg.length;
    }
    return endAngle;
  };

  return {
    d,
    length: total,
    start,
    end,
    startAngle,
    endAngle,
    pointAt,
    angleAt,
    labelPoint(at = 0.5) {
      return pointAt(at);
    },
  };
}

export function orthoPath(pts: Point[], radius = 10): RoutePath {
  if (pts.length < 2) return straightPath({ x: 0, y: 0 }, { x: 1, y: 0 });
  if (pts.length === 2) return straightPath(pts[0]!, pts[1]!);

  const segs: PathSeg[] = [];
  let cursor = pts[0]!;
  let d = `M${r1(cursor.x)},${r1(cursor.y)}`;

  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const d1 = dist(p0, p1);
    const d2 = dist(p1, p2);
    if (d1 < 0.5 || d2 < 0.5) continue;
    const k = Math.min(radius, d1 / 2, d2 / 2);
    const a: Point = {
      x: p1.x + ((p0.x - p1.x) * k) / d1,
      y: p1.y + ((p0.y - p1.y) * k) / d1,
    };
    const b: Point = {
      x: p1.x + ((p2.x - p1.x) * k) / d2,
      y: p1.y + ((p2.y - p1.y) * k) / d2,
    };
    if (dist(cursor, a) > 0.1) {
      segs.push(lineSeg(cursor, a));
      d += ` L${r1(a.x)},${r1(a.y)}`;
    }
    segs.push(quadSeg(a, p1, b));
    d += ` Q${r1(p1.x)},${r1(p1.y)} ${r1(b.x)},${r1(b.y)}`;
    cursor = b;
  }

  const end = pts[pts.length - 1]!;
  segs.push(lineSeg(cursor, end));
  d += ` L${r1(end.x)},${r1(end.y)}`;

  return buildSegmentedRoute(d, segs, pts[0]!, end);
}

// ── Cubic Horizontal-Tangent Fan Curve ────────────────────────────────────────

export function curvePath(a: Point, b: Point, bend = 0.5): RoutePath {
  const mx = a.x + (b.x - a.x) * bend;
  const c1: Point = { x: mx, y: a.y };
  const c2: Point = { x: mx, y: b.y };
  const d = `M${r1(a.x)},${r1(a.y)} C${r1(c1.x)},${r1(c1.y)} ${r1(c2.x)},${r1(c2.y)} ${r1(b.x)},${r1(b.y)}`;

  const sample = (t: number): Point => {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * a.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * b.x,
      y: mt * mt * mt * a.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * b.y,
    };
  };

  const tangent = (t: number): number => {
    const mt = 1 - t;
    const dx =
      3 * mt * mt * (c1.x - a.x) + 6 * mt * t * (c2.x - c1.x) + 3 * t * t * (b.x - c2.x);
    const dy =
      3 * mt * mt * (c1.y - a.y) + 6 * mt * t * (c2.y - c1.y) + 3 * t * t * (b.y - c2.y);
    return Math.atan2(dy, dx);
  };

  // Precompute arc-length lookup table for uniform speed
  const steps = 24;
  const lut: number[] = [0];
  let prev = a;
  for (let i = 1; i <= steps; i++) {
    const cur = sample(i / steps);
    lut.push(lut[i - 1]! + dist(prev, cur));
    prev = cur;
  }
  const length = Math.max(1, lut[steps]!);
  const startAngle = tangent(0.001);
  const endAngle = tangent(0.999);

  const uToT = (u: number): number => {
    const target = clamp(u, 0, 1) * length;
    for (let i = 1; i <= steps; i++) {
      if (lut[i]! >= target) {
        const segLen = Math.max(0.0001, lut[i]! - lut[i - 1]!);
        const frac = (target - lut[i - 1]!) / segLen;
        return (i - 1 + frac) / steps;
      }
    }
    return 1;
  };

  return {
    d,
    length,
    start: a,
    end: b,
    startAngle,
    endAngle,
    pointAt(u: number) {
      if (u < 0) {
        const extra = -u * length;
        return { x: a.x - Math.cos(startAngle) * extra, y: a.y - Math.sin(startAngle) * extra };
      }
      if (u > 1) {
        const extra = (u - 1) * length;
        return { x: b.x + Math.cos(endAngle) * extra, y: b.y + Math.sin(endAngle) * extra };
      }
      return sample(uToT(u));
    },
    angleAt(u: number) {
      if (u <= 0) return startAngle;
      if (u >= 1) return endAngle;
      return tangent(uToT(u));
    },
    labelPoint(at = 0.5) {
      return sample(uToT(at));
    },
  };
}

// ── Bowed Quadratic Arc (clean bidirectional statechart transitions) ──────────

export function arcPath(a: Point, b: Point, bow = 32): RoutePath {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const chord = Math.max(1, Math.hypot(dx, dy));
  // Unit perpendicular normal rotated -90deg (above a left->right chord when bow > 0)
  const nx = dy / chord;
  const ny = -dx / chord;
  // Control point at 2*bow pulls apex (t=0.5) exactly `bow` pixels off chord!
  const ctrl: Point = {
    x: (a.x + b.x) / 2 + nx * bow * 2,
    y: (a.y + b.y) / 2 + ny * bow * 2,
  };
  const d = `M${r1(a.x)},${r1(a.y)} Q${r1(ctrl.x)},${r1(ctrl.y)} ${r1(b.x)},${r1(b.y)}`;
  const seg = quadSeg(a, ctrl, b);
  return buildSegmentedRoute(d, [seg], a, b);
}

// ── Self-Loop Stadium U-Arch (top, bottom, right, left) ───────────────────────

export function selfLoopPath(
  anchorX: number,
  anchorY: number,
  span = 54,
  legH = 26,
  side: 'top' | 'bottom' | 'right' | 'left' = 'top',
): RoutePath {
  const r = span / 2;

  if (side === 'right' || side === 'left') {
    const dir = side === 'right' ? 1 : -1;
    const y1 = anchorY - r;
    const y2 = anchorY + r;
    const arcX = anchorX + dir * legH;
    const sweep = side === 'right' ? 1 : 0;
    const d = `M${r1(anchorX)},${r1(y1)} L${r1(arcX)},${r1(y1)} A${r1(r)},${r1(r)} 0 0 ${sweep} ${r1(arcX)},${r1(y2)} L${r1(anchorX)},${r1(y2)}`;

    const arcLen = Math.PI * r;
    const leg1 = lineSeg({ x: anchorX, y: y1 }, { x: arcX, y: y1 });
    const leg2 = lineSeg({ x: arcX, y: y2 }, { x: anchorX, y: y2 });
    const arcSeg: PathSeg = {
      length: arcLen,
      pointAt(t: number) {
        const theta = side === 'right' ? -Math.PI / 2 + t * Math.PI : -Math.PI / 2 - t * Math.PI;
        return { x: arcX + r * Math.cos(theta), y: anchorY + r * Math.sin(theta) };
      },
      angleAt(t: number) {
        const theta = side === 'right' ? -Math.PI / 2 + t * Math.PI : -Math.PI / 2 - t * Math.PI;
        return side === 'right' ? theta + Math.PI / 2 : theta - Math.PI / 2;
      },
    };
    const base = buildSegmentedRoute(d, [leg1, arcSeg, leg2], { x: anchorX, y: y1 }, { x: anchorX, y: y2 });
    return {
      ...base,
      labelPoint() {
        return { x: arcX + dir * (r + 12), y: anchorY + 4 };
      },
    };
  }

  const x1 = anchorX - r;
  const x2 = anchorX + r;
  const dir = side === 'top' ? -1 : 1;
  const arcY = anchorY + dir * legH;
  const sweep = side === 'top' ? 1 : 0;

  const d = `M${r1(x1)},${r1(anchorY)} L${r1(x1)},${r1(arcY)} A${r1(r)},${r1(r)} 0 0 ${sweep} ${r1(x2)},${r1(arcY)} L${r1(x2)},${r1(anchorY)}`;

  const arcLen = Math.PI * r;
  const leg1 = lineSeg({ x: x1, y: anchorY }, { x: x1, y: arcY });
  const leg2 = lineSeg({ x: x2, y: arcY }, { x: x2, y: anchorY });
  const arcSeg: PathSeg = {
    length: arcLen,
    pointAt(t: number) {
      const theta = side === 'top' ? Math.PI + t * Math.PI : Math.PI - t * Math.PI;
      return {
        x: anchorX + r * Math.cos(theta),
        y: arcY + r * Math.sin(theta),
      };
    },
    angleAt(t: number) {
      const theta = side === 'top' ? Math.PI + t * Math.PI : Math.PI - t * Math.PI;
      return side === 'top' ? theta + Math.PI / 2 : theta - Math.PI / 2;
    },
  };

  const base = buildSegmentedRoute(d, [leg1, arcSeg, leg2], { x: x1, y: anchorY }, { x: x2, y: anchorY });
  return {
    ...base,
    labelPoint() {
      return { x: anchorX, y: arcY + dir * (r + 14) };
    },
  };
}

// ── Arrowheads, Longhand Primitives & Helpers ─────────────────────────────────

/** Filled solid isosceles triangle arrowhead with tip flush against target boundary. */
export function arrowHeadPoints(tip: Point, angle: number, len = 8.5, halfBase = 3.6): string {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const bx = tip.x - len * cos;
  const by = tip.y - len * sin;
  const p1: Point = { x: bx - halfBase * sin, y: by + halfBase * cos };
  const p2: Point = { x: bx + halfBase * sin, y: by - halfBase * cos };
  return `${r1(tip.x)},${r1(tip.y)} ${r1(p1.x)},${r1(p1.y)} ${r1(p2.x)},${r1(p2.y)}`;
}

/** Single-stroke headed path (Longhand kit.mjs style for static draw-on). */
export function headedPath(p: RoutePath, size = 7): string {
  const { x, y } = p.end;
  const a = p.endAngle;
  const b1: Point = { x: x - size * Math.cos(a - 0.45), y: y - size * Math.sin(a - 0.45) };
  const b2: Point = { x: x - size * Math.cos(a + 0.45), y: y - size * Math.sin(a + 0.45) };
  return `${p.d} L${r1(b1.x)},${r1(b1.y)} M${r1(x)},${r1(y)} L${r1(b2.x)},${r1(b2.y)}`;
}

/** Flat-topped hexagon points for Longhand agent glyph. */
export function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${r1(cx + r * Math.cos(a))},${r1(cy + r * Math.sin(a))}`;
  }).join(' ');
}

/** Crow's-foot entity-relationship cardinality end (from Longhand kit.mjs). */
export function crowFootPath(x: number, y: number, kind: CrowKind, angleIntoEntity: number): string {
  const cos = Math.cos(angleIntoEntity);
  const sin = Math.sin(angleIntoEntity);
  const P = (along: number, across: number): Point => ({
    x: x + along * cos - across * sin,
    y: y + along * sin + across * cos,
  });
  const L = (a: Point, b: Point) => `M${r1(a.x)},${r1(a.y)} L${r1(b.x)},${r1(b.y)}`;
  const bar = (k: number) => L(P(-k, -7), P(-k, 7));
  const foot = L(P(-12, 0), P(0, -7)) + L(P(-12, 0), P(0, 0)) + L(P(-12, 0), P(0, 7));
  const ring = (k: number) => {
    const c = P(-k, 0);
    return `M${r1(c.x - 4.5)},${r1(c.y)} a4.5,4.5 0 1,0 9,0 a4.5,4.5 0 1,0 -9,0`;
  };
  switch (kind) {
    case 'one':
      return `${bar(6)} ${bar(11)}`;
    case 'many':
      return `${foot} ${bar(16)}`;
    case 'zmany':
      return `${foot} ${ring(20)}`;
    case 'zone':
      return `${bar(7)} ${ring(16)}`;
  }
}

/** Deterministic PRNG (Mulberry32) for procedural diagrams. */
export function rng(seed = 7): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
