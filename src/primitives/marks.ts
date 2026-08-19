import { h, g, type Child, type VNode } from "../core/h";
import { round } from "../core/geom";
import { textWidth, type Marked } from "./types";

export interface PacketSpec extends Marked {
  x: number;
  y: number;
  label: string;
  /** Fixed width; otherwise sized to the label. */
  w?: number;
  h?: number;
}

/** A message in flight. Positioned by its centre, so tweening reads naturally. */
export function packet(spec: PacketSpec): VNode {
  const { key, x, y, label, tone, state, opacity } = spec;
  const w = spec.w ?? Math.max(30, textWidth(label) + 14);
  const height = spec.h ?? 17;
  return g(
    {
      key,
      class: `dio-packet${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x - w / 2)} ${round(y - height / 2)})`,
      "data-tone": tone,
      "data-state": state,
      opacity,
    },
    [
      h("rect", { key: "r", width: w, height, rx: 3 }),
      h("text", {
        key: "t",
        x: w / 2,
        y: height / 2,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        text: label,
      }),
    ],
  );
}

export interface PulseSpec extends Marked {
  x: number;
  y: number;
  r?: number;
  /** Trailing comet tail, in user units. 0 disables it. */
  trail?: number;
  /** Direction of travel in degrees, so the tail points backwards. */
  heading?: number;
}

/**
 * The travelling pulse: a spark dot with a glow, riding a wire.
 *
 * This is the one place the spark colour is allowed to appear, and the rule is
 * worth keeping — an accent that shows up in three places stops meaning
 * "look here". If a scene needs a second travelling thing, give it a `packet`.
 */
export function pulse(spec: PulseSpec): VNode {
  const { key, x, y, r = 5.5, trail = 0, heading = 0, tone, state, opacity } = spec;
  const parts: Child[] = [];
  if (trail > 0) {
    const rad = (heading * Math.PI) / 180;
    parts.push(
      h("line", {
        key: "tail",
        class: "dio-pulse-trail",
        x1: round(-Math.cos(rad) * trail),
        y1: round(-Math.sin(rad) * trail),
        x2: 0,
        y2: 0,
        "stroke-linecap": "round",
      }),
    );
  }
  parts.push(h("circle", { key: "dot", class: "dio-pulse-dot", r }));
  return g(
    {
      key,
      class: `dio-pulse${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x)} ${round(y)})`,
      "data-tone": tone,
      "data-state": state,
      opacity,
    },
    parts,
  );
}

export interface ChipSpec extends Marked {
  x: number;
  y: number;
  text: string;
  /**
   * `policy` is the blue identifier chip; `reason` is the warm chip used for
   * the predicate that cut something. Two families, so a reader can tell a
   * rule from a verdict without reading either.
   */
  variant?: "policy" | "reason";
  /** Inverts to a solid accent fill: this chip is the one now in force. */
  on?: boolean;
  anchor?: "start" | "middle";
  minW?: number;
}

/** A small labelled chip. Inverts to a solid fill when active, which is how a
 *  pipeline marks the stage currently running. */
export function chip(spec: ChipSpec): VNode {
  const { key, x, y, text, variant = "policy", on, anchor = "start", minW = 0, opacity } = spec;
  const w = Math.max(minW, textWidth(text) + 12);
  const height = 16;
  const left = anchor === "middle" ? x - w / 2 : x;
  return g(
    {
      key,
      class: `dio-chip${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(left)} ${round(y)})`,
      "data-variant": variant,
      "data-on": on ? "" : undefined,
      opacity,
    },
    [
      h("rect", { key: "r", width: round(w), height, rx: 4 }),
      h("text", {
        key: "t",
        x: round(w / 2),
        y: height / 2,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        text,
      }),
    ],
  );
}

export interface BadgeSpec extends Marked {
  x: number;
  y: number;
  text: string;
  /** Horizontal alignment of `x`. Default `start`. */
  anchor?: "start" | "middle";
}

/** A pill: a ref name, a status, a count. */
export function badge(spec: BadgeSpec): VNode {
  const { key, x, y, text, tone, state, anchor = "start", opacity } = spec;
  const w = textWidth(text) + 16;
  const height = 18;
  const left = anchor === "middle" ? x - w / 2 : x;
  return g(
    {
      key,
      class: `dio-badge${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(left)} ${round(y)})`,
      "data-tone": tone,
      "data-state": state,
      opacity,
    },
    [
      h("rect", { key: "r", width: w, height, rx: 3 }),
      h("text", {
        key: "t",
        x: w / 2,
        y: height / 2,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        text,
      }),
    ],
  );
}

