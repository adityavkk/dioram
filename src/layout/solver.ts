import { isBoundaryAnchor } from '../ir/validate';
import type {
  BoundaryAnchor,
  EdgeSpec,
  NodeSpec,
  PortSide,
  SceneSpec,
  SequenceFragmentSpec,
  SequenceMessageSpec,
  SequenceSpec,
  Tone,
  ZoneSpec,
} from '../ir/types';
import {
  arcPath,
  curvePath,
  orthoPath,
  selfLoopPath,
  straightPath,
  type Point,
  type RoutePath,
} from '../primitives/geometry';
import { monoWidth, serifWidth } from '../primitives/measure';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface NodeLayout {
  spec: NodeSpec;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  isComposite: boolean;
}

export interface EdgeLayout {
  spec: EdgeSpec;
  route: RoutePath;
  fromSide: PortSide;
  toSide: PortSide;
  isLoop: boolean;
  isBoundaryFrom: boolean;
  isBoundaryTo: boolean;
  /** Row index if this edge belongs to a sequence diagram. */
  seqRow?: number;
  seqNote?: string;
}

export interface ZoneLayout {
  spec: ZoneSpec;
  rect: Rect;
}

export interface SequenceLifelineLayout {
  participantId: string;
  x: number;
  y1: number;
  y2: number;
}

export interface SequenceActivationLayout {
  participantId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tone: Tone;
}

export interface SequenceFragmentLayout {
  spec: SequenceFragmentSpec;
  rect: Rect;
  elseY?: number;
}

export interface SequenceLayoutData {
  lifelines: SequenceLifelineLayout[];
  activations: SequenceActivationLayout[];
  fragments: SequenceFragmentLayout[];
  rowCount: number;
}

export interface SceneLayout {
  width: number;
  height: number;
  viewBox: string;
  depth: number;
  nodes: Map<string, NodeLayout>;
  nodeOrder: NodeLayout[];
  edges: EdgeLayout[];
  zones: ZoneLayout[];
  innerFrame?: Rect;
  ancestorFrames: Array<{ rect: Rect; rx: number; opacity: number }>;
  tableRect?: Rect;
  sequence?: SequenceLayoutData;
}

function measureNodeSize(n: NodeSpec): { w: number; h: number } {
  const kind = n.kind ?? (n.subgraph ? 'composite' : 'box');
  const labelW = serifWidth(n.label, 17);
  const subW = n.sublabel ? serifWidth(n.sublabel, 13) : 0;

  if (kind === 'initial') {
    return { w: n.w ?? 20, h: n.h ?? 20 };
  }
  if (kind === 'final') {
    return { w: n.w ?? 26, h: n.h ?? 26 };
  }

  let w = Math.max(132, Math.max(labelW, subW) + 46);
  let h = n.sublabel ? 92 : 84;

  if (kind === 'state') {
    const actionsW = (n.actions ?? []).reduce((m, a) => Math.max(m, monoWidth(a, 11.5) + 32), 0);
    w = Math.max(134, Math.max(labelW + 44, subW + 38, actionsW));
    const actionCount = n.actions?.length ?? 0;
    h = actionCount > 0 ? 52 + actionCount * 19 + 14 : n.sublabel ? 82 : 68;
  } else if (kind === 'diamond') {
    w = Math.max(156, labelW + 64);
    h = Math.max(84, Math.round(w * 0.54));
  } else if (kind === 'agent') {
    w = Math.max(114, labelW + 28);
    h = 94;
  } else if (kind === 'person' || kind === 'system' || kind === 'doc') {
    w = Math.max(118, labelW + 28);
    h = 94;
  } else if (kind === 'log') {
    const cells = n.widget?.kind === 'logCells' ? n.widget.count : 6;
    w = Math.max(168, cells * 22 + 38, labelW + 44);
    h = 104;
  } else if (kind === 'sandbox') {
    w = Math.max(146, Math.max(labelW, subW) + 46);
    h = n.sublabel ? 94 : 86;
  }

  if (n.widget) {
    switch (n.widget.kind) {
      case 'slots':
        w = Math.max(w, n.widget.capacity * 18 + 44);
        h = Math.max(h, 96);
        break;
      case 'timer':
        w = Math.max(w, 152);
        h = Math.max(h, 144);
        break;
      case 'logCells':
        w = Math.max(w, n.widget.count * 22 + 38);
        h = Math.max(h, 108);
        break;
      case 'status':
      case 'counter':
        h = Math.max(h, 102);
        break;
    }
  }

  return {
    w: n.w ?? w,
    h: n.h ?? h,
  };
}

