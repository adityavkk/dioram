import { after, countOf, end, inWindow, progressAt, stagger, type Window } from "./schedule";

export type MotionTone = "request" | "ack" | "reject" | "event";
export type Direction = "forward" | "reverse";
export interface Flight extends Window { id: string; label: string; kind: MotionTone; direction: Direction }
export interface TrainOptions {
  count: number;
  direction?: Direction;
  start?: number;
  duration?: number;
  stagger?: number;
  id?: string;
  label?: (index: number) => string;
}

export function train(kind: MotionTone, options: TrainOptions): Flight[] {
  const { count, direction = "forward", start = 0.04, duration = 0.3, label = (i) => String(i + 1) } = options;
  countOf(count);
  const spacing = options.stagger ?? Math.min(0.09, Math.max(0, (1 - start - duration) / Math.max(count - 1, 1)));
  const windows = stagger(count, { start, duration, stagger: spacing });
  if (windows.some((window) => end(window) > 1 + 1e-9)) throw new Error("Packet train exceeds its step. Reduce duration or stagger.");
  const id = options.id ?? `${kind}:${direction}:${start}:${duration}`;
  return windows.map((window, i) => ({ ...window, id: `${id}:${i}`, label: label(i), kind, direction }));
}
export function exchange({ count, start = 0.03, requestDuration = 0.28, processing = 0.08, replyDuration = 0.25, stagger: requestedSpacing, requestKind = "request", replyKind = "ack", id = "exchange" }: {
  count: number; start?: number; requestDuration?: number; processing?: number; replyDuration?: number; stagger?: number;
  requestKind?: MotionTone; replyKind?: MotionTone; id?: string;
}): Flight[] {
  const reply = after({ start, duration: requestDuration }, { delay: processing, duration: replyDuration });
  const spacing = requestedSpacing ?? Math.min(0.065, Math.max(0, (1 - end(reply)) / Math.max(count - 1, 1)));
  return [
    ...train(requestKind, { count, start, duration: requestDuration, stagger: spacing, id: `${id}:request` }),
    ...train(replyKind, { count, ...reply, stagger: spacing, direction: "reverse", id: `${id}:reply` }),
  ];
}
export const flightProgress = (flight: Flight, t: number): number | null => inWindow(flight, t) ? progressAt(flight, t) : null;
