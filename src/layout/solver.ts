import { isBoundaryAnchor } from '../ir/validate';
import type { BoundaryAnchor, EdgeSpec, NodeSpec, PortSide, SceneSpec, ZoneSpec } from '../ir/types';
import {
  curvePath,
  orthoPath,
  selfLoopPath,
  straightPath,
  type Point,
  type RoutePath,
} from '../primitives/geometry';
import { serifWidth } from '../primitives/measure';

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
}

export interface ZoneLayout {
  spec: ZoneSpec;
  rect: Rect;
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
}

function measureNodeSize(n: NodeSpec): { w: number; h: number } {
  const kind = n.kind ?? (n.subgraph ? 'composite' : 'box');
  const labelW = serifWidth(n.label, 17);
  const subW = n.sublabel ? serifWidth(n.sublabel, 13) : 0;
  let w = Math.max(132, Math.max(labelW, subW) + 46);
  let h = n.sublabel ? 92 : 84;

  if (kind === 'diamond') {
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
    h = 96;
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
  // Composite boxes have a +4px outer border inset beyond inner border
  const out = node.isComposite ? 4 : 0;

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

  // Topological longest-path rank assignment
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

export function layoutScene(spec: SceneSpec, depth = 0): SceneLayout {
  const { layout } = spec;
  const nodeSpecs = spec.nodes ?? [];
  const edgeSpecs = spec.edges ?? [];
  const zoneSpecs = spec.zones ?? [];

  // Standalone hairline meter table layout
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

  // 1. Measure intrinsic sizes
  const rawSizes = new Map<string, { w: number; h: number }>();
  for (const n of nodeSpecs) {
    rawSizes.set(n.id, measureNodeSize(n));
  }

  const equalize = layout.equalize !== false;
  if (equalize && layout.kind === 'row' && nodeSpecs.length > 1) {
    const maxH = Math.max(...nodeSpecs.map((n) => rawSizes.get(n.id)!.h));
    for (const n of nodeSpecs) {
      if (n.h === undefined) rawSizes.get(n.id)!.h = maxH;
    }
  } else if (equalize && layout.kind === 'column' && nodeSpecs.length > 1) {
    const maxW = Math.max(...nodeSpecs.map((n) => rawSizes.get(n.id)!.w));
    for (const n of nodeSpecs) {
      if (n.w === undefined) rawSizes.get(n.id)!.w = maxW;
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
      cursorX += sz.w + gapX;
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
      cursorY += sz.h + gapY;
    }
  } else if (layout.kind === 'grid') {
    const cols = Math.max(1, layout.cols ?? 3);
    const cellW = Math.max(150, ...nodeSpecs.map((n) => rawSizes.get(n.id)!.w));
    const cellH = Math.max(92, ...nodeSpecs.map((n) => rawSizes.get(n.id)!.h));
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
    const maxW = Math.max(156, ...nodeSpecs.map((n) => rawSizes.get(n.id)!.w));
    const maxH = Math.max(88, ...nodeSpecs.map((n) => rawSizes.get(n.id)!.h));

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
    // manual
    nodeSpecs.forEach((n, idx) => {
      rawPositions.set(n.id, {
        x: n.x ?? idx * (150 + gapX),
        y: n.y ?? 0,
      });
    });
  }

  // 3. Detect extra clearance needs (loops, zones, depth container frames, boundary ports)
  const hasTopLoop = edgeSpecs.some((e) => (e.kind === 'loop' || e.from === e.to) && (e.loopSide ?? 'top') === 'top');
  const hasBottomLoop = edgeSpecs.some((e) => (e.kind === 'loop' || e.from === e.to) && e.loopSide === 'bottom');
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

  // Account for zones padding around member nodes
  let zoneTopPad = 0;
  let zoneSidePad = 0;
  if (zoneSpecs.length > 0) {
    zoneTopPad = 36;
    zoneSidePad = 24;
  }

  const outerDepthPad = depth > 0 ? Math.max(0, depth - 1) * 8 + 12 : 0;
  const padLeft = (hasBoundaryLeft ? 92 : 38) + zoneSidePad + outerDepthPad;
  const padRight = (hasBoundaryRight ? 92 : 38) + zoneSidePad + outerDepthPad;
  const padTop =
    (hasTopLoop ? 78 : hasBoundaryTop ? 74 : depth > 0 ? 48 : 34) + zoneTopPad + outerDepthPad;
  const padBottom =
    (hasBottomLoop ? 78 : hasBoundaryBottom ? 74 : depth > 0 ? 48 : 34) + zoneSidePad + outerDepthPad;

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

  // 5. Depth-encoded outer container frames
  let innerFrame: Rect | undefined;
  const ancestorFrames: Array<{ rect: Rect; rx: number; opacity: number }> = [];
  if (depth >= 1) {
    const inset = (depth - 1) * 7 + 10;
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

  // 6. Compute zone bounds around members
  const zones: ZoneLayout[] = [];
  for (const z of zoneSpecs) {
    const members = z.members.map((id) => nodes.get(id)).filter((n): n is NodeLayout => Boolean(n));
    if (members.length === 0) continue;
    const pad = z.pad ?? 22;
    const zx1 = Math.min(...members.map((m) => m.x)) - pad;
    const zy1 = Math.min(...members.map((m) => m.y)) - (z.label ? pad + 18 : pad);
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
      const edgeY = side === 'top' ? node.y : node.y + node.h;
      const spanW = Math.min(58, Math.max(40, node.w * 0.42));
      edges.push({
        spec: e,
        route: selfLoopPath(node.cx, edgeY, spanW, 24, side),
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
    const routeMode = e.route ?? (dx > 6 && dy > 6 ? 'ortho' : 'straight');

    let route: RoutePath;
    if (routeMode === 'curve') {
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

    // Keep consistent side semantics even for boundary edges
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
