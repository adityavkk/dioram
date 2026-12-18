import type {
  EvaluatedFrame,
  MeterTableSpec,
  NodeWidgetSpec,
  SceneSpec,
} from '../ir/types';
import type {
  EdgeLayout,
  NodeLayout,
  Rect,
  SceneLayout,
  SequenceLayoutData,
} from '../layout/solver';
import {
  arrowHeadPoints,
  clamp,
  crowFootPath,
  hexPoints,
  lerp,
  r1,
} from './geometry';
import { monoWidth, pillWidth, serifWidth } from './measure';
import { svgEl, type VChild, type VNode } from './vdom';

export interface RenderCallbacks {
  onDrillDown?: (nodeId: string) => void;
  onStepOut?: () => void;
  parentLabel?: string;
}

function renderMeterTable(table: MeterTableSpec, rect: Rect): VNode {
  const children: VChild[] = [];
  let y = rect.y + 18;

  if (table.title) {
    children.push(
      svgEl('text', { x: r1(rect.x), y: r1(y), class: 't-table-title' }, [table.title], 'tbl-title'),
    );
    y += 14;
    children.push(
      svgEl(
        'line',
        { x1: r1(rect.x), y1: r1(y), x2: r1(rect.x + rect.w), y2: r1(y), class: 'dio-table-rule-strong' },
        [],
        'tbl-top-rule',
      ),
    );
    y += 26;
  }

  const col1Center = rect.x + rect.w * 0.16;
  const barX = rect.x + rect.w * 0.34;
  const barW = rect.w * 0.62;
  const col2Center = barX + barW / 2;

  children.push(
    svgEl('text', { x: r1(col1Center), y: r1(y), class: 't-table-head mid' }, [table.columns[0]], 'tbl-h0'),
    svgEl('text', { x: r1(col2Center), y: r1(y), class: 't-table-head mid' }, [table.columns[1]], 'tbl-h1'),
  );
  y += 14;
  children.push(
    svgEl(
      'line',
      { x1: r1(rect.x), y1: r1(y), x2: r1(rect.x + rect.w), y2: r1(y), class: 'dio-table-rule-strong' },
      [],
      'tbl-head-rule',
    ),
  );

  const rowH = 56;
  table.rows.forEach((row, idx) => {
    const rowTop = y + idx * rowH;
    const rowMidY = rowTop + rowH / 2 + 4;
    const frac = clamp(row.value / Math.max(0.0001, row.max), 0, 1);
    const valStr = Number.isInteger(row.value)
      ? `${row.value}${row.unit ?? ''}`
      : `${Math.round(row.value)}${row.unit ?? ''}`;
    const barY = rowTop + rowH - 16;

    if (idx > 0) {
      children.push(
        svgEl(
          'line',
          { x1: r1(rect.x), y1: r1(rowTop), x2: r1(rect.x + rect.w), y2: r1(rowTop), class: 'dio-table-rule' },
          [],
          `tbl-sep-${row.id}`,
        ),
      );
    }

    const rowChildren: VChild[] = [
      svgEl('text', { x: r1(col1Center), y: r1(rowMidY), class: 't-table-cell mid' }, [row.label]),
      svgEl('text', { x: r1(col2Center), y: r1(barY - 9), class: 't-table-val mid' }, [valStr]),
      svgEl('rect', { x: r1(barX), y: r1(barY), width: r1(barW), height: 5, class: 'dio-bar-track' }),
      svgEl('rect', {
        x: r1(barX),
        y: r1(barY),
        width: r1(barW * frac),
        height: 5,
        class: 'dio-bar-fill',
        'data-tone': row.tone ?? 'neutral',
      }),
    ];

    if (row.threshold !== undefined) {
      const tx = barX + barW * clamp(row.threshold / Math.max(0.0001, row.max), 0, 1);
      rowChildren.push(
        svgEl('line', {
          x1: r1(tx),
          y1: r1(barY - 4),
          x2: r1(tx),
          y2: r1(barY + 9),
          class: 'dio-meter-threshold',
        }),
      );
    }

    children.push(svgEl('g', { class: 'dio-meter-row' }, rowChildren, `tbl-row-${row.id}`));
  });

  return svgEl('g', { class: 'dio-meter-table' }, children, 'meter-table');
}