export interface LabelSpec extends Marked {
  x: number;
  y: number;
  text: string;
  anchor?: "start" | "middle" | "end";
  /** `label` is the small tracked-out caps caption; `title` is heavier. */
  variant?: "label" | "title" | "mono";
}

/** Standalone type: column headings, axis captions, annotations. */
export function label(spec: LabelSpec): VNode {
  const { key, x, y, text, anchor = "start", variant = "label", tone, opacity } = spec;
  return h("text", {
    key,
    class: `dio-${variant}${spec.class ? ` ${spec.class}` : ""}`,
    x: round(x),
    y: round(y),
    "text-anchor": anchor,
    "data-tone": tone,
    opacity,
    text,
  });
}

export interface CounterSpec extends Marked {
  x: number;
  y: number;
  value: number | string;
  caption: string;
  anchor?: "start" | "middle" | "end";
}

/**
 * A big number with a caption. Counters are how a scene states its own claim:
 * "14 objects, 9 round trips" is the argument the picture is making.
 */
export function counter(spec: CounterSpec): VNode {
  const { key, x, y, value, caption, tone, anchor = "start", opacity } = spec;
  return g(
    {
      key,
      class: `dio-counter${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x)} ${round(y)})`,
      "data-tone": tone,
      opacity,
    },
    [
      h("text", { key: "v", class: "dio-counter-value", "text-anchor": anchor, text: String(value) }),
      h("text", { key: "c", class: "dio-counter-caption", y: 13, "text-anchor": anchor, text: caption }),
    ],
  );
}

export interface MeterSpec extends Marked {
  x: number;
  y: number;
  w: number;
  h?: number;
  /** 0..1. */
  value: number;
  label?: string;
}

/** A progress bar: fill level, queue depth, replication lag. */
export function meter(spec: MeterSpec): VNode {
  const { key, x, y, w, value, tone, label: text, opacity } = spec;
  const height = spec.h ?? 6;
  const filled = Math.max(0, Math.min(value, 1)) * w;
  return g(
    {
      key,
      class: `dio-meter${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x)} ${round(y)})`,
      "data-tone": tone,
      opacity,
    },
    [
      h("rect", { key: "track", class: "dio-meter-track", width: w, height, rx: height / 2 }),
      h("rect", {
        key: "fill",
        class: "dio-meter-fill",
        width: round(filled),
        height,
        rx: height / 2,
      }),
      text ? h("text", { key: "t", class: "dio-meter-label", x: 0, y: height + 10, text }) : null,
    ],
  );
}

export interface PhaseStripSpec extends Marked {
  x: number;
  y: number;
  w: number;
  phases: string[];
  /** Index of the phase currently in force. */
  active: number;
  h?: number;
}

/**
 * A segmented protocol strip. Reading a distributed protocol figure is mostly
 * asking "which phase am I in"; the strip answers that without the reader
 * having to decode packet colours.
 */
export function phaseStrip(spec: PhaseStripSpec): VNode {
  const { key, x, y, w, phases, active, opacity } = spec;
  const height = spec.h ?? 20;
  const gap = 4;
  const cell = (w - gap * (phases.length - 1)) / phases.length;
  const cells: Child[] = phases.map((name, i) =>
    g(
      {
        key: `p${i}`,
        class: "dio-phase",
        transform: `translate(${round(i * (cell + gap))} 0)`,
        "data-state": i === active ? "active" : i < active ? "done" : "pending",
      },
      [
        h("rect", { key: "r", width: round(cell), height, rx: 3 }),
        h("text", {
          key: "t",
          x: round(cell / 2),
          y: height / 2,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          text: name,
        }),
      ],
    ),
  );
  return g(
    {
      key,
      class: `dio-phase-strip${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x)} ${round(y)})`,
      opacity,
    },
    cells,
  );
}

export interface FrameSpec extends Marked {
  x: number;
  y: number;
  w: number;
  h: number;
  title?: string;
}

/** A titled region: groups nodes into a zone (a region, a tier, a machine). */
export function frame(spec: FrameSpec): VNode {
  const { key, x, y, w, h: height, title, tone, state, opacity } = spec;
  return g(
    {
      key,
      class: `dio-frame${spec.class ? ` ${spec.class}` : ""}`,
      transform: `translate(${round(x)} ${round(y)})`,
      "data-tone": tone,
      "data-state": state,
      opacity,
    },
    [
      h("rect", { key: "r", width: w, height, rx: 5 }),
      title ? h("text", { key: "t", class: "dio-frame-title", x: 9, y: 13, text: title }) : null,
    ],
  );
}