function getPortPoint(node: NodeLayout, side: PortSide, slotIdx: number, slotCount: number): Point {
  const kind = node.spec.kind ?? (node.isComposite ? 'composite' : 'box');
  const out = node.isComposite ? 4 : 0;

  if (kind === 'initial' || kind === 'final') {
    const r = node.w / 2;
    if (side === 'left') return { x: node.cx - r, y: node.cy };
    if (side === 'right') return { x: node.cx + r, y: node.cy };
    if (side === 'top') return { x: node.cx, y: node.cy - r };
    return { x: node.cx, y: node.cy + r };
  }

  if (kind === 'diamond') {
    if (side === 'top') return { x: node.cx, y: node.y };
    if (side === 'bottom') return { x: node.cx, y: node.y + node.h };
    if (side === 'left') return { x: node.x, y: node.cy };
    return { x: node.x + node.w, y: node.cy };
  }

  const frac = slotCount <= 1 ? 0.5 : 0.28 + (0.44 * slotIdx) / (slotCount - 1);
  switch (side) {
    case 'left':
      return { x: node.x - out, y: node.y + node.h * frac };
    case 'right':
      return { x: node.x + node.w + out, y: node.y + node.h * frac };
    case 'top':
      return { x: node.x + node.w * frac, y: node.y - out };
    case 'bottom':
      return { x: node.x + node.w * frac, y: node.y + node.h + out };
  }
}

function chooseSides(a: NodeLayout, b: NodeLayout): { fromSide: PortSide; toSide: PortSide } {
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' };
  }
  return dy >= 0 ? { fromSide: 'bottom', toSide: 'top' } : { fromSide: 'top', toSide: 'bottom' };
}

function boundarySide(anchor: BoundaryAnchor): PortSide {
  return anchor.split(':')[1] as PortSide;
}

function oppositeSide(side: PortSide): PortSide {
  if (side === 'left') return 'right';
  if (side === 'right') return 'left';
  if (side === 'top') return 'bottom';
  return 'top';
}

// ── Formal Sequence Diagram Layout Engine ─────────────────────────────────────

