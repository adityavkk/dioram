import { defineScene } from "../../src/core/scene";
import { publication, train, type Activity, type CheckoutPhase, type Flight } from "./checkout.motion";

export interface CheckoutState {
  phase: CheckoutPhase;
  declined: boolean;
  slow: boolean;
  flights: Record<string, Flight[]>;
  activity: Partial<Record<string, Activity>>;
  statuses: Record<string, string>;
  verdict: string;
}

// Same scene runner and graph. Six numbered orders make concurrent work visible.
// Unused SVG fields remain a temporary adapter to the existing SceneDef API.
export const checkoutScene = defineScene<CheckoutState>({
  id: "checkout-burst", title: "Follow six checkouts", description: "Requests, replies, and queue backpressure share one clock.",
  width: 1, height: 1, render: () => [],
  params: [
    { id: "declined", label: "Decline payments", min: 0, max: 1, value: 0, kind: "toggle" },
    { id: "slow", label: "Slow consumer", min: 0, max: 1, value: 0, kind: "toggle" },
  ],
  init: ({ declined, slow }) => ({ phase: "arrive", declined: !!declined, slow: !!slow, flights: {}, activity: {}, statuses: {}, verdict: "Six example orders, not production traffic." }),
  steps: ({ declined, slow }) => [
    { label: "A burst of six checkouts", duration: 2400, enter: (s) => ({ ...s, phase: "arrive",
      flights: { "shop-api": train("request") },
      activity: { shop: { label: "Sending six orders", tone: "request" }, api: { label: "Receiving requests", tone: "request" } },
      statuses: { shop: "6 requests", api: "Receiving" }, verdict: "Six numbered requests arrive at staggered times." }) },
    { label: "Persist before charging", duration: 2800, enter: (s) => ({ ...s, phase: "persist",
      flights: { "api-orders": [...train("request", 1, 0.03, 0.28, 0.065), ...train("ack", -1, 0.39, 0.25, 0.065)] },
      activity: { api: { label: "Waiting for durable ACKs", tone: "request" }, orders: { label: "Writing pending orders", tone: "ack" } },
      statuses: { shop: "Waiting", api: "Persisting", orders: "Writing" }, verdict: "Each store acknowledgement returns only after its write arrives." }) },
    { label: "Authorize and return replies", duration: 3600, enter: (s) => ({ ...s, phase: "authorize",
      flights: { "api-payment": [...train("request", 1, 0.03, 0.28, 0.065), ...train(declined ? "reject" : "ack", -1, 0.39, 0.25, 0.065)] },
      activity: { api: { label: "Awaiting payment replies", tone: "request" }, payment: { label: "Checking six payments", tone: "request" } },
      statuses: { ...s.statuses, api: "Authorizing", orders: "6 pending", payment: "Checking" },
      verdict: "Requests and their numbered replies can share the same connection." }) },
    { label: declined ? "Record the declines" : "Commit approved orders", duration: 2600, enter: (s) => ({ ...s, phase: "commit",
      flights: { "api-orders": [...train(declined ? "reject" : "request", 1, 0.03, 0.28, 0.065), ...train("ack", -1, 0.39, 0.25, 0.065)] },
      activity: { orders: { label: declined ? "Recording failed attempts" : "Confirming durable records", tone: declined ? "reject" : "ack" }, api: { label: "Awaiting stored result", tone: "request" } },
      statuses: { ...s.statuses, api: "Finalizing", orders: "Updating", payment: declined ? "6 declined" : "6 approved" },
      verdict: declined ? "Record the declines. Nothing is eligible for fulfillment." : "Persist confirmed status before releasing any fulfillment work." }) },
    { label: declined ? "Return failure, publish nothing" : "Publish work and return receipts", duration: 2800, enter: (s) => ({ ...s, phase: "publish",
      flights: { "shop-api": train(declined ? "reject" : "ack", -1), ...(declined ? {} : { "api-queue": publication }) },
      activity: { shop: { label: declined ? "Receiving declines" : "Receiving confirmations", tone: declined ? "reject" : "ack" }, ...(declined ? {} : { queue: { label: "Buffering incoming work", tone: "event" as const } }) },
      statuses: { ...s.statuses, api: "Responding", orders: declined ? "6 declined" : "6 confirmed", queue: declined ? "Not sent" : "Buffering" },
      verdict: declined ? "All six failures return to the caller. The fulfillment queue stays empty." : "Customer receipts and queue delivery happen in parallel. Fulfillment is asynchronous." }) },
    { label: declined ? "No fulfillment side effects" : slow ? "A slow consumer falls behind" : "Two workers drain the queue", duration: declined ? 1200 : slow ? 6000 : 4000, enter: (s) => ({ ...s, phase: "process",
      flights: {}, activity: declined ? {} : { queue: { label: slow ? "One worker, backlog remains" : "Two workers in parallel", tone: "event" } },
      statuses: { ...s.statuses, shop: declined ? "6 rejected" : "6 confirmed", api: "Complete", queue: declined ? "Not sent" : slow ? "Backpressure" : "Processing" },
      verdict: declined ? "Stored attempts remain available for retry; no work was enqueued." : slow ? "One slower worker handles three orders in this window. The others remain queued." : "Two workers process the six queued jobs without changing the graph layout." }) },
    { label: "Read the outcome", duration: 1200, enter: (s) => ({ ...s, phase: "finish", flights: {}, activity: {},
      statuses: { ...s.statuses, queue: declined ? "Not sent" : slow ? "3 waiting" : "6 handled" },
      verdict: declined ? "6 rejected. 0 fulfillment jobs published." : slow ? "6 confirmed. 3 jobs handled; 3 safely queued for later." : "6 confirmed. All 6 fulfillment jobs handled." }) },
  ],
  verdict: (frame) => frame.state.verdict,
});
