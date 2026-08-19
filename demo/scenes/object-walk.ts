/**
 * Scene 1 — Round trips dominate.
 *
 * A content-addressed store holds an object graph. You can only learn an
 * object's children by fetching the object, so a naive client walks the graph
 * one blocking GET at a time. The batched client asks for a whole frontier per
 * round trip. Same bytes, same objects, a quarter of the wall time — and the
 * latency slider is what makes that land, because the two modes only diverge
 * when a round trip actually costs something.
 */

import {
  defineScene, badge, counter, edge, label, lane, node, packet, slot,
  easeInOut, phase, lerp, type Params,
} from "../../src";

interface Obj {
  id: string;
  kind: "commit" | "tree" | "blob";
  level: number;
  x: number;
  y: number;
  deps: string[];
}

const SLOT_W = 64;
const SLOT_H = 26;

/** Explicit layout: a hand-placed DAG reads better than an auto-layout here. */
const OBJECTS: Obj[] = [
  { id: "c8f3", kind: "commit", level: 0, x: 178, y: 70, deps: ["t01", "c7a1"] },
  { id: "t01", kind: "tree", level: 1, x: 106, y: 158, deps: ["b1a2", "t14"] },
  { id: "c7a1", kind: "commit", level: 1, x: 250, y: 158, deps: ["t02"] },
  { id: "b1a2", kind: "blob", level: 2, x: 34, y: 246, deps: [] },
  { id: "t14", kind: "tree", level: 2, x: 178, y: 246, deps: ["b3f0"] },
  { id: "t02", kind: "tree", level: 2, x: 322, y: 246, deps: ["b4c1"] },
  { id: "b3f0", kind: "blob", level: 3, x: 178, y: 334, deps: [] },
  { id: "b4c1", kind: "blob", level: 3, x: 322, y: 334, deps: [] },
];

const BY_ID = new Map(OBJECTS.map((o) => [o.id, o]));
const at = (id: string): Obj => BY_ID.get(id) as Obj;

const TONE = { commit: "accent", tree: "info", blob: "muted" } as const;

/** Where each object lives inside the store box: two columns of four. */
const STORE_SLOTS = new Map(
  OBJECTS.map((o, i) => [o.id, { x: 14 + (i % 2) * 130, y: 12 + Math.floor(i / 2) * 34 }]),
);

const LANE_Y = 214;
const LANE_FROM = { x: 448, y: LANE_Y };
// Stops short of the store: a packet is centred on its position, so ending the
// wire flush with the box would push half of every packet inside it.
const LANE_TO = { x: 576, y: LANE_Y };

const STORE = { x: 612, y: 96, w: 292, h: 190 };

interface WalkState {
  fetched: string[];
  revealed: string[];
  inflight: string[];
  dir: "out" | "back" | null;
  roundTrips: number;
}

/** BFS frontiers. Batched mode fetches a whole frontier per trip; naive mode
 *  fetches one object per trip, in the same order. */
function batches(batched: boolean): string[][] {
  const frontiers: string[][] = [];
  let frontier = ["c8f3"];
  const seen = new Set(frontier);
  while (frontier.length > 0) {
    frontiers.push(frontier);
    const next: string[] = [];
    for (const id of frontier) {
      for (const dep of at(id).deps) {
        if (!seen.has(dep)) {
          seen.add(dep);
          next.push(dep);
        }
      }
    }
    frontier = next;
  }
  return batched ? frontiers : frontiers.flat().map((id) => [id]);
}

const rttOf = (p: Params) => p.rtt ?? 40;

