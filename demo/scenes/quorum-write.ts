/**
 * Scene 2 — Quorum, and what it costs you.
 *
 * The interesting property of a quorum write is not the happy path; it is the
 * cliff. Drag `failures` up by one and the same animation ends in an abort,
 * because the arithmetic changed, not because the diagram was rewritten. That
 * is the case for a parameterised figure over a static one: the reader gets to
 * find the edge themselves.
 */

import {
  defineScene, badge, counter, edge, label, meter, node, packet, phaseStrip, pulse,
  column, easeInOut, phase, pointOnBezier, type Params, type Tone,
  type Child,
} from "../../src";

type ReplicaState = "idle" | "proposing" | "acked" | "offline" | "applied";

interface QuorumState {
  phase: number;
  replicas: ReplicaState[];
  acks: number;
  decided: "commit" | "abort" | null;
  flight: "propose" | "ack" | "apply" | null;
}

const PHASES = ["PROPOSE", "ACK", "DECIDE", "APPLY"];

const COORD = { x: 66, y: 186, w: 184, h: 96 };
const REP = { x: 654, w: 168, h: 46 };
const CENTER_Y = 214;

const countOf = (p: Params): number => Math.round(p.replicas ?? 4);
const downOf = (p: Params): number => Math.round(p.failures ?? 0);

/** Cluster is the replicas plus the leader; the leader votes for itself. */
const quorumOf = (replicas: number): number => Math.floor((replicas + 1) / 2) + 1;

const replicaYs = (n: number): number[] => column(CENTER_Y, n, Math.min(78, 330 / n));