function layoutSequenceScene(spec: SceneSpec, seq: SequenceSpec, depth: number): SceneLayout {
  const participants = seq.participants;
  const messages = seq.messages;
  const rowHeight = seq.rowHeight ?? 52;
  const colGap = seq.colGap ?? 74;

  // Assign row indices sequentially if omitted
  const rowIndexByMsg = new Map<string, number>();
  let nextRow = 0;
  for (const m of messages) {
    const r = m.row !== undefined ? m.row : nextRow;
    rowIndexByMsg.set(m.id, r);
    nextRow = Math.max(nextRow, r + 1);
  }
  const rowCount = Math.max(1, nextRow);

  // Measure participant headers (uniform header height!)
  const headerSpecs: NodeSpec[] = participants.map((p) => ({
    id: p.id,
    label: p.label,
    sublabel: p.sublabel,
    kind: p.subgraph ? 'composite' : (p.kind ?? 'box'),
    tone: p.tone,
    subgraph: p.subgraph,
  }));

  const hasIcon = headerSpecs.some((h) => h.kind === 'person' || h.kind === 'agent' || h.kind === 'system');
  const headerH = hasIcon ? 84 : 58;
  const widths = headerSpecs.map((h) => Math.max(116, serifWidth(h.label, 16) + 36));

  const hasRightSelfCall = messages.some(
    (m) => (m.from === m.to || m.kind === 'self') && m.from === participants[participants.length - 1]?.id,
  );
  const hasNotes = messages.some((m) => Boolean(m.note));

  const outerDepthPad = depth > 0 ? Math.max(0, depth - 1) * 8 + 26 : 0;
  const padLeft = 42 + outerDepthPad;
  const padRight = (hasNotes ? 148 : hasRightSelfCall ? 110 : 48) + outerDepthPad;
  const padTop = (depth > 0 ? 48 : 22) + outerDepthPad;
  const padBottom = (depth > 0 ? 44 : 26) + outerDepthPad;

  const nodes = new Map<string, NodeLayout>();
  const nodeOrder: NodeLayout[] = [];

  let cursorX = padLeft;
  headerSpecs.forEach((hSpec, i) => {
    const w = widths[i]!;
    const nl: NodeLayout = {
      spec: hSpec,
      x: cursorX,
      y: padTop,
      w,
      h: headerH,
      cx: cursorX + w / 2,
      cy: padTop + headerH / 2,
      isComposite: Boolean(hSpec.subgraph) || hSpec.kind === 'composite',
    };
    nodes.set(hSpec.id, nl);
    nodeOrder.push(nl);
    cursorX += w + colGap;
  });

  const contentRight = cursorX - colGap;
  const width = Math.max(spec.layout.width ?? 0, Math.ceil(contentRight + padRight));

  const firstRowY = padTop + headerH + 54;
  const rowY = (r: number) => firstRowY + r * rowHeight;
  const lifelineTop = padTop + headerH + 4;
  const lifelineBottom = rowY(rowCount - 1) + 38;
  const height = Math.ceil(lifelineBottom + padBottom);

  const lifelines: SequenceLifelineLayout[] = nodeOrder.map((n) => ({
    participantId: n.spec.id,
    x: n.cx,
    y1: lifelineTop,
    y2: lifelineBottom,
  }));

  // Activations (vertical 9px execution bars sitting centered on lifelines)
  const actW = 9;
  const activations: SequenceActivationLayout[] = [];
  for (const a of seq.activations ?? []) {
    const p = nodes.get(a.participant);
    if (!p) continue;
    const y1 = rowY(a.fromRow) - 10;
    const y2 = rowY(a.toRow) + 14;
    activations.push({
      participantId: a.participant,
      x: p.cx - actW / 2,
      y: y1,
      w: actW,
      h: Math.max(20, y2 - y1),
      tone: a.tone ?? 'neutral',
    });
  }

  const isActiveAtRow = (pid: string, r: number): boolean =>
    (seq.activations ?? []).some((a) => a.participant === pid && r >= a.fromRow && r <= a.toRow);

  // Render edge labels in a dedicated top pass? No — simply widen default statechart gaps + clean sequence padding!
  // Fragment header gets generous vertical clearance so [condition] never touches first message label.
  const fragments: SequenceFragmentLayout[] = [];
  for (const f of seq.fragments ?? []) {
    const memberIds = f.participants?.length ? f.participants : participants.map((p) => p.id);
    const members = memberIds.map((id) => nodes.get(id)).filter((n): n is NodeLayout => Boolean(n));
    if (members.length === 0) continue;
    const fx1 = Math.min(...members.map((m) => m.cx)) - 48;
    const fx2 = Math.max(...members.map((m) => m.cx)) + 48;
    const fy1 = rowY(f.fromRow) - 44;
    const fy2 = rowY(f.toRow) + 20;
    fragments.push({
      spec: f,
      rect: { x: Math.max(12, fx1), y: fy1, w: fx2 - Math.max(12, fx1), h: fy2 - fy1 },
      elseY: f.elseRow !== undefined ? rowY(f.elseRow) - 26 : undefined,
    });
  }

  // Message edges
  const edges: EdgeLayout[] = [];
  for (const m of messages) {
    const r = rowIndexByMsg.get(m.id) ?? 0;
    const y = rowY(r);
    const na = nodes.get(m.from);
    const nb = nodes.get(m.to);
    if (!na || !nb) continue;

    const isSelf = m.from === m.to || m.kind === 'self';
    const edgeSpec: EdgeSpec = {
      id: m.id,
      from: m.from,
      to: m.to,
      label: m.label,
      kind: isSelf ? 'loop' : 'directed',
      dashed: Boolean(m.dashed || m.kind === 'reply'),
      tone: m.tone,
      loopSide: 'right',
    };

    if (isSelf) {
      const startX = na.cx + (isActiveAtRow(m.from, r) ? actW / 2 : 0);
      edges.push({
        spec: edgeSpec,
        route: selfLoopPath(startX, y + 6, 26, 36, 'right'),
        fromSide: 'right',
        toSide: 'right',
        isLoop: true,
        isBoundaryFrom: false,
        isBoundaryTo: false,
        seqRow: r,
        seqNote: m.note,
      });
    } else {
      const goingRight = nb.cx >= na.cx;
      const offsetA = (isActiveAtRow(m.from, r) ? actW / 2 : 0) * (goingRight ? 1 : -1);
      const offsetB = (isActiveAtRow(m.to, r) ? actW / 2 : 0) * (goingRight ? -1 : 1);
      edges.push({
        spec: edgeSpec,
        route: straightPath({ x: na.cx + offsetA, y }, { x: nb.cx + offsetB, y }),
        fromSide: goingRight ? 'right' : 'left',
        toSide: goingRight ? 'left' : 'right',
        isLoop: false,
        isBoundaryFrom: false,
        isBoundaryTo: false,
        seqRow: r,
        seqNote: m.note,
      });
    }
  }

  // Depth frames if sequence diagram is nested inside a composite node
  let innerFrame: Rect | undefined;
  const ancestorFrames: Array<{ rect: Rect; rx: number; opacity: number }> = [];
  if (depth >= 1) {
    const inset = (depth - 1) * 7 + 22;
    innerFrame = { x: inset, y: inset, w: width - inset * 2, h: height - inset * 2 };
    for (let k = 1; k < depth; k++) {
      const gap = k * 7;
      ancestorFrames.push({
        rect: {
          x: innerFrame.x - gap,
          y: innerFrame.y - gap,
          w: innerFrame.w + gap * 2,
          h: innerFrame.h + gap * 2,
        },
        rx: 4 + k * 2,
        opacity: Math.max(0.32, 0.62 - (k - 1) * 0.16),
      });
    }
  }

  return {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    depth,
    nodes,
    nodeOrder,
    edges,
    zones: [],
    innerFrame,
    ancestorFrames,
    sequence: { lifelines, activations, fragments, rowCount },
  };
}

