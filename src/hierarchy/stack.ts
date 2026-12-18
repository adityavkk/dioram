import type { SceneSpec } from '../ir/types';

export interface ScopeEntry {
  spec: SceneSpec;
  /** Node or Sequence participant ID inside the parent scope that opened this scope. */
  nodeId?: string;
  /** Breadcrumb label displayed in the header. */
  label: string;
  /** Saved clock position when leaving this scope, restored on return. */
  savedT: number;
}

export function findChildNode(spec: SceneSpec, id: string): { label: string; subgraph: SceneSpec } | null {
  const n = (spec.nodes ?? []).find((x) => x.id === id);
  if (n?.subgraph) return { label: n.label, subgraph: n.subgraph };
  const p = (spec.layout.sequence?.participants ?? []).find((x) => x.id === id);
  if (p?.subgraph) return { label: p.label, subgraph: p.subgraph };
  return null;
}

export function hasAnyComposite(spec: SceneSpec): boolean {
  if ((spec.nodes ?? []).some((n) => Boolean(n.subgraph))) return true;
  if ((spec.layout.sequence?.participants ?? []).some((p) => Boolean(p.subgraph))) return true;
  return false;
}

export class ScopeStack {
  private entries: ScopeEntry[];

  constructor(root: SceneSpec) {
    this.entries = [{ spec: root, label: root.title, savedT: 0 }];
  }

  get root(): SceneSpec {
    return this.entries[0]!.spec;
  }

  get depth(): number {
    return this.entries.length - 1;
  }

  get current(): ScopeEntry {
    return this.entries[this.entries.length - 1]!;
  }

  get parent(): ScopeEntry | null {
    return this.entries.length >= 2 ? this.entries[this.entries.length - 2]! : null;
  }

  get path(): string[] {
    return this.entries.slice(1).map((e) => e.nodeId!);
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
    const child = findChildNode(parent.spec, nodeId);
    if (!child) return null;
    parent.savedT = currentT;
    const next: ScopeEntry = {
      spec: child.subgraph,
      nodeId,
      label: child.label,
      savedT: 0,
    };
    this.entries.push(next);
    return next;
  }

  popTo(index: number): { target: ScopeEntry; collapsedNodeId?: string } | null {
    if (index < 0 || index >= this.entries.length - 1) return null;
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

  /**
   * Jumps to an arbitrary hierarchy path (e.g., [] -> ['router', 'rules'] -> []) for guided clicker tours.
   * Returns transition metadata so the renderer can run the right FLIP direction.
   */
  setPath(
    targetPath: string[],
    currentT: number,
  ): { direction: 'none' | 'in' | 'out'; focusNodeId?: string; entry: ScopeEntry } | null {
    const curPath = this.path;
    if (curPath.length === targetPath.length && curPath.every((v, i) => v === targetPath[i])) {
      return { direction: 'none', entry: this.current };
    }

    // Check common prefix
    let common = 0;
    while (common < curPath.length && common < targetPath.length && curPath[common] === targetPath[common]) {
      common++;
    }

    const goingDeeper = targetPath.length > curPath.length && common === curPath.length;
    const goingShallower = targetPath.length < curPath.length && common === targetPath.length;

    if (goingDeeper) {
      const firstAdded = targetPath[common];
      for (let i = common; i < targetPath.length; i++) {
        const res = this.push(targetPath[i]!, i === common ? currentT : 0);
        if (!res) return null;
      }
      return { direction: 'in', focusNodeId: firstAdded, entry: this.current };
    }

    if (goingShallower) {
      const popped = this.popTo(common);
      if (!popped) return null;
      return { direction: 'out', focusNodeId: popped.collapsedNodeId, entry: popped.target };
    }

    // Sibling branch jump: reset to common ancestor then push down
    if (common < curPath.length) {
      this.popTo(common);
    }
    const firstAdded = targetPath[common];
    for (let i = common; i < targetPath.length; i++) {
      const res = this.push(targetPath[i]!, 0);
      if (!res) return null;
    }
    return { direction: 'in', focusNodeId: firstAdded, entry: this.current };
  }

  reset(root: SceneSpec): void {
    this.entries = [{ spec: root, label: root.title, savedT: 0 }];
  }
}
