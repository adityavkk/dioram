import { defineScene } from "./kit/program";
import { exchange, train, type Flight } from "./kit/packets";
import type { Activity } from "./kit/motion";
import { DEFAULT_COUNT, batchStagger, publication, queueCounts, type CheckoutPhase } from "./checkout.motion";

export interface CheckoutState {
  phase: CheckoutPhase; declined: boolean; slow: boolean; count: number;
  flights: Record<string, Flight[]>;
  activity: Partial<Record<string, Activity>>;
  statuses: Record<string, string>;
  verdict: string;
}
export const checkoutScene = defineScene<CheckoutState>({
  id: "checkout-burst", title: "Follow a checkout burst", description: "Requests, replies, and queue backpressure share one clock.",
  params: [
    { id: "count", label: "Batch size", min: 1, max: 12, value: DEFAULT_COUNT },
    { id: "declined", label: "Decline payments", min: 0, max: 1, value: 0, kind: "toggle" },
    { id: "slow", label: "Slow consumer", min: 0, max: 1, value: 0, kind: "toggle" },
  ],
  init: ({ declined, slow, count = DEFAULT_COUNT }) => ({ phase: "arrive", declined: !!declined, slow: !!slow, count, flights: {}, activity: {}, statuses: {}, verdict: "Example orders, not production traffic." }),
  steps: ({ declined, slow, count = DEFAULT_COUNT }) => {
    const stagger = 0.325 / Math.max(count - 1, 1);
    return [
      { label: `A checkout burst (${count})`, duration: 2400, enter: (s) => ({ ...s, phase: "arrive",
        flights: { "shop-api": train("request", { count, stagger: batchStagger(count) }) },
        activity: { shop: { label: `Sending ${count} orders`, tone: "request" }, api: { label: "Receiving requests", tone: "request" } },
        statuses: { shop: `${count} requests`, api: "Receiving" }, verdict: `${count} numbered requests arrive at staggered times.` }) },
      { label: "Persist before charging", duration: 2800, enter: (s) => ({ ...s, phase: "persist",
        flights: { "api-orders": exchange({ count, stagger }) },
        activity: { api: { label: "Waiting for durable ACKs", tone: "request" }, orders: { label: "Writing pending orders", tone: "ack" } },
        statuses: { shop: "Waiting", api: "Persisting", orders: "Writing" }, verdict: "Each store acknowledgement returns only after its write arrives." }) },
      { label: "Authorize and return replies", duration: 3600, enter: (s) => ({ ...s, phase: "authorize",
        flights: { "api-payment": exchange({ count, stagger, replyKind: declined ? "reject" : "ack" }) },
        activity: { api: { label: "Awaiting payment replies", tone: "request" }, payment: { label: `Checking ${count} payments`, tone: "request" } },
        statuses: { ...s.statuses, api: "Authorizing", orders: `${count} pending`, payment: "Checking" },
        verdict: "Requests and their numbered replies can share the same connection." }) },
      { label: declined ? "Record the declines" : "Commit approved orders", duration: 2600, enter: (s) => ({ ...s, phase: "commit",
        flights: { "api-orders": exchange({ count, stagger, requestKind: declined ? "reject" : "request" }) },
        activity: { orders: { label: declined ? "Recording failed attempts" : "Confirming durable records", tone: declined ? "reject" : "ack" }, api: { label: "Awaiting stored result", tone: "request" } },
        statuses: { ...s.statuses, api: "Finalizing", orders: "Updating", payment: declined ? `${count} declined` : `${count} approved` },
        verdict: declined ? "Record the declines. Nothing is eligible for fulfillment." : "Persist confirmed status before releasing any fulfillment work." }) },
      { label: declined ? "Return failure, publish nothing" : "Publish work and return receipts", duration: 2800, enter: (s) => ({ ...s, phase: "publish",
        flights: { "shop-api": train(declined ? "reject" : "ack", { count, direction: "reverse", stagger: batchStagger(count) }), ...(declined ? {} : { "api-queue": publication(count) }) },
        activity: { shop: { label: declined ? "Receiving declines" : "Receiving confirmations", tone: declined ? "reject" : "ack" }, ...(declined ? {} : { queue: { label: "Buffering incoming work", tone: "event" as const } }) },
        statuses: { ...s.statuses, api: "Responding", orders: declined ? `${count} declined` : `${count} confirmed`, queue: declined ? "Not sent" : "Buffering" },
        verdict: declined ? "All failures return to the caller. The fulfillment queue stays empty." : "Customer receipts and queue delivery happen in parallel. Fulfillment is asynchronous." }) },
      { label: declined ? "No fulfillment side effects" : slow ? "A slow consumer falls behind" : "Two workers drain the queue", duration: declined ? 1200 : slow ? 6000 : 4000, enter: (s) => ({ ...s, phase: "process",
        flights: {}, activity: declined ? {} : { queue: { label: slow ? "One worker, bounded window" : "Two workers in parallel", tone: "event" } },
        statuses: { ...s.statuses, shop: declined ? `${count} rejected` : `${count} confirmed`, api: "Complete", queue: declined ? "Not sent" : slow ? "Slow consumer" : "Processing" },
        verdict: declined ? "Stored attempts remain available for retry; no work was enqueued." : slow ? "One slower worker handles up to three orders in this window. Remaining jobs stay queued." : "Two workers process the batch without changing the graph layout." }) },
      { label: "Read the outcome", duration: 1200, enter: (s) => {
        const result = queueCounts({ ...s, phase: "finish" }, 1);
        return { ...s, phase: "finish", flights: {}, activity: {},
          statuses: { ...s.statuses, queue: declined ? "Not sent" : result.queued ? `${result.queued} waiting` : `${result.done} handled` },
          verdict: declined ? `${count} rejected. 0 fulfillment jobs published.` : `${count} confirmed. ${result.done} jobs handled; ${result.queued} queued.` };
      } },
    ];
  },
  verdict: (frame) => frame.state.verdict,
});
