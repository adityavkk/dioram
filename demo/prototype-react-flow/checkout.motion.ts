import { clamp, phase } from "../../src/core/geom";

export const BATCH_SIZE = 6;
export type MotionTone = "request" | "ack" | "reject" | "event";
export type CheckoutPhase = "arrive" | "persist" | "authorize" | "commit" | "publish" | "process" | "finish";
export interface Flight {
  order: number;
  kind: MotionTone;
  direction: 1 | -1;
  start: number;
  duration: number;
}
export interface Activity { label: string; tone: MotionTone }
export interface QueueState { phase: CheckoutPhase; declined: boolean; slow: boolean }
export interface QueueJob { order: number; stage: "absent" | "queued" | "working" | "done"; progress: number; worker: number }

// The same schedule drives packet arrival and queue occupancy. No arrival events.
export function train(kind: MotionTone, direction: 1 | -1 = 1, start = 0.04, duration = 0.3, stagger = 0.09): Flight[] {
  return Array.from({ length: BATCH_SIZE }, (_, i) => ({ order: i + 1, kind, direction, start: start + i * stagger, duration }));
}
export const publication = train("event");
export function flightProgress(flight: Flight, t: number): number | null {
  if (t < flight.start || t >= flight.start + flight.duration) return null;
  return phase(t, flight.start, flight.start + flight.duration);
}

export function queueJobs(state: QueueState, t: number): QueueJob[] {
  return Array.from({ length: BATCH_SIZE }, (_, i) => {
    const empty: QueueJob = { order: i + 1, stage: "absent", progress: 0, worker: -1 };
    if (state.declined) return empty;
    if (state.phase === "publish") {
      const flight = publication[i]!;
      return t >= flight.start + flight.duration ? { ...empty, stage: "queued" } : empty;
    }
    if (state.phase !== "process" && state.phase !== "finish") return empty;
    const clock = state.phase === "finish" ? 1 : t;
    // Slow scenario observes three completions, not a permanently stuck worker.
    if (state.slow && i >= 3) return { ...empty, stage: "queued" };
    const start = state.slow ? 0.04 + i * 0.31 : 0.04 + Math.floor(i / 2) * 0.3;
    const duration = state.slow ? 0.26 : 0.24;
    const progress = clamp((clock - start) / duration, 0, 1);
    return { order: i + 1, stage: clock < start ? "queued" : progress < 1 ? "working" : "done", progress, worker: state.slow ? 0 : i % 2 };
  });
}
export function queueCounts(state: QueueState, t: number) {
  const jobs = queueJobs(state, t);
  return {
    queued: jobs.filter((job) => job.stage === "queued").length,
    working: jobs.filter((job) => job.stage === "working").length,
    done: jobs.filter((job) => job.stage === "done").length,
  };
}
