import { defineScene, type Frame } from "../kit/program";
import { sequence, after, end, type Window } from "../kit/schedule";
import { train, type Flight } from "../kit/packets";
import type { DiagramMotion } from "../kit/motion";

interface Attempt { number: number; deadline: Window; request: Window; reply?: Window }
export interface RetryState { phase: "attempts" | "outcome"; attempts: Attempt[]; limit: number }
function attemptsFor(limit: number, succeedOn: number): Attempt[] {
  const windows = sequence(Array<number>(limit).fill(0.16), { start: 0.04, gap: 0.07 });
  return windows.slice(0, succeedOn > 0 ? Math.min(succeedOn, limit) : limit).map((deadline, i) => {
    const request = { start: deadline.start, duration: 0.05 };
    return { number: i + 1, deadline, request, reply: i + 1 === succeedOn ? after(request, { delay: 0.025, duration: 0.05 }) : undefined };
  });
}
export function retryAt(state: RetryState, t: number) {
  const clock = state.phase === "outcome" ? 1 : t;
  const attempts = state.attempts.map((attempt) => ({ ...attempt, status:
    clock < attempt.request.start ? "scheduled" : attempt.reply && clock >= end(attempt.reply) ? "acknowledged" :
    clock >= end(attempt.deadline) ? "timed out" : "waiting",
  }));
  const received = attempts.some((attempt) => attempt.status === "acknowledged");
  const exhausted = !received && attempts.every((attempt) => attempt.status === "timed out");
  const backoff = attempts.some((attempt) => attempt.status === "timed out") && attempts.some((attempt) => attempt.status === "scheduled") && !attempts.some((attempt) => attempt.status === "waiting");
  return { attempts, received, exhausted, backoff, sent: attempts.filter((attempt) => attempt.status !== "scheduled").length };
}
export const retryScene = defineScene<RetryState>({
  id: "retry-timeout", title: "A timeout is not a reply", description: "A caller retries after a deadline and backoff. Acknowledgement ends the retry sequence.",
  params: [
    { id: "attempts", label: "Maximum attempts", min: 1, max: 4, value: 3 },
    { id: "succeedOn", label: "Reply on attempt", min: 0, max: 4, value: 2 },
  ],
  init: ({ attempts = 3, succeedOn = 2 }) => ({ phase: "attempts", attempts: attemptsFor(attempts, succeedOn), limit: attempts }),
  steps: () => [
    { label: "Send, wait, then back off before retrying", duration: 8000 },
    { label: "Read the outcome", duration: 1200, enter: (s) => ({ ...s, phase: "outcome" }) },
  ],
  verdict: ({ state, t }) => {
    const result = retryAt(state, t);
    return result.received ? `Acknowledged on attempt ${result.sent}. No later request is sent.` : result.exhausted ? `${result.sent} attempts exhausted. The caller still does not know whether the work happened.` : result.backoff ? "The deadline elapsed. Back off before sending another request." : "Wait for the reply or its deadline. A timeout does not prove the operation failed.";
  },
});
export function retryMotion({ state, t }: Frame<RetryState>): DiagramMotion {
  const result = retryAt(state, t);
  const flights: Flight[] = state.phase === "outcome" ? [] : state.attempts.flatMap((attempt) => [
    ...train("request", { count: 1, ...attempt.request, id: `attempt-${attempt.number}:request`, label: () => String(attempt.number) }),
    ...(attempt.reply ? train("ack", { count: 1, ...attempt.reply, direction: "reverse", id: `attempt-${attempt.number}:reply`, label: () => String(attempt.number) }) : []),
  ]);
  return {
    flights: { "caller-worker": flights },
    statuses: { caller: result.received ? "Acknowledged" : result.exhausted ? "Deadline exceeded" : result.backoff ? "Backoff" : result.sent ? `Attempt ${result.sent}` : "Ready", worker: result.received ? "Reply delivered" : result.sent ? "Outcome unknown" : "Ready" },
    activity: !result.received && !result.exhausted && result.sent ? { caller: { label: result.backoff ? "Waiting before retry" : "Waiting for a reply", tone: "request" } } : {},
  };
}
