import { h, g, type Child, type VNode } from "../core/h";
import { inset, linkPath, elbowPath, round, type Point } from "../core/geom";
import type { Marked } from "./types";

export interface EdgeSpec extends Marked {
  from: Point;
  to: Point;
  variant?: "solid" | "dashed" | "lane";
  /** Draw an arrowhead at `to`. Default true. */
  arrow?: boolean;
  /** Perpendicular bow, in user units. Separates parallel edges. */
  curve?: number;
  /** Right-angle routing instead of a straight run. */
  elbow?: "h" | "v";
  /** Clearance at each end so the line never touches a box. */
  gap?: [number, number];
  label?: string;
  /** Where the label sits along the line, 0..1. Default 0.5. */
  labelAt?: number;
}

/**
 * A connector. The arrowhead is a polygon rotated to the path's incoming angle
 * rather than an SVG `marker`, because markers cannot inherit the edge's tone
 * through CSS custom properties in every engine, and the whole kit depends on
 * tone being a styling decision.
 */
export function edge(spec: EdgeSpec): VNode {
  const {
    key, from, to, variant = "solid", arrow = true, curve = 0, elbow,
    gap = [0, 0], tone, state, label, labelAt = 0.5, opacity,
  } = spec;

  const [a, b] = inset(from, to, gap[0] ?? 0, gap[1] ?? 0);
  const path = elbow ? elbowPath(a, b, elbow) : linkPath(a, b, curve);

  const parts: Child[] = [
    h("path", { key: "line", class: "dio-edge", "data-variant": variant, d: path.d }),
  ];

  if (arrow) {
    parts.push(
      h("polygon", {
        key: "head",
        class: "dio-edge-arrow",
        points: "0 0, 8 3, 0 6",
        transform: `translate(${round(path.end.x)} ${round(path.end.y)}) rotate(${round(path.angle)}) translate(-8 -3)`,
      }),
    );
  }

  if (label) {
    const mid = {
      x: a.x + (b.x - a.x) * labelAt,
      y: a.y + (b.y - a.y) * labelAt,
    };
    parts.push(
      h("text", {
        key: "label",
        class: "dio-edge-label",
        x: round(mid.x),
        y: round(mid.y) - 6,
        "text-anchor": "middle",
        text: label,
      }),
    );
  }

  return g(
    {
      key,
      class: `dio-edge-group${spec.class ? ` ${spec.class}` : ""}`,
      "data-tone": tone,
      "data-state": state,
      opacity,
    },
    parts,
  );
}

export interface LaneSpec extends Marked {
  from: Point;
  to: Point;
  label?: string;
}

/** A dashed background lane: the wire a packet will travel down. */
export function lane(spec: LaneSpec): VNode {
  return edge({ ...spec, variant: "lane", arrow: false });
}
