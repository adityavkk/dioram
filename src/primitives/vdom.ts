/**
 * Dual-target keyed SVG VNode renderer:
 *  - renderToString(vnode) for zero-DOM SSR, Astro static frames, and unit tests
 *  - patchDOM(el, vnode)   for smooth live keyed reconciliation with clean listener disposal
 */

export const SVG_NS = 'http://www.w3.org/2000/svg';

export type VAttrValue = string | number | boolean | undefined | null | ((ev: Event) => void);

export interface VNode {
  tag: string;
  key?: string;
  attrs: Record<string, VAttrValue>;
  children: Array<VNode | string>;
}

export type VChild = VNode | string | null | undefined | false;

export function svgEl(
  tag: string,
  attrs: Record<string, VAttrValue> = {},
  children: VChild[] = [],
  key?: string,
): VNode {
  const flat: Array<VNode | string> = [];
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    flat.push(c);
  }
  return { tag, key, attrs, children: flat };
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderToString(node: VNode | string): string {
  if (typeof node === 'string') return escapeXml(node);
  let attrStr = '';
  for (const [k, v] of Object.entries(node.attrs)) {
    if (v === undefined || v === null || v === false || typeof v === 'function') continue;
    if (k === 'key') continue;
    const val = v === true ? '' : String(v);
    attrStr += ` ${k}="${escapeXml(val)}"`;
  }
  if (node.children.length === 0) {
    return `<${node.tag}${attrStr}/>`;
  }
  const inner = node.children.map((c) => renderToString(c)).join('');
  return `<${node.tag}${attrStr}>${inner}</${node.tag}>`;
}

// ── Live Keyed DOM Patcher ────────────────────────────────────────────────────

interface ManagedElement extends SVGElement {
  __dioKey?: string;
  __dioAttrs?: Record<string, VAttrValue>;
  __dioListeners?: Record<string, (ev: Event) => void>;
}

function applyAttrs(el: ManagedElement, nextAttrs: Record<string, VAttrValue>): void {
  const prev = el.__dioAttrs ?? {};
  const listeners = (el.__dioListeners ??= {});

  // Remove old attributes / listeners
  for (const k of Object.keys(prev)) {
    if (k in nextAttrs && nextAttrs[k] !== undefined && nextAttrs[k] !== null && nextAttrs[k] !== false) {
      continue;
    }
    if (k.startsWith('on') && typeof prev[k] === 'function') {
      const evName = k.slice(2).toLowerCase();
      if (listeners[evName]) {
        el.removeEventListener(evName, listeners[evName]!);
        delete listeners[evName];
      }
    } else if (k !== 'key') {
      el.removeAttribute(k);
    }
  }

  // Apply updated attributes / listeners
  for (const [k, v] of Object.entries(nextAttrs)) {
    if (k === 'key') continue;
    if (v === undefined || v === null || v === false) continue;

    if (k.startsWith('on') && typeof v === 'function') {
      const evName = k.slice(2).toLowerCase();
      if (listeners[evName] !== v) {
        if (listeners[evName]) el.removeEventListener(evName, listeners[evName]!);
        el.addEventListener(evName, v);
        listeners[evName] = v;
      }
      continue;
    }

    const strVal = v === true ? '' : String(v);
    if (prev[k] !== v) {
      el.setAttribute(k, strVal);
    }
  }

  el.__dioAttrs = nextAttrs;
}

function createDomNode(v: VNode | string): Node {
  if (typeof v === 'string') return document.createTextNode(v);
  const el = document.createElementNS(SVG_NS, v.tag) as ManagedElement;
  if (v.key !== undefined) el.__dioKey = v.key;
  applyAttrs(el, v.attrs);
  for (const child of v.children) {
    el.appendChild(createDomNode(child));
  }
  return el;
}

function patchChildren(parent: Element, nextChildren: Array<VNode | string>): void {
  const existingByKey = new Map<string, ManagedElement>();
  const existingUnkeyed: Node[] = [];

  for (const child of Array.from(parent.childNodes)) {
    const k = (child as ManagedElement).__dioKey;
    if (k !== undefined) {
      existingByKey.set(k, child as ManagedElement);
    } else {
      existingUnkeyed.push(child);
    }
  }

  let unkeyedIdx = 0;
  const desiredNodes: Node[] = [];

  for (const v of nextChildren) {
    if (typeof v === 'string') {
      const candidate = existingUnkeyed[unkeyedIdx];
      if (candidate && candidate.nodeType === Node.TEXT_NODE) {
        if (candidate.textContent !== v) candidate.textContent = v;
        desiredNodes.push(candidate);
        unkeyedIdx++;
      } else {
        desiredNodes.push(document.createTextNode(v));
      }
      continue;
    }

    let match: ManagedElement | undefined;
    if (v.key !== undefined && existingByKey.has(v.key)) {
      const found = existingByKey.get(v.key)!;
      if (found.tagName === v.tag) {
        match = found;
        existingByKey.delete(v.key);
      }
    } else if (v.key === undefined) {
      const candidate = existingUnkeyed[unkeyedIdx];
      if (candidate && candidate.nodeType === Node.ELEMENT_NODE && (candidate as Element).tagName === v.tag) {
        match = candidate as ManagedElement;
        unkeyedIdx++;
      }
    }

    if (match) {
      applyAttrs(match, v.attrs);
      patchChildren(match, v.children);
      desiredNodes.push(match);
    } else {
      desiredNodes.push(createDomNode(v));
    }
  }

  // Remove stale nodes not in desiredNodes
  const keepSet = new Set(desiredNodes);
  for (const child of Array.from(parent.childNodes)) {
    if (!keepSet.has(child)) {
      parent.removeChild(child);
    }
  }

  // Reorder/insert desired nodes cleanly
  for (let i = 0; i < desiredNodes.length; i++) {
    const desired = desiredNodes[i]!;
    const current = parent.childNodes[i];
    if (current !== desired) {
      parent.insertBefore(desired, current ?? null);
    }
  }
}

export function patchSVG(root: SVGSVGElement, vnode: VNode): void {
  applyAttrs(root as ManagedElement, vnode.attrs);
  patchChildren(root, vnode.children);
}
