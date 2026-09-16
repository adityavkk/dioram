import { train } from "./kit/packets";
import { end, progressAt, workerPool } from "./kit/schedule";

export const DEFAULT_COUNT = 6;
export type CheckoutPhase = "arrive" | "persist" | "authorize" | "commit" | "publish" | "process" | "finish";
export interface QueueState { phase: CheckoutPhase; declined: boolean; slow: boolean; count: number }
export interface QueueJob { order: number; stage: "absent" | "queued" | "working" | "done"; progress: number; worker: number }
export const batchStagger = (count: number) => 0.45 / Math.max(count - 1, 1);
export const publication = (count: number) => train("event", { count, stagger: batchStagger(count) });

// Packet arrivals and slot occupancy use the same schedule. Processing policy
// belongs to this story; the worker scheduler itself has no checkout concepts.
export function queueJobs(state: QueueState, t: number): QueueJob[] {
  const flights = publication(state.count);
  const waves = Math.max(1, Math.ceil(state.count / 2));
  const schedule = workerPool(flights.map((flight) => ({ id: flight.id, at: 0.04 })), {
    workers: state.slow ? 1 : 2, duration: state.slow ? 0.28 : 0.72 / waves, gap: state.slow ? 0.05 : 0.18 / waves,
  });
  return flights.map((flight, i) => {
    const empty: QueueJob = { order: i + 1, stage: "absent", progress: 0, worker: -1 };
    if (state.declined) return empty;
    if (state.phase === "publish") return t >= end(flight) ? { ...empty, stage: "queued" } : empty;
    if (state.phase !== "process" && state.phase !== "finish") return empty;
    const clock = state.phase === "finish" ? 1 : t;
    const job = schedule[i]!;
    const progress = progressAt(job, clock);
    return { order: i + 1, stage: clock < job.start ? "queued" : progress < 1 ? "working" : "done", progress, worker: job.worker };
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