export const quorumWrite = defineScene<QuorumState>({
  id: "quorum-write",
  title: "Quorum, and what it costs you",
  caption:
    "The leader counts itself. With five nodes you can lose two and still commit; lose three and the same write aborts, having done exactly the same work.",
  description:
    "Animated diagram of a quorum replicated write. A leader proposes a write to a column of replicas, packets travel to each one, live replicas acknowledge and offline replicas do not. A meter fills as acknowledgements arrive and the diagram either commits or aborts depending on whether the quorum threshold was reached. Sliders control the number of replicas and how many of them are offline.",
  width: 920,
  height: 420,
  loop: true,
  stepDuration: 950,
  params: [
    {
      id: "replicas",
      label: "Replicas",
      min: 2,
      max: 6,
      value: 4,
      format: (v) => `Replicas: ${v} (cluster of ${v + 1})`,
    },
    {
      id: "failures",
      label: "Offline",
      min: 0,
      max: 4,
      value: 0,
      format: (v) => `Offline: ${v}`,
    },
  ],

  init: (params) => {
    const n = countOf(params);
    const down = Math.min(downOf(params), n);
    return {
      phase: 0,
      replicas: Array.from({ length: n }, (_, i) => (i >= n - down ? "offline" : "idle")),
      acks: 0,
      decided: null,
      flight: null,
    };
  },

  steps: (params) => {
    const n = countOf(params);
    const down = Math.min(downOf(params), n);
    const live = n - down;
    const quorum = quorumOf(n);
    const reached = live + 1 >= quorum;

    return [
      { label: "Client write arrives at the leader", duration: 800 },
      {
        label: "PROPOSE to every replica",
        duration: 1100,
        enter: (s) => ({
          ...s,
          phase: 0,
          flight: "propose" as const,
          replicas: s.replicas.map((r) => (r === "offline" ? r : ("proposing" as ReplicaState))),
        }),
      },
      {
        label: "Live replicas acknowledge",
        duration: 1100,
        enter: (s) => ({
          ...s,
          phase: 1,
          flight: "ack" as const,
          acks: live + 1,
          replicas: s.replicas.map((r) => (r === "offline" ? r : ("acked" as ReplicaState))),
        }),
      },
      {
        label: reached
          ? `Quorum met: ${live + 1} of ${quorum} needed`
          : `Quorum lost: ${live + 1} of ${quorum} needed`,
        duration: 1000,
        enter: (s) => ({
          ...s,
          phase: 2,
          flight: null,
          decided: (reached ? "commit" : "abort") as "commit" | "abort",
        }),
      },
      {
        label: reached ? "APPLY at each replica" : "ABORT: roll back the proposal",
        duration: 1100,
        enter: (s) => ({ ...s, phase: 3, flight: "apply" as const }),
      },
      {
        label: reached ? "Write durable" : "Write refused, no split brain",
        duration: 1500,
        enter: (s) => ({
          ...s,
          flight: null,
          replicas: s.replicas.map((r) =>
            r === "offline" ? r : ((reached ? "applied" : "idle") as ReplicaState),
          ),
        }),
      },
    ];
  },

  render: ({ state, t, params }) => {
    const n = countOf(params);
    const ys = replicaYs(n);
    const quorum = quorumOf(n);
    const { decided, flight } = state;
    const decidedTone: Tone = decided === "commit" ? "ok" : decided === "abort" ? "risk" : "accent";

    const out: Child[] = [
      phaseStrip({ key: "phases", x: 66, y: 22, w: 756, phases: PHASES, active: state.phase }),
      label({ key: "l1", x: 66, y: 70, text: "leader", variant: "label" }),
      label({ key: "l2", x: REP.x, y: 70, text: "replicas", variant: "label" }),
    ];

    // Wires, drawn under the boxes. A wire is at rest until it carries this
    // phase's traffic, then it goes hot — one thing lit at a time.
    ys.forEach((y, i) => {
      const offline = state.replicas[i] === "offline";
      out.push(
        edge({
          key: `w-${i}`,
          from: { x: COORD.x + COORD.w, y: CENTER_Y },
          to: { x: REP.x, y: y + REP.h / 2 },
          gap: [4, 6],
          variant: offline ? "dashed" : "solid",
          tone: offline ? "risk" : undefined,
          state: offline ? "idle" : undefined,
          hot: Boolean(flight) && !offline,
        }),
      );
    });

    out.push(
      node({
        key: "coord",
        x: COORD.x,
        y: COORD.y,
        w: COORD.w,
        h: COORD.h,
        title: "leader",
        subtitle: "coordinator",
        kind: "coordinator",
        tone: decidedTone,
        state: decided ? "active" : undefined,
        children: [
          meter({
            key: "m",
            x: 12,
            y: 18,
            w: COORD.w - 24,
            value: state.acks / Math.max(quorum, 1),
            tone: decided === "abort" ? "risk" : state.acks >= quorum ? "ok" : "accent",
            label: `${state.acks} / ${quorum} for quorum`,
          }),
          decided
            ? badge({
                key: "d",
                x: 12,
                y: 40,
                text: decided === "commit" ? "COMMIT" : "ABORT",
                tone: decided === "commit" ? "ok" : "risk",
              })
            : null,
        ],
      }),
    );

    ys.forEach((y, i) => {
      const rs = state.replicas[i] ?? "idle";
      const tone: Tone =
        rs === "offline" ? "risk" : rs === "applied" ? "ok" : rs === "acked" ? "accent" : "neutral";
      out.push(
        node({
          key: `r-${i}`,
          x: REP.x,
          y,
          w: REP.w,
          h: REP.h,
          title: `replica ${i + 1}`,
          subtitle: rs,
          kind: "replica",
          tone,
          state: rs === "offline" ? "offline" : rs === "acked" || rs === "applied" ? "active" : undefined,
        }),
      );
    });

    // In-flight messages ride the same curve as their wire. Offline replicas
    // simply never produce a return packet — the absence is the failure, no
    // cross or skull needed.
    if (flight) {
      const from = { x: COORD.x + COORD.w + 6, y: CENTER_Y };
      ys.forEach((y, i) => {
        const rs = state.replicas[i];
        if (rs === "offline" && flight !== "propose") return;
        const to = { x: REP.x - 6, y: y + REP.h / 2 };
        const eased = easeInOut(phase(t, i * 0.09, 0.72 + i * 0.09));
        const dropped = rs === "offline";
        const travel = dropped ? eased * 0.45 : eased;
        const a = flight === "ack" ? to : from;
        const b = flight === "ack" ? from : to;
        const pos = pointOnBezier(a, b, travel);
        // The label trails the pulse, which keeps it off the card it is
        // arriving at. The spark reaches the edge; the text never does.
        const labelPos = pointOnBezier(a, b, travel * 0.84);
        const text =
          flight === "propose" ? "PROPOSE" : flight === "ack" ? "ACK" : decided === "commit" ? "APPLY" : "ABORT";
        out.push(
          packet({
            key: `p-${i}`,
            x: labelPos.x,
            y: labelPos.y - 14,
            label: text,
            tone: dropped ? "risk" : flight === "ack" ? "ok" : decided === "abort" ? "risk" : "accent",
            state: dropped ? "dropped" : undefined,
          }),
        );
        // The spark rides the wire itself; the label sits clear of it.
        if (!dropped) {
          out.push(pulse({ key: `s-${i}`, x: pos.x, y: pos.y, r: 4, trail: 12 }));
        }
      });
    }

    out.push(
      counter({ key: "c1", x: 66, y: 336, value: state.acks, caption: "votes", tone: "neutral" }),
      counter({ key: "c2", x: 176, y: 336, value: quorum, caption: "needed", tone: "accent" }),
      counter({
        key: "c3",
        x: 286,
        y: 336,
        value: decided ? decided.toUpperCase() : "--",
        caption: "outcome",
        tone: decidedTone,
      }),
    );

    return out;
  },

  verdict: ({ state, params }) => {
    const n = countOf(params);
    const down = Math.min(downOf(params), n);
    const quorum = quorumOf(n);
    const live = n - down;
    if (!state.decided) {
      return down === 0
        ? `A cluster of ${n + 1} needs ${quorum} to agree. All replicas are reachable.`
        : `${down} of ${n} replicas are unreachable. ${live + 1} votes are available; ${quorum} are needed.`;
    }
    return state.decided === "commit"
      ? `Committed on ${live + 1} of ${quorum} needed. You can lose ${live + 1 - quorum} more and still write.`
      : `Aborted with ${live + 1} of ${quorum}. The work was identical; only the arithmetic failed. Refusing beats a split brain.`;
  },
});
