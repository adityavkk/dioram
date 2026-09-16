// Preview registrations only. Diagrams remain native values; domains remain typed.
import type { ComponentType } from "react";
import type { Node, Edge } from "@xyflow/react";
import type { DiagramDefinition } from "../kit/definition";
import type { PlaybackProps } from "../kit/playback";
import type { ParamDef } from "../kit/program";
import type { ExampleId } from "./catalog";
import checkout from "../checkout.diagram";
import { checkoutPlayback } from "../checkout.playback";
import { MotionSummary } from "../MotionSummary";
import checkoutGraphSource from "../checkout.diagram.tsx?raw";
import checkoutSceneSource from "../checkout.scene.ts?raw";
import checkoutBindingSource from "../checkout.playback.ts?raw";
import customSource from "../QueueNode.tsx?raw";
import retry from "./retry.diagram";
import { retryPlayback } from "./retry.playback";
import retryGraphSource from "./retry.diagram.ts?raw";
import retrySceneSource from "./retry.scene.ts?raw";
import retryBindingSource from "./retry.playback.ts?raw";
import quorum from "./quorum.diagram";
import { quorumPlayback } from "./quorum.playback";
import quorumGraphSource from "./quorum.diagram.ts?raw";
import quorumSceneSource from "./quorum.scene.ts?raw";
import quorumBindingSource from "./quorum.playback.ts?raw";
import { RetrySummary, QuorumSummary } from "./summaries";

export interface Example {
  id: ExampleId;
  diagram: DiagramDefinition<Node, Edge>;
  playback: { Playback: ComponentType<PlaybackProps>; program: { params?: ParamDef[] } };
  Summary: ComponentType;
  story: { title: string; description: string };
  sources: { label: string; text: string }[];
  details: Record<string, { title: string; owner: string; explanation: string }>;
  positions: Record<string, { x: number; y: number }>;
  defaultSelected: string;
}
export const examples: Record<ExampleId, Example> = {
  checkout: {
    id: "checkout", diagram: checkout, playback: checkoutPlayback, Summary: MotionSummary,
    story: { title: "Payment gates fulfillment.", description: "Change batch size or payment outcome. Queue occupancy and motion come from the same schedule." },
    sources: [{ label: "Graph", text: checkoutGraphSource }, { label: "Scene", text: checkoutSceneSource }, { label: "Binding", text: checkoutBindingSource }, { label: "Custom node", text: customSource }],
    defaultSelected: "api",
    positions: { shop: { x: 40, y: 370 }, api: { x: 370, y: 370 }, orders: { x: 700, y: 370 }, payment: { x: 700, y: 580 }, queue: { x: 700, y: 25 } },
    details: {
      shop: { title: "Storefront", owner: "Customer experience", explanation: "Initiates a configurable example batch. This is not aggregate production traffic." },
      api: { title: "Orders API", owner: "Checkout", explanation: "Stores a pending order, asks for authorization, then publishes only if payment succeeds." },
      orders: { title: "Orders", owner: "Order lifecycle", explanation: "A durable order record does not mean a successful payment. Declined attempts remain available for retry." },
      payment: { title: "Payment provider", owner: "External boundary", explanation: "Authorization can fail independently of the database. Change the scenario to see that boundary." },
      queue: { title: "Fulfillment queue", owner: "Fulfillment", explanation: "Native custom data, local expansion state, and typed clock selectors. Default layout measures the changing height." },
    },
  },
  retry: {
    id: "retry", diagram: retry, playback: retryPlayback, Summary: RetrySummary,
    story: { title: "Missing reply, uncertain outcome.", description: "A deadline triggers backoff, then a new numbered attempt. Receipt of an ACK prevents later attempts in this illustrative schedule." },
    sources: [{ label: "Graph", text: retryGraphSource }, { label: "Scene", text: retrySceneSource }, { label: "Binding", text: retryBindingSource }],
    defaultSelected: "caller", positions: { caller: { x: 40, y: 150 }, worker: { x: 450, y: 150 } },
    details: {
      caller: { title: "Caller", owner: "Request policy", explanation: "Waits for a deadline, backs off, then retries up to the configured limit. Requests need idempotency in a real system." },
      worker: { title: "Remote worker", owner: "Remote boundary", explanation: "May have performed the operation even when the caller sees no reply. This example models observations, not a retry-safe backend." },
    },
  },
  quorum: {
    id: "quorum", diagram: quorum, playback: quorumPlayback, Summary: QuorumSummary,
    story: { title: "Count delivered ACKs.", description: "A quorum can be reached while another reply is still in flight. Try a stricter threshold or fewer available replies." },
    sources: [{ label: "Graph", text: quorumGraphSource }, { label: "Scene", text: quorumSceneSource }, { label: "Binding", text: quorumBindingSource }],
    defaultSelected: "coordinator", positions: { coordinator: { x: 40, y: 270 }, a: { x: 450, y: 30 }, b: { x: 450, y: 270 }, c: { x: 450, y: 510 } },
    details: {
      coordinator: { title: "Coordinator", owner: "Threshold policy", explanation: "Counts one delivered acknowledgement per replica. This is a threshold demonstration, not a proof of replication consistency." },
      ...Object.fromEntries(["a", "b", "c"].map((id) => [id, { title: `Replica ${id.toUpperCase()}`, owner: "Replica", explanation: "Stores locally, then acknowledges. A missing reply does not prove the write failed." }])),
    },
  },
};
