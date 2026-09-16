// Throwaway API experiment. Values stay native React Flow nodes and edges.
import { MarkerType, type Edge, type Node, type NodeTypes } from "@xyflow/react";

export type CardData = {
  title: string;
  detail: string;
  kind: "service" | "store" | "external";
};
export type CardNode = Node<CardData, "dioram.card">;
export type LayoutRecipe = { direction: "RIGHT" | "DOWN" };
export interface DiagramDefinition<N extends Node = Node, E extends Edge = Edge> {
  title: string;
  description: string;
  nodes: N[];
  edges: E[];
  nodeTypes?: NodeTypes;
  layout: LayoutRecipe | false;
}

export const defineDiagram = <N extends Node, E extends Edge>(definition: DiagramDefinition<N, E>) => definition;
export const layered = (direction: LayoutRecipe["direction"] = "RIGHT"): LayoutRecipe => ({ direction });

function card(kind: CardData["kind"], id: string, data: Omit<CardData, "kind">, props: Partial<CardNode> = {}): CardNode {
  return { id, type: "dioram.card", position: { x: 0, y: 0 }, data: { ...data, kind }, ...props };
}
export const service = (id: string, data: Omit<CardData, "kind">, props?: Partial<CardNode>) => card("service", id, data, props);
export const database = (id: string, data: Omit<CardData, "kind">, props?: Partial<CardNode>) => card("store", id, data, props);
export const external = (id: string, data: Omit<CardData, "kind">, props?: Partial<CardNode>) => card("external", id, data, props);
export function connect(source: string, target: string, label: string, props: Partial<Edge> = {}): Edge {
  return {
    id: `${source}-${target}`, source, target, label, type: "dioram.trace",
    sourceHandle: "out", targetHandle: "in",
    markerEnd: { type: MarkerType.ArrowClosed, color: "#4A5B82", width: 18, height: 18 },
    ...props,
  };
}
