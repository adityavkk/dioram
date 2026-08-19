/**
 * Scene 3 — Group commit, and the window it opens.
 *
 * Batching fsyncs is close to free throughput, right up until you ask what is
 * sitting in volatile memory when the machine dies. The `at risk` counter is
 * deliberately as prominent as the `fsyncs` counter: a figure that only shows
 * the win is an advert, not an argument.
 */

import {
  defineScene, chip, counter, edge, frame, label, lane, meter, node, packet, pulse, slot,
  easeInOut, phase, pointOnBezier, type Params, type Tone,
  type Child,
} from "../../src";

interface WalState {
  buffer: number[];
  durable: number[];
  inflight: number[];
  fsyncs: number;
  lost: number[];
  crashed: boolean;
}

const ENTRIES = 12;
const BUF = { x: 44, y: 74, w: 372, h: 132 };
const STORE = { x: 620, y: 74, w: 296, h: 132 };
const LANE_Y = 140;
const LOG_Y = 272;

const batchOf = (p: Params): number => Math.max(1, Math.round(p.batch ?? 4));
const crashOf = (p: Params): boolean => (p.crash ?? 0) >= 1;

const bufferSlot = (i: number) => ({ x: 16 + (i % 6) * 58, y: 14 + Math.floor(i / 6) * 34 });
const logSlot = (i: number) => ({ x: 44 + i * 64, y: LOG_Y });

