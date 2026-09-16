import { memo, createContext, useContext, useRef, useLayoutEffect, useState, type ReactNode } from "react";
import { BaseEdge, EdgeLabelRenderer, Handle, Position, getBezierPath, useUpdateNodeInternals, type EdgeProps, type NodeProps } from "@xyflow/react";
import type { CardNode } from "./definition";
import { useSceneValue } from "./playback";

export const Direction = createContext<"RIGHT" | "DOWN">("RIGHT");
export function NodeCard({ kind = "service", children }: { kind?: string; children: ReactNode }) {
  return <div className={`node-card kind-${kind}`}>{children}</div>;
}
export function NodeHeader({ children }: { children: ReactNode }) { return <div className="node-title">{children}</div>; }
export function NodeBody({ children }: { children: ReactNode }) { return <div className="node-body">{children}</div>; }
export function NodeStatus({ id }: { id: string }) {
  const status = useSceneValue((f) => f.state.statuses[id] ?? "Idle", "Static");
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
    <NodeStatus id={id} />
    <Handle type="source" id="out" position={direction === "RIGHT" ? Position.Right : Position.Bottom} />
  </NodeCard>;
});

export const TraceEdge = memo(function TraceEdge(props: EdgeProps) {
  const [path, x, y] = getBezierPath(props);
  const wire = useRef<SVGPathElement>(null);
  const active = useSceneValue((f) => f.state.activeEdge === props.id, false);
  const progress = useSceneValue((f) => f.state.activeEdge === props.id ? f.t : null, null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const line = wire.current;
    setPoint(progress === null || !line ? null : line.getPointAtLength(progress * line.getTotalLength()));
  }, [path, progress]);
  return <>
    <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={{ stroke: active ? "var(--dio-accent)" : "var(--dio-edge)", strokeWidth: active ? 2.8 : 1.5 }} />
    <path ref={wire} d={path} fill="none" stroke="none" />
    {point && <circle data-packet={props.id} cx={point.x} cy={point.y} r="5" fill="var(--dio-spark)" stroke="var(--dio-ink)" strokeWidth="1.5" />}
    {props.label && <EdgeLabelRenderer><span className="edge-label nodrag nopan" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}>{props.label}</span></EdgeLabelRenderer>}
  </>;
});
