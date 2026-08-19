import { h, g, type Child, type VNode } from "../core/h";
import { inset, linkPath, elbowPath, bezierPath, round, type Axis, type Point } from "../core/geom";
import type { Marked } from "./types";

export interface EdgeSpec extends Marked {
  from: Point;
  to: Point;
  variant?: "solid" | "dashed" | "lane";
  /** Draw an arrowhead at `to`. Default true. */
  arrow?: boolean;
  /**
   * Routing. `curve` is the house S-curve and the default: tangents leave
   * along the dominant axis, so a connector reads as routed rather than
   * ruled. `line` is a straight run, `elbow` is right-angled.
   */
  route?: "curve" | "line" | "elbow";
  /** Which way the curve leaves the source. Default: the dominant axis. */
  axis?: Axis;
  /** Perpendicular bow for `line` routing, separating parallel edges. */
  bow?: number;
  /** Elbow direction when `route: "elbow"`. */
  elbow?: "h" | "v";
  /** Clearance at each end so the line never touches a box. */
  gap?: [number, number];
  /**
   * Draw-on progress, 0..1. Implemented with `pathLength="1"` so the dash
   * maths is normalised and needs no DOM measurement.
   */
  progress?: number;
  /** Thicker, rounded, accent-toned: the wire currently carrying traffic. */
  hot?: boolean;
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
    key, from, to, variant = "solid", arrow = true, route = "curve", axis = "auto",
    bow = 0, elbow, gap = [0, 0], tone, state, label, labelAt = 0.5, progress, hot, opacity,
  } = spec;

  const [a, b] = inset(from, to, gap[0] ?? 0, gap[1] ?? 0);
  const path =
    route === "elbow"
      ? elbowPath(a, b, elbow ?? "h")
      : route === "line"
        ? linkPath(a, b, bow)
        : bezierPath(a, b, axis);

  const drawing = progress !== undefined && progress < 1;

  const parts: Child[] = [
    h("path", {
      key: "line",
      class: "dio-edge",
      "data-variant": variant,
      d: path.d,
      pathLength: drawing ? 1 : undefined,
      "stroke-dasharray": drawing ? 1 : undefined,
      "stroke-dashoffset": drawing ? round(1 - (progress ?? 1)) : undefined,
    }),
  ];

  if (arrow && !drawing) {
    parts.push(
      h("polygon", {
        key: "head",
        class: "dio-edge-arrow",
        points: "0 0, 7.5 3, 0 6",
        transform: `translate(${round(path.end.x)} ${round(path.end.y)}) rotate(${round(path.angle)}) translate(-7.5 -3)`,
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
        y: round(mid.y) - 7,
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
      "data-hot": hot ? "" : undefined,
      opacity,
    },
    parts,
  );
}

export interface LaneSpec extends Marked {
  from: Point;
  to: Point;
  route?: "curve" | "line" | "elbow";
  axis?: Axis;
  label?: string;
}

/** A dashed background wire: the route a pulse will travel, drawn at rest. */
export function lane(spec: LaneSpec): VNode {
  return edge({ ...spec, variant: "lane", arrow: false });
}
