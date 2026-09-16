import { memo, createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import type { CardNode } from "./definition";
import { usePlaybackValue } from "./playback";
import { NodeActivity } from "./NodeActivity";

export const Direction = createContext<"RIGHT" | "DOWN">("RIGHT");
export function NodeCard({ kind = "service", children }: { kind?: string; children: ReactNode }) {
  return <div className={`node-card kind-${kind}`}>{children}</div>;
}
export function NodeHeader({ children }: { children: ReactNode }) { return <div className="node-title">{children}</div>; }
export function NodeBody({ children }: { children: ReactNode }) { return <div className="node-body">{children}</div>; }
export function NodeStatus({ id }: { id: string }) {
  const status = usePlaybackValue((v) => v.motion.statuses?.[id] ?? "Idle", "Static");
  return <span className="node-status" data-status={status}>{status}</span>;
}
export const Card = memo(function Card({ id, data }: NodeProps<CardNode>) {
  const direction = useContext(Direction);
  const updateNodeInternals = useUpdateNodeInternals();
  useLayoutEffect(() => { updateNodeInternals(id); }, [direction, id, updateNodeInternals]);
  return <NodeCard kind={data.kind}>
    <Handle type="target" id="in" position={direction === "RIGHT" ? Position.Left : Position.Top} />
    <div className="node-kind">{data.kind === "store" ? "Persistent state" : data.kind === "external" ? "External dependency" : "Service"}</div>
    <NodeHeader>{data.title}</NodeHeader><NodeBody>{data.detail}</NodeBody>
    <NodeStatus id={id} /><NodeActivity id={id} />
    <Handle type="source" id="out" position={direction === "RIGHT" ? Position.Right : Position.Bottom} />
  </NodeCard>;
});