export const groupCommit = defineScene<WalState>({
  id: "group-commit",
  title: "Group commit, and the window it opens",
  caption:
    "Raising the batch size divides the fsync count by the same factor. It multiplies the number of acknowledged-but-volatile records by that factor too. Pick the point on that trade you can defend.",
  description:
    "Animated diagram of write-ahead log group commit. Records accumulate in a volatile write buffer, and every time the batch size is reached a single fsync carries the whole group across to durable storage, where they join a log strip. Counters track records written, fsyncs issued, and how many records are currently acknowledged but not yet durable. Optional crash simulation shows exactly those buffered records being lost.",
  width: 960,
  height: 340,
  loop: true,
  params: [
    {
      id: "batch",
      label: "Batch",
      min: 1,
      max: 6,
      value: 4,
      format: (v) => `Group size: ${v} record${v === 1 ? "" : "s"} per fsync`,
    },
    {
      id: "crash",
      label: "Crash",
      kind: "toggle",
      min: 0,
      max: 1,
      value: 0,
      format: (v) => (v >= 1 ? "Crash: power loss mid-batch" : "Crash: off"),
    },
  ],

  init: () => ({ buffer: [], durable: [], inflight: [], fsyncs: 0, lost: [], crashed: false }),

  steps: (params) => {
    const batch = batchOf(params);
    const crash = crashOf(params);
    const steps: { label: string; duration?: number; enter?: (s: WalState) => WalState }[] = [];
    // Crash lands mid-batch, where the loss is maximal and the point is sharpest.
    const crashAt = crash ? Math.min(ENTRIES, batch * 2 + Math.ceil(batch / 2)) : -1;

    for (let i = 1; i <= ENTRIES; i += 1) {
      steps.push({
        label: `append record ${i}`,
        duration: 340,
        enter: (s) => ({ ...s, buffer: [...s.buffer, i] }),
      });

      if (i === crashAt) {
        steps.push({
          label: "power loss: the buffer was never durable",
          duration: 1600,
          enter: (s) => ({ ...s, crashed: true, lost: s.buffer, buffer: [] }),
        });
        break;
      }

      if (shouldFlush(i, batch)) {
        steps.push({
          label: `fsync: ${Math.min(batch, i)} records`,
          duration: 720,
          enter: (s) => ({ ...s, inflight: s.buffer, buffer: [], fsyncs: s.fsyncs + 1 }),
        });
        steps.push({
          label: "durable",
          duration: 420,
          enter: (s) => ({ ...s, durable: [...s.durable, ...s.inflight], inflight: [] }),
        });
      }
    }

    steps.push({ label: crash ? "records lost" : "log complete", duration: 1500 });
    return steps;
  },

  render: ({ state, t, params }) => {
    const batch = batchOf(params);
    const { buffer, durable, inflight, crashed, lost } = state;
    const riskTone: Tone = buffer.length >= 4 ? "risk" : buffer.length > 0 ? "wait" : "neutral";

    const out: Child[] = [
      label({ key: "l1", x: 44, y: 40, text: "volatile", variant: "label" }),
      label({ key: "l2", x: 620, y: 40, text: "durable", variant: "label" }),
      frame({
        key: "buf",
        x: BUF.x,
        y: BUF.y,
        w: BUF.w,
        h: BUF.h,
        title: "write buffer",
        tone: crashed ? "risk" : riskTone,
      }),
    ];

    buffer.forEach((n, i) => {
      const p = bufferSlot(i);
      out.push(
        slot({
          key: `b-${n}`,
          x: BUF.x + p.x,
          y: BUF.y + p.y + 40,
          w: 50,
          h: 24,
          label: `r${n}`,
          tone: riskTone,
        }),
      );
    });

    // Lost records stay on screen, dashed, exactly where they died.
    lost.forEach((n, i) => {
      const p = bufferSlot(i);
      out.push(
        slot({
          key: `x-${n}`,
          x: BUF.x + p.x,
          y: BUF.y + p.y + 40,
          w: 50,
          h: 24,
          label: `r${n}`,
          tone: "risk",
          placeholder: true,
          opacity: 0.7,
        }),
      );
    });

    const flushing = inflight.length > 0;
    const wireFrom = { x: BUF.x + BUF.w + 8, y: LANE_Y };
    const wireTo = { x: STORE.x - 8, y: LANE_Y };

    out.push(
      lane({ key: "wire-rest", from: wireFrom, to: wireTo }),
      flushing
        ? edge({
            key: "wire-hot",
            from: wireFrom,
            to: wireTo,
            hot: true,
            arrow: false,
            progress: phase(t, 0, 0.3),
          })
        : null,
      node({
        key: "store",
        x: STORE.x,
        y: STORE.y,
        w: STORE.w,
        h: STORE.h,
        title: "Log device",
        subtitle: "fsync on flush",
        kind: "store",
        tone: "ok",
        state: flushing ? "active" : undefined,
        children: [
          meter({
            key: "m",
            x: 16,
            y: 22,
            w: STORE.w - 32,
            value: durable.length / ENTRIES,
            tone: "ok",
            label: `${durable.length} of ${ENTRIES} records durable`,
          }),
          chip({
            key: "amort",
            x: 16,
            y: 64,
            text: `${state.fsyncs} fsync -> ${durable.length} records`,
            variant: "policy",
          }),
        ],
      }),
    );

    if (flushing) {
      const eased = easeInOut(phase(t, 0, 0.85));
      const pos = pointOnBezier(wireFrom, wireTo, eased);
      const labelPos = pointOnBezier(wireFrom, wireTo, eased * 0.8);
      out.push(
        pulse({ key: "flush-spark", x: pos.x, y: pos.y, trail: 14 }),
        packet({
          key: "flush",
          x: labelPos.x,
          y: labelPos.y + 22,
          label: `fsync ${inflight.length}`,
          tone: "ok",
        }),
      );
    }

    out.push(label({ key: "l3", x: 44, y: LOG_Y - 12, text: "durable log", variant: "label" }));
    for (let i = 0; i < ENTRIES; i += 1) {
      const n = i + 1;
      const isDurable = durable.includes(n);
      const isLost = lost.includes(n);
      const p = logSlot(i);
      out.push(
        slot({
          key: `log-${n}`,
          x: p.x,
          y: p.y,
          w: 54,
          h: 26,
          label: isLost ? "--" : `r${n}`,
          tone: isLost ? "risk" : isDurable ? "ok" : "muted",
          placeholder: !isDurable,
          opacity: isDurable || isLost ? 1 : 0.55,
        }),
      );
    }

    out.push(
      counter({ key: "c1", x: 620, y: 232, value: durable.length, caption: "durable", tone: "ok" }),
      counter({ key: "c2", x: 726, y: 232, value: state.fsyncs, caption: "fsyncs", tone: "accent" }),
      counter({
        key: "c3",
        x: 832,
        y: 232,
        value: crashed ? lost.length : buffer.length,
        caption: crashed ? "lost" : "at risk",
        tone: crashed ? "risk" : riskTone,
      }),
      // The warm chip family carries the price, not the win.
      chip({
        key: "note",
        x: 44,
        y: 314,
        text: `worst case: ${batch - 1} record${batch - 1 === 1 ? "" : "s"} acknowledged but volatile`,
        variant: "reason",
      }),
    );

    return out;
  },

  verdict: ({ state, params }) => {
    const batch = batchOf(params);
    if (state.crashed) {
      return `${state.lost.length} records were acknowledged and are now gone. The buffer was never the durable thing.`;
    }
    if (state.durable.length < ENTRIES) {
      return batch === 1
        ? "One fsync per record: the strongest guarantee, and the slowest path."
        : `Every ${batch}th record pays the fsync. The other ${batch - 1} ride along for free, and sit volatile until it lands.`;
    }
    return `${ENTRIES} records on ${state.fsyncs} fsync${state.fsyncs === 1 ? "" : "s"}. The saving and the exposure are the same number: ${batch}.`;
  },
});

/** Flush when the group is full. Extracted so the intent survives a skim. */
function shouldFlush(index: number, batch: number): boolean {
  return index % batch === 0 || index === ENTRIES;
}
