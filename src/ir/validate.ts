import type { BoundaryAnchor, SceneSpec, ValidationIssue, ValidationResult } from './types';

const BOUNDARY_ANCHORS = new Set<BoundaryAnchor>([
  'in:left',
  'in:right',
  'in:top',
  'in:bottom',
  'out:left',
  'out:right',
  'out:top',
  'out:bottom',
]);

export function isBoundaryAnchor(id: string): id is BoundaryAnchor {
  return BOUNDARY_ANCHORS.has(id as BoundaryAnchor);
}

function validateRecursive(
  spec: SceneSpec,
  prefix: string,
  seenScenes: Set<SceneSpec>,
  issues: ValidationIssue[],
): void {
  if (!spec || typeof spec !== 'object') {
    issues.push({ level: 'error', path: prefix || 'root', message: 'SceneSpec must be an object.' });
    return;
  }

  if (seenScenes.has(spec)) {
    issues.push({
      level: 'error',
      path: `${prefix}.subgraph`,
      message: `Circular subgraph reference detected at scene "${spec.id ?? 'unknown'}".`,
    });
    return;
  }
  seenScenes.add(spec);

  if (!spec.id || typeof spec.id !== 'string') {
    issues.push({ level: 'error', path: `${prefix}.id`, message: 'Scene must define a non-empty string id.' });
  }
  if (!spec.title || typeof spec.title !== 'string') {
    issues.push({ level: 'error', path: `${prefix}.title`, message: 'Scene must define a non-empty string title.' });
  }
  if (!spec.layout || typeof spec.layout !== 'object') {
    issues.push({ level: 'error', path: `${prefix}.layout`, message: 'Scene must define a layout object.' });
    return;
  }

  const nodeIds = new Set<string>();
  const nodes = spec.nodes ?? [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    const p = `${prefix}.nodes[${i}]`;
    if (!n.id) {
      issues.push({ level: 'error', path: `${p}.id`, message: 'Node is missing an id.' });
      continue;
    }
    if (nodeIds.has(n.id)) {
      issues.push({ level: 'error', path: `${p}.id`, message: `Duplicate node id "${n.id}".` });
    }
    nodeIds.add(n.id);

    if (n.subgraph) {
      validateRecursive(n.subgraph, `${p}.subgraph`, seenScenes, issues);
    }
  }

  if (spec.layout.kind === 'table' && !spec.layout.table) {
    issues.push({
      level: 'error',
      path: `${prefix}.layout.table`,
      message: 'Layout kind "table" requires layout.table specification.',
    });
  }

  if (spec.layout.kind === 'sequence') {
    const seq = spec.layout.sequence;
    if (!seq) {
      issues.push({
        level: 'error',
        path: `${prefix}.layout.sequence`,
        message: 'Layout kind "sequence" requires layout.sequence specification.',
      });
    } else {
      const partIds = new Set<string>();
      seq.participants.forEach((part, idx) => {
        if (!part.id) {
          issues.push({ level: 'error', path: `${prefix}.layout.sequence.participants[${idx}].id`, message: 'Participant missing id.' });
        } else {
          if (partIds.has(part.id)) {
            issues.push({ level: 'error', path: `${prefix}.layout.sequence.participants[${idx}].id`, message: `Duplicate participant id "${part.id}".` });
          }
          partIds.add(part.id);
          nodeIds.add(part.id);
        }
        if (part.subgraph) {
          validateRecursive(part.subgraph, `${prefix}.layout.sequence.participants[${idx}].subgraph`, seenScenes, issues);
        }
      });
      seq.messages.forEach((m, idx) => {
        if (!partIds.has(m.from)) {
          issues.push({ level: 'error', path: `${prefix}.layout.sequence.messages[${idx}].from`, message: `Message "${m.id}" references unknown participant "${m.from}".` });
        }
        if (!partIds.has(m.to)) {
          issues.push({ level: 'error', path: `${prefix}.layout.sequence.messages[${idx}].to`, message: `Message "${m.id}" references unknown participant "${m.to}".` });
        }
      });
    }
  }

  const edgeIds = new Set<string>();
  for (const m of spec.layout.sequence?.messages ?? []) {
    if (m.id) edgeIds.add(m.id);
  }
  const edges = spec.edges ?? [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!;
    const p = `${prefix}.edges[${i}]`;
    if (!e.id) {
      issues.push({ level: 'error', path: `${p}.id`, message: 'Edge is missing an id.' });
      continue;
    }
    if (edgeIds.has(e.id)) {
      issues.push({ level: 'error', path: `${p}.id`, message: `Duplicate edge id "${e.id}".` });
    }
    edgeIds.add(e.id);

    if (!isBoundaryAnchor(e.from) && !nodeIds.has(e.from)) {
      issues.push({
        level: 'error',
        path: `${p}.from`,
        message: `Edge "${e.id}" references unknown source node "${e.from}". Known nodes: ${[...nodeIds].join(', ') || '(none)'}.`,
      });
    }
    if (!isBoundaryAnchor(e.to) && !nodeIds.has(e.to)) {
      issues.push({
        level: 'error',
        path: `${p}.to`,
        message: `Edge "${e.id}" references unknown target node "${e.to}". Known nodes: ${[...nodeIds].join(', ') || '(none)'}.`,
      });
    }
  }

  const zones = spec.zones ?? [];
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    const p = `${prefix}.zones[${i}]`;
    if (!z.members || z.members.length === 0) {
      issues.push({ level: 'warning', path: `${p}.members`, message: `Zone "${z.id}" has no member nodes.` });
      continue;
    }
    for (const memberId of z.members) {
      if (!nodeIds.has(memberId)) {
        issues.push({
          level: 'error',
          path: `${p}.members`,
          message: `Zone "${z.id}" references unknown member node "${memberId}".`,
        });
      }
    }
  }

  const tableRowIds = new Set((spec.layout.table?.rows ?? []).map((r) => r.id));
  const steps = spec.steps ?? [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    const p = `${prefix}.steps[${i}]`;
    if (!s.id) {
      issues.push({ level: 'error', path: `${p}.id`, message: 'Step is missing an id.' });
    }
    for (let j = 0; j < (s.flows ?? []).length; j++) {
      const f = s.flows![j]!;
      if (!edgeIds.has(f.edge)) {
        issues.push({
          level: 'error',
          path: `${p}.flows[${j}].edge`,
          message: `Flow in step "${s.id}" references unknown edge "${f.edge}". Known edges: ${[...edgeIds].join(', ') || '(none)'}.`,
        });
      }
      const start = f.start ?? 0;
      const end = f.end ?? 1;
      if (start < 0 || end > 1 || start >= end) {
        issues.push({
          level: 'warning',
          path: `${p}.flows[${j}]`,
          message: `Flow window [${start}, ${end}] should satisfy 0 <= start < end <= 1.`,
        });
      }
    }
    for (const nid of Object.keys(s.nodes ?? {})) {
      if (!nodeIds.has(nid)) {
        issues.push({
          level: 'error',
          path: `${p}.nodes.${nid}`,
          message: `Step "${s.id}" references unknown node "${nid}".`,
        });
      }
    }
    for (const eid of Object.keys(s.edges ?? {})) {
      if (!edgeIds.has(eid)) {
        issues.push({
          level: 'error',
          path: `${p}.edges.${eid}`,
          message: `Step "${s.id}" references unknown edge "${eid}".`,
        });
      }
    }
    for (const wid of Object.keys(s.widgets ?? {})) {
      if (!nodeIds.has(wid)) {
        issues.push({
          level: 'error',
          path: `${p}.widgets.${wid}`,
          message: `Step "${s.id}" updates widget on unknown node "${wid}".`,
        });
      }
    }
    for (const rid of Object.keys(s.meters ?? {})) {
      if (!tableRowIds.has(rid)) {
        issues.push({
          level: 'error',
          path: `${p}.meters.${rid}`,
          message: `Step "${s.id}" updates unknown meter table row "${rid}".`,
        });
      }
    }
  }

  // Validate tour paths if defined
  for (let i = 0; i < (spec.tour ?? []).length; i++) {
    const stop = spec.tour![i]!;
    let cursor: SceneSpec | undefined = spec;
    for (const seg of stop.path) {
      const nextNode: { subgraph?: SceneSpec } | undefined =
        (cursor?.nodes ?? []).find((n) => n.id === seg) ??
        (cursor?.layout.sequence?.participants ?? []).find((p) => p.id === seg);
      if (!nextNode?.subgraph) {
        issues.push({
          level: 'error',
          path: `${prefix}.tour[${i}].path`,
          message: `Tour stop ${i} references "${seg}", which has no subgraph under scene "${cursor?.id ?? 'unknown'}".`,
        });
        cursor = undefined;
        break;
      }
      cursor = nextNode.subgraph;
    }
  }

  seenScenes.delete(spec);
}

export function validateScene(spec: SceneSpec): ValidationResult {
  const issues: ValidationIssue[] = [];
  validateRecursive(spec, 'scene', new Set(), issues);
  const errors = issues.filter((i) => i.level === 'error');
  const warnings = issues.filter((i) => i.level === 'warning');
  return { valid: errors.length === 0, errors, warnings };
}