function renderSequenceBackdrop(seq: SequenceLayoutData): VNode {
  const children: VChild[] = [];

  // Combined UML/MSC fragments (alt, opt, loop, par, critical)
  for (const frag of seq.fragments) {
    const { x, y, w, h } = frag.rect;
    const op = frag.spec.kind;
    const tabW = Math.max(44, monoWidth(op, 11.5) + 22);
    const tabH = 21;
    // Classic notched pentagon operator tab
    const tabPath = `M${r1(x)},${r1(y)} H${r1(x + tabW)} V${r1(y + tabH - 6)} L${r1(x + tabW - 6)},${r1(y + tabH)} H${r1(x)} Z`;

    const fChildren: VChild[] = [
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, class: 'dio-seq-frag' }, [], 'box'),
      svgEl('path', { d: tabPath, class: 'dio-seq-frag-tab' }, [], 'tab'),
      svgEl('text', { x: r1(x + 9), y: r1(y + 14.5), class: 't-seq-op' }, [op], 'op'),
      svgEl('text', { x: r1(x + tabW + 10), y: r1(y + 14.5), class: 't-seq-cond' }, [`[${frag.spec.label}]`], 'cond'),
    ];

    if (frag.elseY !== undefined) {
      fChildren.push(
        svgEl(
          'line',
          { x1: r1(x), y1: r1(frag.elseY), x2: r1(x + w), y2: r1(frag.elseY), class: 'dio-seq-frag-else' },
          [],
          'else-line',
        ),
      );
      if (frag.spec.elseLabel) {
        fChildren.push(
          svgEl('text', { x: r1(x + 12), y: r1(frag.elseY + 15), class: 't-seq-cond' }, [`[${frag.spec.elseLabel}]`], 'else-lbl'),
        );
      }
    }

    children.push(svgEl('g', { class: 'dio-seq-fragment' }, fChildren, `frag:${frag.spec.id}`));
  }

  // Lifelines
  for (const ll of seq.lifelines) {
    children.push(
      svgEl(
        'line',
        { x1: r1(ll.x), y1: r1(ll.y1), x2: r1(ll.x), y2: r1(ll.y2), class: 'dio-lifeline' },
        [],
        `ll:${ll.participantId}`,
      ),
    );
  }

  // Activation bars
  for (let i = 0; i < seq.activations.length; i++) {
    const a = seq.activations[i]!;
    children.push(
      svgEl(
        'rect',
        {
          x: r1(a.x),
          y: r1(a.y),
          width: r1(a.w),
          height: r1(a.h),
          rx: 2,
          class: 'dio-activation',
          'data-tone': a.tone,
        },
        [],
        `act:${a.participantId}:${i}`,
      ),
    );
  }

  return svgEl('g', { class: 'dio-layer-sequence' }, children, 'layer-sequence');
}

