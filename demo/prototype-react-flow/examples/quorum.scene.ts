import { defineScene, type Frame } from "../kit/program";
import { exchange, type Flight } from "../kit/packets";
import { end, type Window } from "../kit/schedule";
import type { Activity, DiagramMotion } from "../kit/motion";

interface Replica { id: string; flights: Flight[]; request: Window; reply?: Window }
export interface QuorumState { phase: "round" | "outcome"; required: number; replicas: Replica[]; deadline: number }
function replicasFor(acks: number): Replica[] {
  return ["a", "b", "c"].map((id, i) => {
    const pair = exchange({ count: 1, start: 0.04, requestDuration: 0.2, processing: 0.08 + i * 0.12, replyDuration: 0.2, id });
    const flights = pair.map((flight) => ({ ...flight, label: id.toUpperCase() }));
    return { id, flights: i < acks ? flights : flights.slice(0, 1), request: flights[0]!, reply: i < acks ? flights[1] : undefined };
  });
}
export function quorumAt(state: QuorumState, t: number) {
  const clock = state.phase === "outcome" ? 1 : t;
  const received = state.replicas.filter((replica) => replica.reply && clock >= end(replica.reply)).map((replica) => replica.id);
  return { received, required: state.required, reached: received.length >= state.required, expired: clock >= state.deadline, clock };
}
export const quorumScene = defineScene<QuorumState>({
  id: "quorum-acknowledgements", title: "Count replies, not requests", description: "Fan out to three replicas and count acknowledgements only when they reach the coordinator.",
  params: [
    { id: "acks", label: "Available replies", min: 0, max: 3, value: 3 },
    { id: "required", label: "Required acknowledgements", min: 1, max: 3, value: 2 },
  ],
  init: ({ acks = 3, required = 2 }) => ({ phase: "round", required, replicas: replicasFor(acks), deadline: 0.9 }),
  steps: () => [
    { label: "Fan out; count returning acknowledgements", duration: 6500 },
    { label: "Read the threshold outcome", duration: 1400, enter: (s) => ({ ...s, phase: "outcome" }) },
  ],
  verdict: ({ state, t }) => {
    const result = quorumAt(state, t);
    return result.reached ? `Quorum reached: ${result.received.length} acknowledgements, ${result.required} required.` : result.expired ? `Deadline elapsed with ${result.received.length} acknowledgements. Need ${result.required}.` : `Waiting for acknowledgements: ${result.received.length} received, ${result.required} required.`;
  },
});
export function quorumMotion({ state, t }: Frame<QuorumState>): DiagramMotion {
  const result = quorumAt(state, t);
  const statuses: Record<string, string> = { coordinator: result.reached ? "Quorum reached" : result.expired ? "Deadline exceeded" : `${result.received.length} ACKs` };
  const activity: Record<string, Activity> = {};
  for (const replica of state.replicas) {
    const acknowledged = result.received.includes(replica.id);
    statuses[replica.id] = acknowledged ? "Acknowledged" : result.expired ? "No reply" : result.clock >= end(replica.request) ? "Awaiting ACK delivery" : "Receiving request";
    if (replica.reply && result.clock >= end(replica.request) && result.clock < replica.reply.start) activity[replica.id] = { label: "Persisting before reply", tone: "ack" };
  }
  return { statuses, activity, flights: Object.fromEntries(state.replicas.map((replica) => [`coordinator-${replica.id}`, state.phase === "round" ? replica.flights : []])) };
}
