// Step-relative time: 0 is the start, 1 is the end. Windows may extend beyond
// the observation window for queued work, but visible packet trains may not.
import { clamp } from "../../../src/core/geom";

export interface Window { start: number; duration: number }
export const end = (window: Window) => window.start + window.duration;
export function windowAt(start: number, duration: number): Window {
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(duration) || duration <= 0) throw new Error("Timing needs a nonnegative start and positive duration.");
  return { start, duration };
}
export function countOf(count: number) {
  if (!Number.isInteger(count) || count < 0) throw new Error("Count must be a nonnegative integer.");
  return count;
}
export function after(previous: Window, { delay = 0, duration }: { delay?: number; duration: number }): Window {
  if (!Number.isFinite(delay) || delay < 0) throw new Error("Delay must be nonnegative.");
  return windowAt(end(previous) + delay, duration);
}
export function stagger(count: number, { start = 0, duration, stagger = 0 }: Window & { stagger?: number }): Window[] {
  countOf(count); windowAt(start, duration);
  if (!Number.isFinite(stagger) || stagger < 0) throw new Error("Stagger must be nonnegative.");
  return Array.from({ length: count }, (_, i) => windowAt(start + i * stagger, duration));
}
export function sequence(durations: number[], { start = 0, gap = 0 }: { start?: number; gap?: number } = {}): Window[] {
  if (!Number.isFinite(gap) || gap < 0) throw new Error("Gap must be nonnegative.");
  let cursor = start;
  return durations.map((duration) => { const window = windowAt(cursor, duration); cursor = end(window) + gap; return window; });
}
export const progressAt = (window: Window, t: number) => clamp((t - window.start) / window.duration, 0, 1);
export const inWindow = (window: Window, t: number) => t >= window.start && t < end(window);

export interface ScheduledJob extends Window { id: string; arrival: number; worker: number }
export function workerPool(arrivals: { id: string; at: number }[], { workers, duration, gap = 0 }: { workers: number; duration: number; gap?: number }): ScheduledJob[] {
  countOf(workers);
  if (!workers) throw new Error("A worker pool needs at least one worker.");
  windowAt(0, duration);
  if (!Number.isFinite(gap) || gap < 0) throw new Error("Worker gap must be nonnegative.");
  const available = Array<number>(workers).fill(0);
  const ids = new Set<string>();
  return [...arrivals].sort((a, b) => a.at - b.at).map(({ id, at }) => {
    if (ids.has(id)) throw new Error(`Duplicate job id: ${id}`);
    ids.add(id); windowAt(at, duration);
    const worker = available.indexOf(Math.min(...available));
    const window = windowAt(Math.max(at, available[worker]!), duration);
    available[worker] = end(window) + gap;
    return { ...window, id, arrival: at, worker };
  });
}
