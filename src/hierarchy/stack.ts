import type { SceneSpec } from '../ir/types';

export interface ScopeEntry {
  spec: SceneSpec;
  /** Node ID inside the parent scope that opened this scope (undefined at root). */
  nodeId?: string;
  /** Breadcrumb label displayed in the header. */
  label: string;
  /** Saved clock position when leaving this scope, restored on return. */
  savedT: number;
}

export class ScopeStack {
  private entries: ScopeEntry[];

  constructor(root: SceneSpec) {
    this.entries = [{ spec: root, label: root.title, savedT: 0 }];
  }

  get depth(): number {
    return this.entries.length - 1;
  }

  get current(): ScopeEntry {
    return this.entries[this.entries.length - 1]!;
  }

  get breadcrumbs(): ReadonlyArray<{ index: number; label: string; current: boolean }> {
    return this.entries.map((e, i) => ({
      index: i,
      label: e.label,
      current: i === this.entries.length - 1,
    }));
  }

  push(nodeId: string, currentT: number): ScopeEntry | null {
    const parent = this.current;
    const node = (parent.spec.nodes ?? []).find((n) => n.id === nodeId);
    if (!node?.subgraph) return null;
    parent.savedT = currentT;
    const next: ScopeEntry = {
      spec: node.subgraph,
      nodeId,
      label: node.label,
      savedT: 0,
    };
    this.entries.push(next);
    return next;
  }

  popTo(index: number): { target: ScopeEntry; collapsedNodeId?: string } | null {
    if (index < 0 || index >= this.entries.length - 1) return null;
    // The immediate child directly below `index` gives us the composite node ID to collapse back into
    const directChild = this.entries[index + 1];
    this.entries = this.entries.slice(0, index + 1);
    return {
      target: this.current,
      collapsedNodeId: directChild?.nodeId,
    };
  }

  popOne(): { target: ScopeEntry; collapsedNodeId?: string } | null {
    if (this.entries.length <= 1) return null;
    return this.popTo(this.entries.length - 2);
  }

  reset(root: SceneSpec): void {
    this.entries = [{ spec: root, label: root.title, savedT: 0 }];
  }
}
