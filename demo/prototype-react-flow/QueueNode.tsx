import { memo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { NodeBody, NodeCard, NodeHeader, NodeStatus } from "./kit/cards";

// Arbitrary native node data: no title/detail/kind schema required.
export type QueueNodeType = Node<{ capacity: number; subscriptions: string[] }, "queue">;
export const QueueNode = memo(function QueueNode({ id, data }: NodeProps<QueueNodeType>) {
  const [expanded, setExpanded] = useState(false);
  return <NodeCard kind="store">
    <Handle id="in" type="target" position={Position.Left} />
    <div className="node-kind">Custom React component</div>
    <NodeHeader>Fulfillment queue</NodeHeader>
    <NodeBody><strong>{data.capacity}</strong> orders per batch</NodeBody>
    <div className="batch-slots" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <span key={i} />)}</div>
    <button className="node-action nodrag nopan" aria-expanded={expanded} onClick={(event) => { event.stopPropagation(); setExpanded(!expanded); }}>{expanded ? "Hide consumers" : "Show consumers"}</button>
    {expanded && <ul className="consumers">{data.subscriptions.map((name) => <li key={name}>{name}</li>)}</ul>}
    <NodeStatus id={id} />
  </NodeCard>;
});
