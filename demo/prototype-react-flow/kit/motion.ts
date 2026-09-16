import type { Flight, MotionTone } from "./packets";
export interface Activity { label: string; tone: MotionTone }
// Optional presentation data for the built-in cards/edges, not a domain schema.
// Custom native React Flow components can use their own typed scene state.
export interface DiagramMotion {
  flights?: Partial<Record<string, readonly Flight[]>>;
  activity?: Partial<Record<string, Activity>>;
  statuses?: Partial<Record<string, string>>;
}
export const EMPTY_MOTION: DiagramMotion = {};