export const objectWalk = defineScene<WalkState>({
  id: "object-walk",
  title: "Round trips dominate",
  caption:
    "Same objects, same bytes. Only the number of blocking round trips changes — which is the only term that matters once the store is a network hop away.",
  description:
    "Animated diagram of a client walking an object graph held in a remote content-addressed store. Objects known but not yet fetched appear as dashed placeholders. Each request crosses a wire to the store and only when its response returns do the objects it references appear, revealing the next round of lookups. Counters track objects fetched, round trips, and total wall time. A toggle switches between fetching one object per round trip and fetching a whole frontier per round trip.",
  width: 960,
  height: 392,
  loop: true,
  params: [
    {
      id: "batched",
      label: "Batch the frontier",
      kind: "toggle",
      min: 0,
      max: 1,
      value: 1,
      format: (v) => (v >= 1 ? "Batched: whole frontier per trip" : "Naive: one object per trip"),
    },
    {
      id: "rtt",
      label: "RTT",
      min: 5,
      max: 120,
      step: 5,
      value: 40,
      format: (v) => `Round-trip latency: ${v} ms`,
    },
  ],

  init: () => ({
    fetched: [],
    revealed: ["c8f3"],
    inflight: [],
    dir: null,
    roundTrips: 0,
  }),

  steps: (params) => {
    const groups = batches((params.batched ?? 1) >= 1);
    // Latency is a real cost here: the wire steps stretch with RTT, the local
    // steps do not. That is the entire argument, expressed as time on screen.
    const flight = 260 + (rttOf(params) / 120) * 900;
    const steps = [
      { label: "Ref names the newest commit", duration: 700, enter: (s: WalkState) => s },
    ];
    for (const group of groups) {
      steps.push({
        label: `GET ${group.join(", ")}`,
        duration: flight,
        enter: (s: WalkState) => ({
          ...s,
          inflight: group,
          dir: "out" as const,
          roundTrips: s.roundTrips + 1,
        }),
      });
      steps.push({
        label: `Response: ${group.join(", ")}`,
        duration: flight,
        enter: (s: WalkState) => {
          const revealed = [...s.revealed];
          for (const id of group) {
            for (const dep of at(id).deps) if (!revealed.includes(dep)) revealed.push(dep);
          }
          return {
            ...s,
            fetched: [...s.fetched, ...group],
            revealed,
            dir: "back" as const,
          };
        },
      });
    }
    steps.push({
      label: "Walk complete",
      duration: 1400,
      enter: (s: WalkState) => ({ ...s, inflight: [], dir: null }),
    });
    return steps;
  },

  render: ({ state, t, params }) => {
    const { fetched, revealed, inflight, dir } = state;
    const isFetched = (id: string): boolean => fetched.includes(id);
    // On the return leg the objects are already in state; fade them in as the
    // packet lands so arrival and appearance read as one event.
    const arriving = dir === "back" ? phase(t, 0.45, 0.95) : 1;

    const out = [
      label({ key: "l1", x: 30, y: 30, text: "Object graph", variant: "label" }),
      label({ key: "l2", x: 612, y: 30, text: "Remote store", variant: "label" }),
      badge({ key: "ref", x: 30, y: 44, text: "main -> c8f3", tone: "accent" }),
    ];

    // Edges first, so nodes sit on top of their connectors.
    for (const o of OBJECTS) {
      if (!isFetched(o.id)) continue;
      for (const dep of o.deps) {
        if (!revealed.includes(dep)) continue;
        const child = at(dep);
        out.push(
          edge({
            key: `e-${o.id}-${dep}`,
            from: { x: o.x + SLOT_W / 2, y: o.y + SLOT_H },
            to: { x: child.x + SLOT_W / 2, y: child.y },
            gap: [2, 4],
            tone: isFetched(dep) ? "neutral" : "muted",
            state: isFetched(dep) ? undefined : "idle",
          }),
        );
      }
    }

    for (const o of OBJECTS) {
      if (!revealed.includes(o.id)) continue;
      const done = isFetched(o.id);
      const justArrived = dir === "back" && inflight.includes(o.id);
      out.push(
        slot({
          key: `o-${o.id}`,
          x: o.x,
          y: o.y,
          w: SLOT_W,
          h: SLOT_H,
          label: o.id,
          tone: done ? TONE[o.kind] : "muted",
          placeholder: !done,
          state: inflight.includes(o.id) && dir === "out" ? "active" : undefined,
          opacity: justArrived ? arriving : 1,
        }),
      );
    }

    // The wire, and the store that sits at the far end of it.
    out.push(
      lane({ key: "wire", from: LANE_FROM, to: LANE_TO }),
      label({
        key: "wire-label",
        x: (LANE_FROM.x + LANE_TO.x) / 2,
        y: LANE_Y - 22,
        text: `${rttOf(params)} ms`,
        anchor: "middle",
        variant: "label",
      }),
      node({
        key: "store",
        x: STORE.x,
        y: STORE.y,
        w: STORE.w,
        h: STORE.h,
        title: "object store",
        subtitle: "content-addressed",
        kind: "store",
        children: OBJECTS.map((o) => {
          const pos = STORE_SLOTS.get(o.id) as { x: number; y: number };
          const active = inflight.includes(o.id);
          return slot({
            key: `s-${o.id}`,
            x: pos.x,
            y: pos.y,
            w: 118,
            h: 24,
            label: o.id,
            tone: active ? "accent" : "neutral",
            state: active ? "active" : undefined,
            opacity: isFetched(o.id) || active ? 1 : 0.42,
          });
        }),
      }),
    );

    // Packets: tweened per frame, staggered so a batch reads as several
    // messages riding one round trip rather than one fat message.
    if (dir && inflight.length > 0) {
      inflight.forEach((id, i) => {
        const stagger = i * 0.07;
        const local = phase(t, stagger, 0.86 + stagger);
        const eased = easeInOut(local);
        const x =
          dir === "out"
            ? lerp(LANE_FROM.x, LANE_TO.x, eased)
            : lerp(LANE_TO.x, LANE_FROM.x, eased);
        const spread = (i - (inflight.length - 1) / 2) * 22;
        out.push(
          packet({
            key: `pkt-${id}`,
            x,
            y: LANE_Y + spread,
            label: dir === "out" ? `GET ${id}` : `200 ${id}`,
            tone: dir === "out" ? "accent" : "ok",
          }),
        );
      });
    }

    const rtt = rttOf(params);
    const wall = state.roundTrips * rtt;
    out.push(
      counter({ key: "c1", x: 612, y: 336, value: fetched.length, caption: "objects", tone: "neutral" }),
      counter({ key: "c2", x: 716, y: 336, value: state.roundTrips, caption: "round trips", tone: "accent" }),
      counter({
        key: "c3",
        x: 838,
        y: 336,
        value: `${wall}ms`,
        caption: "wall time",
        tone: wall > 200 ? "risk" : "ok",
      }),
    );

    return out;
  },
});
