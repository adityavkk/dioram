// The authored graph. No React mounting, CSS, Vite, measurement or RAF setup.
import { defineDiagram, service, database, external, connect, layered, type CardNode } from "./kit/definition";
import { QueueNode, type QueueNodeType } from "./QueueNode";
import type { Edge } from "@xyflow/react";

export default defineDiagram<CardNode | QueueNodeType, Edge>({
  title: "What happens after checkout?",
  description: "An order is stored before payment, but fulfillment begins only after authorization.",
  nodes: [
    service("shop", { title: "Storefront", detail: "One checkout request" }),
    service("api", { title: "Orders API", detail: "Coordinate the order" }),
    database("orders", { title: "Orders", detail: "Pending → confirmed" }),
    external("payment", { title: "Payment provider", detail: "Authorize before shipping" }),
    { id: "queue", type: "queue", ariaRole: "group", ariaLabel: "Fulfillment queue", position: { x: 0, y: 0 }, data: { capacity: 24, subscriptions: ["Warehouse worker", "Customer notifications"] } },
  ],
  edges: [
    connect("shop", "api", "checkout"),
    connect("api", "orders", "store"),
    connect("api", "payment", "authorize"),
    connect("api", "queue", "publish"),
  ],
  nodeTypes: { queue: QueueNode },
  layout: layered(),
});