function renderWidgetInsideNode(node: NodeLayout, widget: NodeWidgetSpec): VChild[] {
  const { cx, y, w, h } = node;

  if (widget.kind === 'slots') {
    const slotSize = 13;
    const gap = 5;
    const totalW = widget.capacity * slotSize + (widget.capacity - 1) * gap;
    const startX = cx - totalW / 2;
    const slotY = y + h * 0.57;
    const items: VChild[] = [];
    for (let i = 0; i < widget.capacity; i++) {
      const filled = i < widget.filled;
      items.push(
        svgEl(
          'rect',
          {
            x: r1(startX + i * (slotSize + gap)),
            y: r1(slotY),
            width: slotSize,
            height: slotSize,
            rx: 3,
            class: filled ? 'dio-slot-filled' : 'dio-slot-empty',
            'data-tone': widget.tone ?? 'neutral',
          },
          [],
          `slot-${i}`,
        ),
      );
    }
    return items;
  }

  if (widget.kind === 'timer') {
    const barW = Math.max(60, w * 0.74);
    const barX = cx - barW / 2;
    const barY = y + h - 24;
    const fillW = barW * clamp(widget.progress, 0, 1);
    return [
      svgEl('text', { x: r1(cx), y: r1(y + 56), class: 't-sub mid' }, [widget.status], 'w-status'),
      svgEl('text', { x: r1(cx), y: r1(barY - 12), class: 't-timer mid' }, [widget.label], 'w-timer'),
      svgEl('rect', { x: r1(barX), y: r1(barY), width: r1(barW), height: 5, class: 'dio-bar-track' }, [], 'w-track'),
      svgEl(
        'rect',
        {
          x: r1(barX),
          y: r1(barY),
          width: r1(fillW),
          height: 5,
          class: 'dio-bar-fill',
          'data-tone': widget.tone ?? 'neutral',
        },
        [],
        'w-fill',
      ),
    ];
  }

  if (widget.kind === 'logCells') {
    const cw = 16;
    const ch = 20;
    const gap = 4;
    const totalW = widget.count * cw + (widget.count - 1) * gap;
    const startX = cx - totalW / 2;
    const cellY = y + h * 0.54;
    const items: VChild[] = [];
    for (let i = 0; i < widget.count; i++) {
      const filled = i < widget.filled;
      items.push(
        svgEl(
          'rect',
          {
            x: r1(startX + i * (cw + gap)),
            y: r1(cellY),
            width: cw,
            height: ch,
            rx: 3,
            class: filled ? 'dio-log-cell-filled' : 'dio-log-cell',
          },
          [],
          `cell-${i}`,
        ),
      );
    }
    if (widget.cursor !== undefined) {
      const cIdx = clamp(widget.cursor, 0, widget.count);
      const curX = cIdx === 0 ? startX - 2 : startX + cIdx * (cw + gap) - gap / 2;
      items.push(
        svgEl(
          'line',
          {
            x1: r1(curX),
            y1: r1(cellY - 4),
            x2: r1(curX),
            y2: r1(cellY + ch + 4),
            class: 'dio-log-cursor',
          },
          [],
          'log-cur',
        ),
        svgEl(
          'path',
          {
            d: `M${r1(curX - 3.5)},${r1(cellY - 9)} h7 l-3.5,4.5 z`,
            class: 'dio-log-cursor-cap',
          },
          [],
          'log-cur-cap',
        ),
      );
    }
    return items;
  }

  if (widget.kind === 'status') {
    const cy = y + h * 0.67;
    const labelW = serifWidth(widget.label, 13);
    const totalW = 20 + labelW;
    const markCx = cx - totalW / 2 + 8;
    const isOk = widget.variant === 'ok';
    const r = 7.5;
    return [
      svgEl(
        'circle',
        { cx: r1(markCx), cy: r1(cy), r, class: isOk ? 'dio-ok-ring' : 'dio-no-ring' },
        [],
        'st-ring',
      ),
      svgEl(
        'path',
        {
          d: isOk
            ? `M${r1(markCx - 3)},${r1(cy + 0.2)} L${r1(markCx - 0.7)},${r1(cy + 2.8)} L${r1(markCx + 3.4)},${r1(cy - 2.6)}`
            : `M${r1(markCx - 2.7)},${r1(cy - 2.7)} L${r1(markCx + 2.7)},${r1(cy + 2.7)} M${r1(markCx + 2.7)},${r1(cy - 2.7)} L${r1(markCx - 2.7)},${r1(cy + 2.7)}`,
          class: isOk ? 'dio-ok-mark' : 'dio-no-mark',
        },
        [],
        'st-mark',
      ),
      svgEl(
        'text',
        {
          x: r1(markCx + 13),
          y: r1(cy + 4.5),
          class: isOk ? 't-sub' : 't-sub t-edge-alert',
        },
        [widget.label],
        'st-txt',
      ),
    ];
  }

  if (widget.kind === 'counter') {
    return [
      svgEl(
        'text',
        { x: r1(cx), y: r1(y + h * 0.66), class: 't-timer mid' },
        [`${widget.label} ${widget.value}`],
        'w-cnt',
      ),
    ];
  }

  return [];
}