// ── Graph Auto-Ranking ────────────────────────────────────────────────────────

function buildAutoRanks(nodes: NodeSpec[], edges: EdgeSpec[]): Map<string, { rank: number; lane: number }> {
  const result = new Map<string, { rank: number; lane: number }>();
  const allHaveHints = nodes.every((n) => n.rank !== undefined);
  if (allHaveHints) {
    const laneCounters = new Map<number, number>();
    for (const n of nodes) {
      const r = n.rank!;
      const lane = n.lane ?? laneCounters.get(r) ?? 0;
      laneCounters.set(r, Math.max(laneCounters.get(r) ?? 0, Math.floor(lane) + 1));
      result.set(n.id, { rank: r, lane });
    }
    return result;
  }

  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (isBoundaryAnchor(e.from) || isBoundaryAnchor(e.to) || e.from === e.to) continue;
    adj.get(e.from)?.push(e.to);
    inDeg.set(e.to, (inDeg.get(e.to) ?? 0) + 1);
  }

  const rankMap = new Map<string, number>();
  const queue: string[] = [];
  for (const n of nodes) {
    if (n.rank !== undefined) {
      rankMap.set(n.id, n.rank);
    } else if ((inDeg.get(n.id) ?? 0) === 0) {
      rankMap.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0 && nodes.length > 0) {
    rankMap.set(nodes[0]!.id, 0);
    queue.push(nodes[0]!.id);
  }

  let guard = 0;
  while (queue.length > 0 && guard++ < nodes.length * 4) {
    const u = queue.shift()!;
    const ru = rankMap.get(u) ?? 0;
    for (const v of adj.get(u) ?? []) {
      const prev = rankMap.get(v) ?? -1;
      if (ru + 1 > prev) {
        rankMap.set(v, ru + 1);
        queue.push(v);
      }
    }
  }

  const byRank = new Map<number, NodeSpec[]>();
  for (const n of nodes) {
    const r = n.rank ?? rankMap.get(n.id) ?? 0;
    if (!byRank.has(r)) byRank.set(r, []);
    byRank.get(r)!.push(n);
  }
  for (const [r, list] of byRank) {
    list.forEach((n, idx) => {
      const defaultLane = idx - (list.length - 1) / 2;
      result.set(n.id, { rank: r, lane: n.lane ?? defaultLane });
    });
  }
  return result;
}

// ── Main Layout Entry ─────────────────────────────────────────────────────────

