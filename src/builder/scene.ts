import type {
  EdgeSpec,
  LayoutKind,
  LayoutSpec,
  NodeSpec,
  SceneSpec,
  StepSpec,
  TourStop,
  ZoneSpec,
} from '../ir/types';

/**
 * Fluent, type-safe TypeScript builder compiling directly to a plain JSON-serializable SceneSpec.
 */
export class SceneBuilder {
  private spec: SceneSpec;

  constructor(id: string, title: string) {
    this.spec = {
      id,
      title,
      layout: { kind: 'row' },
      nodes: [],
      edges: [],
      zones: [],
      steps: [],
    };
  }

  subtitle(text: string): this {
    this.spec.subtitle = text;
    return this;
  }

  hint(text: string): this {
    this.spec.hint = text;
    return this;
  }

  layout(kind: LayoutKind, opts: Omit<LayoutSpec, 'kind'> = {}): this {
    this.spec.layout = { kind, ...opts };
    return this;
  }

  node(id: string, label: string, opts: Omit<NodeSpec, 'id' | 'label'> = {}): this {
    this.spec.nodes!.push({ id, label, ...opts });
    return this;
  }

  composite(id: string, label: string, subgraph: SceneSpec, opts: Omit<NodeSpec, 'id' | 'label' | 'kind' | 'subgraph'> = {}): this {
    this.spec.nodes!.push({ id, label, kind: 'composite', subgraph, ...opts });
    return this;
  }

  edge(id: string, from: string, to: string, opts: Omit<EdgeSpec, 'id' | 'from' | 'to'> = {}): this {
    this.spec.edges!.push({ id, from, to, ...opts });
    return this;
  }

  loop(id: string, nodeId: string, opts: Omit<EdgeSpec, 'id' | 'from' | 'to' | 'kind'> = {}): this {
    this.spec.edges!.push({ id, from: nodeId, to: nodeId, kind: 'loop', route: 'loop', ...opts });
    return this;
  }

  zone(id: string, members: string[], opts: Omit<ZoneSpec, 'id' | 'members'> = {}): this {
    this.spec.zones!.push({ id, members, ...opts });
    return this;
  }

  step(id: string, narrative: string, opts: Omit<StepSpec, 'id' | 'narrative'> = {}): this {
    this.spec.steps!.push({ id, narrative, ...opts });
    return this;
  }

  settled(stepIndex: number, progress = 0.55): this {
    this.spec.settledStep = stepIndex;
    this.spec.settledProgress = progress;
    return this;
  }

  tour(stops: TourStop[]): this {
    this.spec.tour = stops;
    return this;
  }

  build(): SceneSpec {
    return structuredClone(this.spec);
  }
}

export function scene(id: string, title: string): SceneBuilder {
  return new SceneBuilder(id, title);
}
