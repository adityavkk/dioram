import { useMemo, useState } from "react";
import { Background, Controls, ReactFlow, type Edge, type Node, type ReactFlowProps } from "@xyflow/react";
import { Card, Direction } from "./cards";
import { TraceEdge } from "./TraceEdge";
import type { DiagramDefinition } from "./definition";
import { Layout } from "./layout";

const edgeTypes = { "dioram.trace": TraceEdge };
export function Diagram<N extends Node, E extends Edge>({
  diagram, layoutRevision = 0, children, nodeTypes, edgeTypes: customEdges, ...native
}: ReactFlowProps<N, E> & { diagram: DiagramDefinition<N, E>; layoutRevision?: number }) {
  const [report, setReport] = useState({ ready: false, message: "Measuring nodes…" });
  const nodes = useMemo(() => ({ "dioram.card": Card, ...diagram.nodeTypes, ...nodeTypes }), [diagram.nodeTypes, nodeTypes]);
  const edges = useMemo(() => ({ ...edgeTypes, ...customEdges }), [customEdges]);
  const layout = native.nodes ? false : diagram.layout;
  return <Direction.Provider value={layout ? layout.direction : "RIGHT"}>
    <div className="diagram" data-ready={report.ready}>
      <ReactFlow<N, E>
        defaultNodes={native.nodes ? undefined : diagram.nodes}
        defaultEdges={native.edges ? undefined : diagram.edges}
        nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false}
        deleteKeyCode={null} zoomOnScroll={false} preventScrolling={false}
        minZoom={0.65} maxZoom={1.6}
        nodeTypes={nodes} edgeTypes={edges}
        aria-label={diagram.description}
        {...native}
      >
        <Background gap={24} size={0.6} color="var(--dio-dot)" />
        <Controls showInteractive={false} fitViewOptions={{ minZoom: 0.8, maxZoom: 1 }} />
        <Layout recipe={layout} revision={layoutRevision} observeOnly={!!native.nodes} report={setReport} />
        {children}
      </ReactFlow>
      <div className="layout-report" role="status">{native.nodes ? "Caller-controlled native graph" : report.message}</div>
    </div>
  </Direction.Provider>;
}