export function layoutScene(spec: SceneSpec, depth = 0): SceneLayout {
  const { layout } = spec;

  if (layout.kind === 'sequence' && layout.sequence) {
    return layoutSequenceScene(spec, layout.sequence, depth);
  }

  if (layout.kind === 'table' && layout.table) {
    const width = layout.width ?? 680;
    const rowCount = layout.table.rows.length;
    const headerH = layout.table.title ? 82 : 44;
    const rowH = 56;
    const height = headerH + rowCount * rowH + 24;
    return {
      width,
      height,
      viewBox: `0 0 ${width} ${height}`,
      depth,
      nodes: new Map(),
      nodeOrder: [],
      edges: [],
      zones: [],
      ancestorFrames: [],
      tableRect: { x: 16, y: 12, w: width - 32, h: height - 24 },
    };
  }

  const nodeSpecs = spec.nodes ?? [];
  const edgeSpecs = spec.edges ?? [];
  const zoneSpecs = spec.zones ?? [];

  // 1. Measure intrinsic sizes
  const rawSizes = new Map<string, { w: number; h: number }>();
  for (const n of nodeSpecs) {
    rawSizes.set(n.id, measureNodeSize(n));
  }

  const equalize = layout.equalize !== false;
  if (equalize && layout.kind === 'row' && nodeSpecs.length > 1) {
    const regularNodes = nodeSpecs.filter((n) => n.kind !== 'initial' && n.kind !== 'final');
    if (regularNodes.length > 1) {
      const maxH = Math.max(...regularNodes.map((n) => rawSizes.get(n.id)!.h));
      for (const n of regularNodes) {
        if (n.h === undefined) rawSizes.get(n.id)!.h = maxH;
      }
    }
  } else if (equalize && layout.kind === 'column' && nodeSpecs.length > 1) {
    const regularNodes = nodeSpecs.filter((n) => n.kind !== 'initial' && n.kind !== 'final');
    if (regularNodes.length > 1) {
      const maxW = Math.max(...regularNodes.map((n) => rawSizes.get(n.id)!.w));
      for (const n of regularNodes) {
        if (n.w === undefined) rawSizes.get(n.id)!.w = maxW;
      }
    }
  }

  // 2. Place nodes in local coordinates
  const rawPositions = new Map<string, { x: number; y: number }>();
  const gapX = layout.gapX ?? 96;
  const gapY = layout.gapY ?? 76;

  if (layout.kind === 'row') {
    let cursorX = 0;
    const maxH = nodeSpecs.length ? Math.max(...nodeSpecs.map((n) => rawSizes.get(n.id)!.h)) : 84;
    for (const n of nodeSpecs) {
      const sz = rawSizes.get(n.id)!;
      rawPositions.set(n.id, {
        x: n.x ?? cursorX,
        y: n.y ?? (maxH - sz.h) / 2,
      });
      const nextNode = nodeSpecs[nodeSpecs.indexOf(n) + 1];
      const stepGap =
        n.kind === 'initial'
          ? Math.min(gapX, 54)
          : nextNode?.kind === 'final'
            ? Math.max(gapX, 126)
            : gapX;
      cursorX += sz.w + stepGap;
    }
  } else if (layout.kind === 'column') {
    let cursorY = 0;
    const maxW = nodeSpecs.length ? Math.max(...nodeSpecs.map((n) => rawSizes.get(n.id)!.w)) : 140;
    for (const n of nodeSpecs) {
      const sz = rawSizes.get(n.id)!;
      rawPositions.set(n.id, {
        x: n.x ?? (maxW - sz.w) / 2,
        y: n.y ?? cursorY,
      });
      const stepGap = n.kind === 'initial' ? Math.min(gapY, 44) : gapY;
      cursorY += sz.h + stepGap;
    }
  } else if (layout.kind === 'grid') {
    const cols = Math.max(1, layout.cols ?? 3);
    const regularSizes = nodeSpecs.filter((n) => n.kind !== 'initial' && n.kind !== 'final').map((n) => rawSizes.get(n.id)!);
    const cellW = Math.max(146, ...regularSizes.map((s) => s.w));
    const cellH = Math.max(88, ...regularSizes.map((s) => s.h));
    nodeSpecs.forEach((n, idx) => {
      const col = n.at ? n.at[0] : idx % cols;
      const row = n.at ? n.at[1] : Math.floor(idx / cols);
      const colSpan = n.span ? n.span[0] : 1;
      const rowSpan = n.span ? n.span[1] : 1;
      const sz = rawSizes.get(n.id)!;
      const boxW = colSpan * cellW + (colSpan - 1) * gapX;
      const boxH = rowSpan * cellH + (rowSpan - 1) * gapY;
      rawPositions.set(n.id, {
        x: n.x ?? col * (cellW + gapX) + (boxW - sz.w) / 2,
        y: n.y ?? row * (cellH + gapY) + (boxH - sz.h) / 2,
      });
    });
  } else if (layout.kind === 'branch') {
    const dir = layout.dir ?? 'TB';
    const placement = buildAutoRanks(nodeSpecs, edgeSpecs);
    const regularSizes = nodeSpecs.filter((n) => n.kind !== 'initial' && n.kind !== 'final').map((n) => rawSizes.get(n.id)!);
    const maxW = Math.max(150, ...regularSizes.map((s) => s.w));
    const maxH = Math.max(84, ...regularSizes.map((s) => s.h));

    for (const n of nodeSpecs) {
      const sz = rawSizes.get(n.id)!;
      const { rank, lane } = placement.get(n.id) ?? { rank: 0, lane: 0 };
      if (dir === 'TB') {
        const cx = lane * (maxW + gapX);
        const cy = rank * (maxH + gapY);
        rawPositions.set(n.id, {
          x: n.x ?? cx - sz.w / 2,
          y: n.y ?? cy - sz.h / 2,
        });
      } else {
        const cx = rank * (maxW + gapX);
        const cy = lane * (maxH + gapY);
        rawPositions.set(n.id, {
          x: n.x ?? cx - sz.w / 2,
          y: n.y ?? cy - sz.h / 2,
        });
      }
    }
  } else {
    nodeSpecs.forEach((n, idx) => {
      rawPositions.set(n.id, {
        x: n.x ?? idx * (150 + gapX),
        y: n.y ?? 0,
      });
    });
  }

  // 3. Detect extra clearance (loops, bowed arcs, zones, depth container frames, boundary ports)
  const hasTopLoop = edgeSpecs.some((e) => (e.kind === 'loop' || e.from === e.to) && (e.loopSide ?? 'top') === 'top');
  const hasBottomLoop = edgeSpecs.some((e) => (e.kind === 'loop' || e.from === e.to) && e.loopSide === 'bottom');
  const hasRightLoop = edgeSpecs.some((e) => (e.kind === 'loop' || e.from === e.to) && e.loopSide === 'right');
  const maxAbsBow = Math.max(0, ...edgeSpecs.map((e) => (e.route === 'arc' || e.bow ? Math.abs(e.bow ?? 34) : 0)));
  const maxPosBow = maxAbsBow;
  const maxNegBow = maxAbsBow;

  const hasBoundaryLeft = edgeSpecs.some((e) => e.from === 'in:left' || e.to === 'out:left');
  const hasBoundaryRight = edgeSpecs.some((e) => e.from === 'in:right' || e.to === 'out:right');
  const hasBoundaryTop = edgeSpecs.some((e) => e.from === 'in:top' || e.to === 'out:top');
  const hasBoundaryBottom = edgeSpecs.some((e) => e.from === 'in:bottom' || e.to === 'out:bottom');

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodeSpecs) {
    const pos = rawPositions.get(n.id)!;
    const sz = rawSizes.get(n.id)!;
    const extra = n.subgraph || n.kind === 'composite' ? 5 : 0;
    minX = Math.min(minX, pos.x - extra);
    minY = Math.min(minY, pos.y - extra);
    maxX = Math.max(maxX, pos.x + sz.w + extra);
    maxY = Math.max(maxY, pos.y + sz.h + extra);
  }
  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 480;
    maxY = 180;
  }

  const zoneTopPad = zoneSpecs.length > 0 ? 44 : 0;
  const zoneSidePad = zoneSpecs.length > 0 ? 28 : 0;

  // Give generous clickable outer margin when zoomed in (depth >= 1) so click-outside feels effortless!
  const outerDepthPad = depth > 0 ? Math.max(0, depth - 1) * 8 + 24 : 0;
  const padLeft = (hasBoundaryLeft ? 92 : 38) + zoneSidePad + outerDepthPad;
  const padRight = (hasBoundaryRight ? 92 : hasRightLoop ? 98 : 38) + zoneSidePad + outerDepthPad;
  const padTop =
    Math.max(hasTopLoop ? 82 : hasBoundaryTop ? 74 : depth > 0 ? 52 : 34, maxPosBow + 38) + zoneTopPad + outerDepthPad;
  const padBottom =
    Math.max(hasBottomLoop ? 82 : hasBoundaryBottom ? 74 : depth > 0 ? 50 : 34, maxNegBow + 40) +
    zoneSidePad +
    outerDepthPad;

  const contentW = maxX - minX;
  const contentH = maxY - minY;
  const targetWidth = Math.max(layout.width ?? 0, contentW + padLeft + padRight);
  const extraCenterX = (targetWidth - (contentW + padLeft + padRight)) / 2;

  const shiftX = padLeft + extraCenterX - minX;
  const shiftY = padTop - minY;

  const width = Math.ceil(targetWidth);
  const height = Math.ceil(contentH + padTop + padBottom);

  // 4. Final shifted node rectangles
  const nodes = new Map<string, NodeLayout>();
  const nodeOrder: NodeLayout[] = [];
  for (const n of nodeSpecs) {
    const pos = rawPositions.get(n.id)!;
    const sz = rawSizes.get(n.id)!;
    const x = pos.x + shiftX;
    const y = pos.y + shiftY;
    const nl: NodeLayout = {
      spec: n,
      x,
      y,
      w: sz.w,
      h: sz.h,
      cx: x + sz.w / 2,
      cy: y + sz.h / 2,
      isComposite: Boolean(n.subgraph) || n.kind === 'composite',
    };
    nodes.set(n.id, nl);
    nodeOrder.push(nl);
  }

  // 5. Depth-encoded outer container frames (generous clickable step-out margin outside!)
  let innerFrame: Rect | undefined;
  const ancestorFrames: Array<{ rect: Rect; rx: number; opacity: number }> = [];
  if (depth >= 1) {
    const inset = (depth - 1) * 7 + 22;
    innerFrame = {
      x: inset,
      y: inset,
      w: width - inset * 2,
      h: height - inset * 2,
    };
    for (let k = 1; k < depth; k++) {
      const gap = k * 7;
      ancestorFrames.push({
        rect: {
          x: innerFrame.x - gap,
          y: innerFrame.y - gap,
          w: innerFrame.w + gap * 2,
          h: innerFrame.h + gap * 2,
        },
        rx: 4 + k * 2,
        opacity: Math.max(0.32, 0.62 - (k - 1) * 0.16),
      });
    }
  }

  // 6. Compute zone / superstate bounds around members
  const zones: ZoneLayout[] = [];
  for (const z of zoneSpecs) {
    const members = z.members.map((id) => nodes.get(id)).filter((n): n is NodeLayout => Boolean(n));
    if (members.length === 0) continue;
    const pad = z.pad ?? (z.variant === 'superstate' ? 28 : 22);
    const topExtra = z.variant === 'superstate' ? 34 : z.label ? 18 : 0;
    const zx1 = Math.min(...members.map((m) => m.x)) - pad;
    const zy1 = Math.min(...members.map((m) => m.y)) - (pad + topExtra);
    const zx2 = Math.max(...members.map((m) => m.x + m.w)) + pad;
    const zy2 = Math.max(...members.map((m) => m.y + m.h)) + pad;
    zones.push({
      spec: z,
      rect: { x: zx1, y: zy1, w: zx2 - zx1, h: zy2 - zy1 },
    });
  }

  // 7. Count multi-wire port attachments for clean fanning
  const portUsage = new Map<string, string[]>();
  const resolvedSides = new Map<string, { fromSide: PortSide; toSide: PortSide }>();

  for (const e of edgeSpecs) {
    const isLoop = e.kind === 'loop' || e.from === e.to;
    if (isLoop) {
      resolvedSides.set(e.id, { fromSide: e.loopSide ?? 'top', toSide: e.loopSide ?? 'top' });
      continue;
    }

    const fromIsBound = isBoundaryAnchor(e.from);
    const toIsBound = isBoundaryAnchor(e.to);

    let fromSide: PortSide = e.fromPort ?? 'right';
    let toSide: PortSide = e.toPort ?? 'left';

    if (fromIsBound && !toIsBound) {
      const bSide = boundarySide(e.from as BoundaryAnchor);
      fromSide = bSide;
      toSide = e.toPort ?? bSide;
    } else if (!fromIsBound && toIsBound) {
      const bSide = boundarySide(e.to as BoundaryAnchor);
      toSide = bSide;
      fromSide = e.fromPort ?? bSide;
    } else if (!fromIsBound && !toIsBound) {
      const na = nodes.get(e.from);
      const nb = nodes.get(e.to);
      if (na && nb) {
        const auto = chooseSides(na, nb);
        fromSide = e.fromPort ?? auto.fromSide;
        toSide = e.toPort ?? auto.toSide;
      }
    }

    resolvedSides.set(e.id, { fromSide, toSide });

    if (!fromIsBound) {
      const key = `${e.from}:${fromSide}`;
      if (!portUsage.has(key)) portUsage.set(key, []);
      portUsage.get(key)!.push(`${e.id}:from`);
    }
    if (!toIsBound) {
      const key = `${e.to}:${toSide}`;
      if (!portUsage.has(key)) portUsage.set(key, []);
      portUsage.get(key)!.push(`${e.id}:to`);
    }
  }

  // 8. Route every edge cleanly
  const edges: EdgeLayout[] = [];
  for (const e of edgeSpecs) {
    const isLoop = e.kind === 'loop' || e.from === e.to;
    const isBoundaryFrom = isBoundaryAnchor(e.from);
    const isBoundaryTo = isBoundaryAnchor(e.to);
    const { fromSide, toSide } = resolvedSides.get(e.id) ?? { fromSide: 'right', toSide: 'left' };

    if (isLoop) {
      const node = nodes.get(e.from);
      if (!node) continue;
      const side = e.loopSide ?? 'top';
      let anchorX = node.cx;
      let anchorY = node.y;
      let span = Math.min(58, Math.max(40, node.w * 0.42));
      if (side === 'bottom') {
        anchorY = node.y + node.h;
      } else if (side === 'right') {
        anchorX = node.x + node.w;
        anchorY = node.cy;
        span = Math.min(44, Math.max(28, node.h * 0.45));
      } else if (side === 'left') {
        anchorX = node.x;
        anchorY = node.cy;
        span = Math.min(44, Math.max(28, node.h * 0.45));
      }
      edges.push({
        spec: e,
        route: selfLoopPath(anchorX, anchorY, span, 24, side),
        fromSide: side,
        toSide: side,
        isLoop: true,
        isBoundaryFrom: false,
        isBoundaryTo: false,
      });
      continue;
    }

    const frame = innerFrame ?? { x: 8, y: 8, w: width - 16, h: height - 16 };
    let start: Point;
    let end: Point;

    if (isBoundaryFrom) {
      const target = nodes.get(e.to);
      if (!target) continue;
      const list = portUsage.get(`${e.to}:${toSide}`) ?? [];
      const idx = Math.max(0, list.indexOf(`${e.id}:to`));
      end = getPortPoint(target, toSide, idx, list.length);
      const bSide = boundarySide(e.from as BoundaryAnchor);
      if (bSide === 'left') start = { x: frame.x, y: end.y };
      else if (bSide === 'right') start = { x: frame.x + frame.w, y: end.y };
      else if (bSide === 'top') start = { x: end.x, y: frame.y };
      else start = { x: end.x, y: frame.y + frame.h };
    } else if (isBoundaryTo) {
      const source = nodes.get(e.from);
      if (!source) continue;
      const list = portUsage.get(`${e.from}:${fromSide}`) ?? [];
      const idx = Math.max(0, list.indexOf(`${e.id}:from`));
      start = getPortPoint(source, fromSide, idx, list.length);
      const bSide = boundarySide(e.to as BoundaryAnchor);
      if (bSide === 'right') end = { x: frame.x + frame.w, y: start.y };
      else if (bSide === 'left') end = { x: frame.x, y: start.y };
      else if (bSide === 'bottom') end = { x: start.x, y: frame.y + frame.h };
      else end = { x: start.x, y: frame.y };
    } else {
      const source = nodes.get(e.from);
      const target = nodes.get(e.to);
      if (!source || !target) continue;
      const fromList = portUsage.get(`${e.from}:${fromSide}`) ?? [];
      const toList = portUsage.get(`${e.to}:${toSide}`) ?? [];
      start = getPortPoint(source, fromSide, Math.max(0, fromList.indexOf(`${e.id}:from`)), fromList.length);
      end = getPortPoint(target, toSide, Math.max(0, toList.indexOf(`${e.id}:to`)), toList.length);
    }

    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);
    const routeMode = e.route ?? (e.bow ? 'arc' : dx > 6 && dy > 6 ? 'ortho' : 'straight');

    let route: RoutePath;
    if (routeMode === 'arc') {
      route = arcPath(start, end, e.bow ?? 34);
    } else if (routeMode === 'curve') {
      route = curvePath(start, end, 0.5);
    } else if (routeMode === 'ortho' && dx > 3 && dy > 3) {
      const horizontalOut = fromSide === 'left' || fromSide === 'right';
      const horizontalIn = toSide === 'left' || toSide === 'right';
      if (horizontalOut && horizontalIn) {
        const mx = (start.x + end.x) / 2;
        route = orthoPath([start, { x: mx, y: start.y }, { x: mx, y: end.y }, end], 10);
      } else if (!horizontalOut && !horizontalIn) {
        const my = (start.y + end.y) / 2;
        route = orthoPath([start, { x: start.x, y: my }, { x: end.x, y: my }, end], 10);
      } else if (horizontalOut && !horizontalIn) {
        route = orthoPath([start, { x: end.x, y: start.y }, end], 10);
      } else {
        route = orthoPath([start, { x: start.x, y: end.y }, end], 10);
      }
    } else {
      route = straightPath(start, end);
    }

    const normFromSide = isBoundaryFrom ? oppositeSide(boundarySide(e.from as BoundaryAnchor)) : fromSide;
    edges.push({
      spec: e,
      route,
      fromSide: normFromSide,
      toSide,
      isLoop: false,
      isBoundaryFrom,
      isBoundaryTo,
    });
  }

  return {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    depth,
    nodes,
    nodeOrder,
    edges,
    zones,
    innerFrame,
    ancestorFrames,
  };
}
