// The authored graph. No React mounting, CSS, Vite, measurement or RAF setup.
import { defineDiagram, service, database, external, connect, layered, type CardNode } from "./kit/definition";
import { QueueNode, type QueueNodeType } from "./QueueNode";
import type { Edge } from "@xyflow/react";

export default defineDiagram<CardNode | QueueNodeType, Edge>({
  title: "What happens after checkout?",
  description: "Follow a configurable checkout burst: staggered requests, payment replies, and a queue that fills and drains.",
  nodes: [
    service("shop", { title: "Storefront", detail: "A configurable checkout burst" }),
    service("api", { title: "Orders API", detail: "Store, authorize, release" }),
    database("orders", { title: "Orders", detail: "Pending → confirmed" }),
    external("payment", { title: "Payment provider", detail: "Authorize before shipping" }),
    { id: "queue", type: "queue", ariaRole: "group", ariaLabel: "Fulfillment queue", position: { x: 0, y: 0 }, data: { initialCount: 6, subscriptions: ["Warehouse worker A", "Warehouse worker B"] } },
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
