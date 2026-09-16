import { defineScene } from "../../src/core/scene";

export interface CheckoutState {
  activeEdge: string | null;
  statuses: Record<string, string>;
  verdict: string;
}

// Reuse the existing engine. The unused SVG fields are a temporary compatibility
// adapter, not a second clock or a production renderer-neutral API.
export const checkoutScene = defineScene<CheckoutState>({
  id: "checkout", title: "Follow one order", description: "Payment gates fulfillment.",
  width: 1, height: 1, render: () => [], stepDuration: 1400,
  params: [{ id: "declined", label: "Decline payment", min: 0, max: 1, value: 0, kind: "toggle" }],
  init: () => ({ activeEdge: null, statuses: {}, verdict: "No work has started." }),
  steps: ({ declined }) => [
    { label: "Receive the checkout request", enter: (s) => ({ ...s, activeEdge: "shop-api", statuses: { api: "Received" }, verdict: "The API accepts a checkout request." }) },
    { label: "Write a pending order", enter: (s) => ({ ...s, activeEdge: "api-orders", statuses: { ...s.statuses, orders: "Pending" }, verdict: "The order exists, but it is not ready to ship." }) },
    { label: "Ask the payment provider", enter: (s) => ({ ...s, activeEdge: "api-payment", statuses: { ...s.statuses, payment: "Authorizing" }, verdict: "Fulfillment waits for authorization." }) },
    { label: declined ? "Payment was declined" : "Payment was approved", enter: (s) => ({ ...s, activeEdge: null, statuses: { ...s.statuses, payment: declined ? "Declined" : "Approved" }, verdict: declined ? "Stop here. Do not publish an order event." : "Authorization succeeded. Publish the order event." }) },
    { label: declined ? "Keep the order unfulfilled" : "Publish the fulfillment event", enter: (s) => ({ ...s, activeEdge: declined ? null : "api-queue", statuses: { ...s.statuses, queue: declined ? "Not sent" : "Delivered" }, verdict: declined ? "A declined payment never reaches fulfillment." : "The worker receives the event asynchronously." }) },
    { label: declined ? "No charge. No shipment." : "Ready to fulfill", enter: (s) => ({ ...s, activeEdge: null, statuses: { ...s.statuses, api: "Complete", orders: declined ? "Declined" : "Confirmed", queue: declined ? "Not sent" : "Ready" }, verdict: declined ? "Declined: order retained for retry; no fulfillment event." : "Approved: order confirmed; fulfillment can proceed." }) },
  ],
  verdict: (frame) => frame.state.verdict,
});
