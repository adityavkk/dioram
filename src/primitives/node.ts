import { h, g, type Child, type VNode } from "../core/h";
import type { Marked } from "./types";

export interface NodeSpec extends Marked {
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
  subtitle?: string;
  /** Semantic role, e.g. `store` / `coordinator` / `replica`. Styles may key off it. */
  kind?: string;
  headerHeight?: number;
  /** Body content, positioned relative to the node's top-left (below the header). */
  children?: Child[];
  onClick?: () => void;
}

/**
 * A titled box: the workhorse. Header rule and mono title mirror the way a
 * system diagram labels a component, so a node reads as a thing with a name
 * rather than a rectangle with text near it.
 */
export function node(spec: NodeSpec): VNode {
  const {
    key, x, y, w, h: height, title, subtitle, kind, state, tone,
    headerHeight, children = [], opacity, onClick,
  } = spec;
  const hasHeader = Boolean(title);
  const headH = headerHeight ?? (subtitle ? 30 : 22);

  const parts: Child[] = [
    h("rect", { key: "frame", class: "dio-node", width: w, height, rx: "var(--dio-node-radius)" }),
  ];

  if (hasHeader) {
    parts.push(
      h("path", {
        key: "header",
        class: "dio-node-header",
        d: `M 0 4 A 4 4 0 0 1 4 0 L ${w - 4} 0 A 4 4 0 0 1 ${w} 4 L ${w} ${headH} L 0 ${headH} Z`,
      }),
      h("line", { key: "rule", class: "dio-node-header-rule", x1: 0, y1: headH, x2: w, y2: headH }),
      h("text", {
        key: "title",
        class: "dio-node-title",
        x: 8,
        y: subtitle ? 12 : headH / 2,
        "dominant-baseline": subtitle ? "auto" : "central",
        text: title,
      }),
    );
    if (subtitle) {
      parts.push(
        h("text", { key: "subtitle", class: "dio-node-subtitle", x: 8, y: 24, text: subtitle }),
      );
    }
  }

  if (children.length > 0) {
    parts.push(
      g({ key: "body", class: "dio-node-body", transform: `translate(0 ${hasHeader ? headH : 0})` }, children),
    );
  }

  return g(
    {
      key,
      class: `dio-node-group${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${x} ${y})`,
      "data-kind": kind,
      "data-state": state,
      "data-tone": tone,
      "data-interactive": onClick ? "" : undefined,
      opacity,
      tabindex: onClick ? 0 : undefined,
      on: onClick
        ? {
            click: onClick,
            keydown: (e) => {
              const key = (e as KeyboardEvent).key;
              if (key === "Enter" || key === " ") {
                e.preventDefault();
                onClick();
              }
            },
          }
        : undefined,
    },
    parts,
  );
}

export interface SlotSpec extends Marked {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  /** Dotted outline: a thing that is expected but not yet here. */
  placeholder?: boolean;
}

/**
 * A small labelled cell — log entry, cache slot, object placeholder. Its
 * `placeholder` variant is the one that carries most of the narrative weight:
 * a dashed box says "we know this exists, we have not fetched it".
 */
export function slot(spec: SlotSpec): VNode {
  const { key, x, y, w, h: height, label, tone, state, placeholder, opacity } = spec;
  return g(
    {
      key,
      class: `dio-slot${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${x} ${y})`,
      "data-tone": tone,
      "data-state": state,
      "data-placeholder": placeholder ? "" : undefined,
      opacity,
    },
    [
      h("rect", { key: "r", width: w, height, rx: 3 }),
      label
        ? h("text", {
            key: "t",
            x: w / 2,
            y: height / 2,
            "text-anchor": "middle",
            "dominant-baseline": "central",
            text: label,
          })
        : null,
    ],
  );
}
