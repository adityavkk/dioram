import { useEffect } from "react";
import { useNodes, useNodesInitialized, useReactFlow } from "@xyflow/react";
import type { ElkNode } from "elkjs/lib/elk-api";
import type { LayoutRecipe } from "./definition";

type Report = { ready: boolean; message: string };
export function Layout({ recipe, revision, observeOnly = false, report }: { recipe: LayoutRecipe | false; revision: number; observeOnly?: boolean; report: (result: Report) => void }) {
  const flow = useReactFlow();
  const nodes = useNodes();
  const initialized = useNodesInitialized();
  const sizes = nodes.map((n) => `${n.id}:${n.measured?.width}:${n.measured?.height}`).join(";");
  const direction = recipe ? recipe.direction : false;
  useEffect(() => {
    if (!initialized) return;
    let cancelled = false;
    async function arrange() {
      report({ ready: false, message: "Measuring and arranging…" });
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      if (observeOnly) {
        report({ ready: true, message: "Caller-controlled native graph" });
        return;
      }
      if (direction) {
        const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
        const elk = new ELK();
        const children: ElkNode[] = flow.getNodes().map((node) => {
          const handles = flow.getInternalNode(node.id)?.internals.handleBounds;
          const ports = (["target", "source"] as const).flatMap((type) => (handles?.[type] ?? []).map((handle) => ({
            id: `${node.id}/${type}/${handle.id}`,
            width: 1, height: 1,
            layoutOptions: { "elk.port.side": ({ left: "WEST", right: "EAST", top: "NORTH", bottom: "SOUTH" })[handle.position] },
          })));
          return { id: node.id, width: node.measured?.width ?? 220, height: node.measured?.height ?? 150, ports,
            layoutOptions: { "elk.portConstraints": "FIXED_SIDE" } };
        });
        const ids = new Set([...children.map((node) => node.id), ...flow.getEdges().map((edge) => edge.id)]);
        let rootId = "diagram";
        while (ids.has(rootId)) rootId += "_";
        const result = await elk.layout({ id: rootId, layoutOptions: {
          "elk.algorithm": "layered", "elk.direction": direction,
          "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
          "elk.spacing.nodeNode": "60", "elk.layered.spacing.nodeNodeBetweenLayers": "105",
          "elk.padding": "[top=40,left=40,bottom=40,right=40]",
        }, children, edges: flow.getEdges().map((edge) => ({
          id: edge.id,
          sources: [edge.sourceHandle ? `${edge.source}/source/${edge.sourceHandle}` : edge.source],
          targets: [edge.targetHandle ? `${edge.target}/target/${edge.targetHandle}` : edge.target],
        })) });
        if (cancelled) return;
        const positions = new Map(result.children?.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
        flow.setNodes((current) => current.map((node) => ({ ...node, position: positions.get(node.id) ?? node.position })));
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (cancelled) return;
      await flow.fitView({ padding: 0.16, minZoom: 0.8, maxZoom: 1, duration: 0 });
      if (!cancelled) report({ ready: true, message: direction ? `ELK · ${direction.toLowerCase()} · measured nodes` : "Manual positions · no layout engine" });
    }
    arrange().catch((error: unknown) => {
      if (!cancelled) report({ ready: false, message: `Layout failed: ${error instanceof Error ? error.message : String(error)}` });
    });
    return () => { cancelled = true; };
  }, [initialized, sizes, direction, revision, observeOnly, flow, report]);
  return null;
}