function renderNode(node: NodeLayout, frame: EvaluatedFrame, callbacks?: RenderCallbacks): VNode {
  const st = frame.nodes[node.spec.id] ?? {
    tone: node.spec.tone ?? 'neutral',
    state: node.spec.state ?? 'idle',
    sublabel: node.spec.sublabel,
    widget: node.spec.widget,
  };
  const kind = node.spec.kind ?? (node.isComposite ? 'composite' : 'box');
  const { x, y, w, h, cx, cy } = node;
  const children: VChild[] = [];

  if (kind === 'initial') {
    children.push(
      svgEl('circle', { cx: r1(cx), cy: r1(cy), r: 7.5, class: 'dio-initial-dot' }, [], 'init-dot'),
    );
    if (node.spec.label) {
      children.push(
        svgEl('text', { x: r1(cx), y: r1(y + h + 16), class: 't-note mid' }, [node.spec.label], 'lbl'),
      );
    }
  } else if (kind === 'final') {
    children.push(
      svgEl('circle', { cx: r1(cx), cy: r1(cy), r: 11, class: 'dio-final-outer' }, [], 'fin-out'),
      svgEl('circle', { cx: r1(cx), cy: r1(cy), r: 5.5, class: 'dio-final-inner' }, [], 'fin-in'),
    );
    if (node.spec.label) {
      children.push(
        svgEl('text', { x: r1(cx), y: r1(y + h + 16), class: 't-note mid' }, [node.spec.label], 'lbl'),
      );
    }
  } else if (node.isComposite) {
    const rxOuter = kind === 'state' ? 12 : 5;
    const rxInner = kind === 'state' ? 9 : 3;
    children.push(
      svgEl('rect', { x: r1(x - 4), y: r1(y - 4), width: r1(w + 8), height: r1(h + 8), rx: rxOuter, class: 'dio-shape-outer' }, [], 'outer'),
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: rxInner, class: 'dio-shape-inner' }, [], 'inner'),
    );
  } else if (kind === 'state') {
    children.push(svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 11, class: 'dio-shape' }, [], 'state'));
  } else if (kind === 'diamond') {
    const pts = `${r1(cx)},${r1(y)} ${r1(x + w)},${r1(cy)} ${r1(cx)},${r1(y + h)} ${r1(x)},${r1(cy)}`;
    children.push(svgEl('polygon', { points: pts, class: 'dio-shape' }, [], 'shape'));
  } else if (kind === 'agent') {
    const hexCy = cy - 11;
    const r = 21;
    const isFault = st.tone === 'alert' || st.state === 'fault';
    const isSolid = node.spec.variant !== 'outline' && !isFault && (st.tone === 'accent' || st.state === 'active' || node.spec.variant === 'solid');
    const hexCls = isFault ? 'dio-agent-fault' : isSolid ? 'dio-agent-solid' : 'dio-agent-outline';
    const dotCls = isFault ? 'dio-agent-fault-dot' : isSolid ? 'dio-agent-solid-dot' : 'dio-agent-outline-dot';
    children.push(
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, fill: 'var(--dio-paper)', stroke: 'none' }, [], 'bg'),
      svgEl('polygon', { points: hexPoints(cx, hexCy, r), class: hexCls }, [], 'hex'),
      svgEl('circle', { cx: r1(cx), cy: r1(hexCy), r: 3.6, class: dotCls }, [], 'dot'),
    );
  } else if (kind === 'person') {
    const iconY = cy - 12;
    children.push(
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, fill: 'var(--dio-paper)', stroke: 'none' }, [], 'bg'),
      svgEl('circle', { cx: r1(cx), cy: r1(iconY - 9), r: 7.5, class: 'dio-shape' }, [], 'head'),
      svgEl(
        'path',
        {
          d: `M${r1(cx - 14)},${r1(iconY + 13)} C${r1(cx - 14)},${r1(iconY - 2)} ${r1(cx + 14)},${r1(iconY - 2)} ${r1(cx + 14)},${r1(iconY + 13)}`,
          class: 'dio-shape',
        },
        [],
        'shoulders',
      ),
    );
  } else if (kind === 'system') {
    const iconY = cy - 12;
    const sw = 38;
    const sh = 32;
    children.push(
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, fill: 'var(--dio-paper)', stroke: 'none' }, [], 'bg'),
      svgEl('rect', { x: r1(cx - sw / 2), y: r1(iconY - sh / 2), width: sw, height: sh, rx: 5, class: 'dio-shape' }, [], 'sys'),
      ...[0.32, 0.5, 0.68].map((f, i) =>
        svgEl(
          'line',
          {
            x1: r1(cx - sw / 2 + 8),
            y1: r1(iconY - sh / 2 + sh * f),
            x2: r1(cx + sw / 2 - 8),
            y2: r1(iconY - sh / 2 + sh * f),
            class: 'dio-code-rule',
          },
          [],
          `rule-${i}`,
        ),
      ),
    );
  } else if (kind === 'doc') {
    const dw = 30;
    const dh = 36;
    const dx = cx - dw / 2;
    const dy = cy - 30;
    const f = 9;
    children.push(
      svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, fill: 'var(--dio-paper)', stroke: 'none' }, [], 'bg'),
      svgEl('path', { d: `M${r1(dx)},${r1(dy)} H${r1(dx + dw - f)} L${r1(dx + dw)},${r1(dy + f)} V${r1(dy + dh)} H${r1(dx)} Z`, class: 'dio-shape' }, [], 'doc'),
      svgEl('path', { d: `M${r1(dx + dw - f)},${r1(dy)} V${r1(dy + f)} H${r1(dx + dw)}`, class: 'dio-doc-fold' }, [], 'fold'),
      ...[0.46, 0.64, 0.8].map((k, i) =>
        svgEl('line', { x1: r1(dx + 6), y1: r1(dy + dh * k), x2: r1(dx + dw - 6), y2: r1(dy + dh * k), class: 'dio-code-rule' }, [], `dl-${i}`),
      ),
    );
  } else if (kind === 'sandbox') {
    children.push(svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 5, class: 'dio-sandbox' }, [], 'sandbox'));
  } else {
    children.push(svgEl('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: 4, class: 'dio-shape' }, [], 'box'));
  }

  // Labels & internal Harel state actions / widgets (skip for initial/final already rendered above)
  if (kind !== 'initial' && kind !== 'final') {
    const isIconNode = kind === 'agent' || kind === 'person' || kind === 'system' || kind === 'doc';
    const hasActions = Boolean(node.spec.actions?.length);
    let labelY = cy + 6;
    if (isIconNode) {
      labelY = y + h - 14;
    } else if (hasActions) {
      labelY = y + 25;
    } else if (st.widget) {
      if (st.widget.kind === 'timer') labelY = y + 34;
      else if (st.widget.kind === 'logCells') labelY = y + h * 0.30;
      else if (st.widget.kind === 'slots') labelY = y + h * 0.37;
      else labelY = y + h * 0.39;
    } else if (st.sublabel) {
      labelY = cy - 4;
    }

    children.push(svgEl('text', { x: r1(cx), y: r1(labelY), class: 't-name mid' }, [node.spec.label], 'lbl'));

    if (hasActions && node.spec.actions) {
      const divY = y + 36;
      children.push(
        svgEl('line', { x1: r1(x + 6), y1: r1(divY), x2: r1(x + w - 6), y2: r1(divY), class: 'dio-state-divider' }, [], 'sdiv'),
      );
      node.spec.actions.forEach((act, idx) => {
        children.push(
          svgEl('text', { x: r1(x + 14), y: r1(divY + 17 + idx * 18), class: 't-state-action' }, [act], `act-${idx}`),
        );
      });
    } else if (st.sublabel && (!st.widget || st.widget.kind !== 'timer')) {
      children.push(
        svgEl('text', { x: r1(cx), y: r1(labelY + 20), class: 't-sub mid' }, [st.sublabel], 'sub'),
      );
    }

    if (st.widget) {
      children.push(...renderWidgetInsideNode(node, st.widget));
    }
  }

  const attrs: Record<string, string | number | boolean | ((ev: Event) => void) | undefined> = {
    class: 'dio-node',
    'data-node-id': node.spec.id,
    'data-kind': kind,
    'data-tone': st.tone,
    'data-state': st.state,
  };

  if (node.isComposite && node.spec.subgraph) {
    attrs['data-composite'] = 'true';
    attrs.role = 'button';
    attrs.tabindex = 0;
    attrs['aria-label'] = `Inspect ${node.spec.label}`;
    if (callbacks?.onDrillDown) {
      const drill = callbacks.onDrillDown;
      attrs.onClick = (ev: Event) => {
        ev.stopPropagation();
        drill(node.spec.id);
      };
      attrs.onKeydown = (ev: Event) => {
        const ke = ev as KeyboardEvent;
        if (ke.key === 'Enter' || ke.key === ' ') {
          ke.preventDefault();
          ke.stopPropagation();
          drill(node.spec.id);
        }
      };
    }
  }

  return svgEl('g', attrs, children, `node:${node.spec.id}`);
}

function renderEdge(edge: EdgeLayout, frame: EvaluatedFrame, layoutWidth: number): VNode {
  const baseSt = frame.edges[edge.spec.id] ?? {
    tone: edge.spec.tone ?? 'neutral',
    state: edge.spec.state ?? 'idle',
    dashed: Boolean(edge.spec.dashed),
  };

  // Sequence diagram progressive causal horizon: future rows dim quietly during live playback
  const isSeqFuture =
    edge.seqRow !== undefined &&
    frame.activeRow !== undefined &&
    !frame.settled &&
    edge.seqRow > frame.activeRow;

  const st = isSeqFuture ? { ...baseSt, state: 'dim' as const } : baseSt;
  const kind = edge.spec.kind ?? (edge.isLoop ? 'loop' : 'directed');

  const children: VChild[] = [
    svgEl(
      'path',
      {
        d: edge.route.d,
        class: 'dio-wire',
        'data-tone': st.tone,
        'data-state': st.state,
        'data-dashed': st.dashed ? 'true' : undefined,
      },
      [],
      'wire',
    ),
  ];

  // Solid triangular arrowheads
  if (kind !== 'undirected') {
    const showEndArrow = !edge.spec.crowTo && (!edge.isLoop || edge.seqRow !== undefined || edge.spec.loopSide === 'right');
    if (showEndArrow) {
      children.push(
        svgEl(
          'polygon',
          {
            points: arrowHeadPoints(edge.route.end, edge.route.endAngle),
            class: 'dio-arrow',
            'data-tone': st.tone,
            'data-state': st.state,
          },
          [],
          'arr-end',
        ),
      );
    }
    if (kind === 'bidirectional' && !edge.spec.crowFrom) {
      children.push(
        svgEl(
          'polygon',
          {
            points: arrowHeadPoints(edge.route.start, edge.route.startAngle + Math.PI),
            class: 'dio-arrow',
            'data-tone': st.tone,
            'data-state': st.state,
          },
          [],
          'arr-start',
        ),
      );
    }
  }

  if (edge.spec.crowFrom) {
    children.push(
      svgEl(
        'path',
        {
          d: crowFootPath(edge.route.start.x, edge.route.start.y, edge.spec.crowFrom, edge.route.startAngle + Math.PI),
          class: 'dio-crow',
        },
        [],
        'crow-from',
      ),
    );
  }
  if (edge.spec.crowTo) {
    children.push(
      svgEl(
        'path',
        {
          d: crowFootPath(edge.route.end.x, edge.route.end.y, edge.spec.crowTo, edge.route.endAngle),
          class: 'dio-crow',
        },
        [],
        'crow-to',
      ),
    );
  }

  // Haloed label (supporting formal Harel event [guard] / action spans!)
  if (edge.spec.label || edge.spec.guard || edge.spec.action) {
    const lp = edge.route.labelPoint(0.5);
    const angle = edge.route.angleAt(0.5);
    const isMostlyVertical = !edge.isLoop && Math.abs(Math.sin(angle)) > 0.72;
    let lx = lp.x;
    let ly = lp.y;
    let alignCls = 'mid';

    if (edge.isLoop) {
      if (edge.spec.loopSide === 'right') {
        alignCls = '';
        lx = lp.x + 2;
        ly = lp.y;
      } else if (edge.spec.loopSide === 'left') {
        alignCls = 'end';
        lx = lp.x - 2;
        ly = lp.y;
      } else {
        alignCls = 'mid';
        ly = lp.y;
      }
    } else if (edge.spec.route === 'arc' || edge.spec.bow) {
      // Place label on the convex outside of the arc regardless of travel direction (L->R vs R->L)
      const chordMidY = (edge.route.start.y + edge.route.end.y) / 2;
      ly = lp.y <= chordMidY ? lp.y - 13 : lp.y + 19;
      alignCls = 'mid';
    } else if (edge.spec.labelSide === 'below') {
      ly = lp.y + 20;
    } else if (edge.spec.labelSide === 'left') {
      lx = lp.x - 14;
      ly = lp.y + 5;
      alignCls = 'end';
    } else if (edge.spec.labelSide === 'right' || (isMostlyVertical && edge.spec.labelSide !== 'above')) {
      lx = lp.x + 15;
      ly = lp.y + 5;
      alignCls = '';
    } else {
      ly = edge.seqRow !== undefined ? lp.y - 11 : lp.y - 18;
    }

    const toneCls =
      st.tone === 'alert' || st.state === 'fault'
        ? ' t-edge-alert'
        : st.tone === 'accent' || st.state === 'active'
          ? ' t-edge-active'
          : '';

    const spans: VChild[] = [];
    if (edge.spec.label) spans.push(edge.spec.label);
    if (edge.spec.guard) {
      spans.push(svgEl('tspan', { class: 't-guard' }, [` [${edge.spec.guard}]`]));
    }
    if (edge.spec.action) {
      spans.push(svgEl('tspan', { class: 't-code' }, [` / ${edge.spec.action}`]));
    }

    children.push(
      svgEl(
        'text',
        {
          x: r1(lx),
          y: r1(ly),
          class: `t-edge halo${alignCls ? ` ${alignCls}` : ''}${toneCls}`,
        },
        spans,
        'elbl',
      ),
    );
  }

  // Optional right-margin note on a sequence row
  if (edge.seqNote && edge.seqRow !== undefined) {
    children.push(
      svgEl(
        'text',
        { x: r1(layoutWidth - 20), y: r1(edge.route.start.y + 4), class: 't-seq-note end' },
        [edge.seqNote],
        'snote',
      ),
    );
  }

  return svgEl(
    'g',
    {
      class: edge.seqRow !== undefined ? 'dio-edge dio-seq-row' : 'dio-edge',
      'data-edge-id': edge.spec.id,
      'data-state': st.state,
    },
    children,
    `edge:${edge.spec.id}`,
  );
}

function renderTokens(layout: SceneLayout, frame: EvaluatedFrame): VNode {
  const edgeMap = new Map(layout.edges.map((e) => [e.spec.id, e]));
  const items: VChild[] = [];

  for (const tok of frame.tokens) {
    const edge = edgeMap.get(tok.edgeId);
    if (!edge) continue;

    const halfSpan = tok.token === 'pill' ? pillWidth(tok.label ?? '', tok.mono) / 2 + 5 : 10;
    // Sequence lifelines are thin hairlines, so keep tokens cleanly within [0, 1] on sequence rows
    const padU =
      edge.seqRow !== undefined
        ? 0
        : edge.isLoop
          ? 7 / edge.route.length
          : halfSpan / edge.route.length;
    const extendedU = lerp(-padU, 1 + padU, tok.u);
    const pt = edge.route.pointAt(extendedU);

    if (tok.token === 'pulse') {
      const sz = 13;
      items.push(
        svgEl(
          'rect',
          {
            x: r1(pt.x - sz / 2),
            y: r1(pt.y - sz / 2),
            width: sz,
            height: sz,
            rx: 3.2,
            class: 'dio-pulse',
            'data-tone': tok.tone,
            opacity: tok.opacity < 0.999 ? r1(tok.opacity) : undefined,
          },
          [],
          tok.key,
        ),
      );
    } else {
      const label = tok.label ?? '';
      const pw = pillWidth(label, tok.mono);
      const ph = 24;
      items.push(
        svgEl(
          'g',
          {
            class: 'dio-pill',
            transform: `translate(${r1(pt.x)}, ${r1(pt.y)})`,
            opacity: tok.opacity < 0.999 ? r1(tok.opacity) : undefined,
          },
          [
            svgEl('rect', {
              x: r1(-pw / 2),
              y: r1(-ph / 2),
              width: r1(pw),
              height: ph,
              rx: 4.5,
              class: 'dio-pill-bg',
              'data-tone': tok.tone,
            }),
            svgEl(
              'text',
              {
                x: 0,
                y: 4.5,
                class: `${tok.mono ? 't-pill-mono' : 't-pill'} mid`,
              },
              [label],
            ),
          ],
          tok.key,
        ),
      );
    }
  }

  return svgEl('g', { class: 'dio-layer-tokens' }, items, 'layer-tokens');
}

function renderZones(layout: SceneLayout): VNode {
  const items: VChild[] = [];
  for (const z of layout.zones) {
    const { x, y, w, h } = z.rect;
    const variant = z.spec.variant ?? 'dashed';
    const isSuper = variant === 'superstate';
    const children: VChild[] = [
      svgEl(
        'rect',
        { x: r1(x), y: r1(y), width: r1(w), height: r1(h), rx: isSuper ? 12 : 10, class: 'dio-zone', 'data-variant': variant },
        [],
        'zr',
      ),
    ];
    if (isSuper) {
      children.push(
        svgEl('line', { x1: r1(x), y1: r1(y + 30), x2: r1(x + w), y2: r1(y + 30), class: 'dio-superstate-rule' }, [], 'zdiv'),
      );
    }
    if (z.spec.label) {
      children.push(
        svgEl(
          'text',
          {
            x: r1(x + 14),
            y: r1(isSuper ? y + 20 : y + 18),
            class: `t-zone halo${variant === 'muted' ? ' t-zone-muted' : ''}`,
          },
          [z.spec.label],
          'zl',
        ),
      );
    }
    items.push(svgEl('g', { class: 'dio-zone-group' }, children, `zone:${z.spec.id}`));
  }
  return svgEl('g', { class: 'dio-layer-zones' }, items, 'layer-zones');
}

function renderDepthFrames(layout: SceneLayout, callbacks?: RenderCallbacks): VNode | null {
  if (!layout.innerFrame) return null;
  const f = layout.innerFrame;
  const children: VChild[] = [];

  // Spatial step-out zone: clicking anywhere outside the active inner frame zooms out 1 level!
  const stepOutChildren: VChild[] = [];
  if (callbacks?.onStepOut) {
    const onStepOut = callbacks.onStepOut;
    const cutoutD = `M0,0 H${layout.width} V${layout.height} H0 Z M${r1(f.x)},${r1(f.y)} H${r1(f.x + f.w)} V${r1(f.y + f.h)} H${r1(f.x)} Z`;
    stepOutChildren.push(
      svgEl(
        'path',
        {
          d: cutoutD,
          'fill-rule': 'evenodd',
          class: 'dio-step-out-zone',
          role: 'button',
          'aria-label': `Zoom out to ${callbacks.parentLabel ?? 'parent'}`,
          onClick: (ev: Event) => {
            ev.stopPropagation();
            onStepOut();
          },
        },
        [svgEl('title', {}, [`Click outside frame to return to ${callbacks.parentLabel ?? 'parent'}`])],
        'step-out-hit',
      ),
    );
  }

  for (let i = layout.ancestorFrames.length - 1; i >= 0; i--) {
    const af = layout.ancestorFrames[i]!;
    stepOutChildren.push(
      svgEl(
        'rect',
        {
          x: r1(af.rect.x),
          y: r1(af.rect.y),
          width: r1(af.rect.w),
          height: r1(af.rect.h),
          rx: af.rx,
          class: 'dio-frame-ancestor',
          opacity: r1(af.opacity),
          'pointer-events': 'none',
        },
        [],
        `anc-${i}`,
      ),
    );
  }

  stepOutChildren.push(
    svgEl(
      'rect',
      {
        x: r1(f.x),
        y: r1(f.y),
        width: r1(f.w),
        height: r1(f.h),
        rx: 4,
        class: 'dio-frame-inner',
        'pointer-events': 'none',
      },
      [],
      'inner-frame',
    ),
  );

  children.push(svgEl('g', { class: 'dio-step-out-group' }, stepOutChildren, 'step-out-group'));

  // Quiet inline "← Parent" tab seated right on the top-left of the container border (eyes stay on figure!)
  if (callbacks?.onStepOut) {
    const onStepOut = callbacks.onStepOut;
    const label = `← ${callbacks.parentLabel ?? 'Back'}`;
    const tabW = Math.max(66, serifWidth(label, 12) + 18);
    const tabX = f.x + 14;
    const tabY = f.y - 11;
    children.push(
      svgEl(
        'g',
        {
          class: 'dio-frame-back-tab',
          role: 'button',
          tabindex: 0,
          'aria-label': `Zoom out to ${callbacks.parentLabel ?? 'parent'}`,
          onClick: (ev: Event) => {
            ev.stopPropagation();
            onStepOut();
          },
          onKeydown: (ev: Event) => {
            const ke = ev as KeyboardEvent;
            if (ke.key === 'Enter' || ke.key === ' ') {
              ke.preventDefault();
              ke.stopPropagation();
              onStepOut();
            }
          },
        },
        [
          svgEl('rect', { x: r1(tabX), y: r1(tabY), width: r1(tabW), height: 22, rx: 4 }),
          svgEl('text', { x: r1(tabX + tabW / 2), y: r1(tabY + 14.5), class: 'mid' }, [label]),
        ],
        'frame-back-tab',
      ),
    );
  }

  return svgEl('g', { class: 'dio-layer-frames' }, children, 'layer-frames');
}

export function renderSceneSVG(
  spec: SceneSpec,
  layout: SceneLayout,
  frame: EvaluatedFrame,
  callbacks?: RenderCallbacks,
  clipPrefix = 'dio',
): VNode {
  const children: VChild[] = [];

  if (layout.tableRect && frame.table) {
    children.push(renderMeterTable(frame.table, layout.tableRect));
    return svgEl(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: layout.viewBox,
        class: 'dio-svg',
        role: 'img',
        'aria-label': `${spec.title}${frame.narrative ? `: ${frame.narrative}` : ''}`,
      },
      children,
      'svg-root',
    );
  }

  const clipId = `${clipPrefix}-clip-${spec.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${layout.depth}`;
  if (layout.innerFrame) {
    const f = layout.innerFrame;
    children.push(
      svgEl(
        'defs',
        {},
        [
          svgEl(
            'clipPath',
            { id: clipId },
            [svgEl('rect', { x: r1(f.x), y: r1(f.y), width: r1(f.w), height: r1(f.h), rx: 4 })],
            'clip-rect',
          ),
        ],
        'defs',
      ),
    );
  }

  // Layer 0: Zones / Superstates / Sequence Lifelines + Fragments
  const sceneLayers: VChild[] = [];
  if (layout.zones.length > 0) {
    sceneLayers.push(renderZones(layout));
  }
  if (layout.sequence) {
    sceneLayers.push(renderSequenceBackdrop(layout.sequence));
  }

  // Layer A (Edges) -> Layer B (Tokens) -> Layer C (Opaque Nodes / Participant Headers)
  sceneLayers.push(
    svgEl(
      'g',
      { class: 'dio-layer-edges' },
      layout.edges.map((e) => renderEdge(e, frame, layout.width)),
      'layer-edges',
    ),
    renderTokens(layout, frame),
    svgEl(
      'g',
      { class: 'dio-layer-nodes' },
      layout.nodeOrder.map((n) => renderNode(n, frame, callbacks)),
      'layer-nodes',
    ),
  );

  children.push(
    svgEl(
      'g',
      layout.innerFrame ? { 'clip-path': `url(#${clipId})` } : {},
      sceneLayers,
      'scene-content',
    ),
  );

  // Layer D: Depth-encoded outer frames + clickable step-out backdrop + frame back tab
  const frames = renderDepthFrames(layout, callbacks);
  if (frames) children.push(frames);

  return svgEl(
    'svg',
    {
      xmlns: 'http://www.w3.org/2000/svg',
      viewBox: layout.viewBox,
      class: 'dio-svg',
      role: 'img',
      'aria-label': `${spec.title}${frame.narrative ? `: ${frame.narrative}` : ''}`,
    },
    children,
    'svg-root',
  );
}
