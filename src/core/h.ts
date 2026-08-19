/**
 * Minimal keyed SVG virtual DOM.
 *
 * WHY THIS EXISTS
 * The whole animation model rests on element identity. A scene re-renders a
 * fresh declarative tree on every frame, but a `<rect>` that represents the
 * same object must stay the *same DOM node* across renders — otherwise the
 * browser has nothing to transition from and every CSS transition restarts.
 * So: nodes are matched by `key`, patched in place, and only genuinely new
 * keys create elements. That single rule is what buys smooth state changes
 * for free from CSS, with no animation code in the primitives.
 */

const NS = "http://www.w3.org/2000/svg";
const XLINK = "http://www.w3.org/1999/xlink";

export type AttrValue = string | number | boolean;
export type Handler = (event: Event) => void;

export interface VNode {
  tag: string;
  key: string | null;
  attrs: Record<string, AttrValue>;
  text: string | null;
  children: VNode[];
  on: Record<string, Handler> | null;
  /** Set for foreign (HTML) subtrees mounted inside `foreignObject`. */
  html: boolean;
}

export interface Props {
  key?: string | number;
  text?: string | number | null;
  on?: Record<string, Handler>;
  html?: boolean;
  [attr: string]: unknown;
}

export type Child = VNode | null | false | undefined;

/** Build a vnode. Falsy children are dropped so `cond && h(...)` reads clean. */
export function h(tag: string, props: Props = {}, children: Child[] = []): VNode {
  const { key, text, on, html, ...rest } = props;
  const attrs: Record<string, AttrValue> = {};
  for (const [name, value] of Object.entries(rest)) {
    if (value === null || value === undefined || value === false) continue;
    attrs[name] = value as AttrValue;
  }
  return {
    tag,
    key: key === undefined ? null : String(key),
    attrs,
    text: text === undefined || text === null ? null : String(text),
    children: children.filter(Boolean) as VNode[],
    on: on ?? null,
    html: html === true,
  };
}

/** Convenience: an SVG group. */
export const g = (props: Props = {}, children: Child[] = []): VNode => h("g", props, children);

const PREV = "__dioramPrev";
const HANDLERS = "__dioramHandlers";

interface Patchable extends Element {
  [PREV]?: VNode[];
  [HANDLERS]?: Record<string, { fn: Handler }>;
}

/**
 * Render `next` into `parent`, reconciling against the previous render.
 * Accepts falsy children so callers can write `cond && node(...)` inline.
 */
export function render(parent: Element, next: Child[]): void {
  const host = parent as Patchable;
  const vnodes = next.filter(Boolean) as VNode[];
  patchChildren(host, host[PREV] ?? [], vnodes);
  host[PREV] = vnodes;
}

function keyOf(vnode: VNode, index: number): string {
  return vnode.key ?? `\u0000${vnode.tag}:${index}`;
}

function patchChildren(parent: Element, prev: VNode[], next: VNode[]): void {
  const existing = Array.from(parent.childNodes).filter(
    (n): n is Element => n.nodeType === 1,
  );
  const byKey = new Map<string, { vnode: VNode; el: Element }>();
  prev.forEach((vnode, i) => {
    const el = existing[i];
    if (el) byKey.set(keyOf(vnode, i), { vnode, el });
  });

  const kept = new Set<Element>();
  let placed: ChildNode | null = null;

  next.forEach((vnode, i) => {
    const key = keyOf(vnode, i);
    const match = byKey.get(key);
    let el: Element;
    if (match && match.vnode.tag === vnode.tag) {
      el = match.el;
      patchNode(el, match.vnode, vnode);
    } else {
      el = createElement(vnode);
    }
    kept.add(el);
    const target = placed ? placed.nextSibling : parent.firstChild;
    if (target !== el) parent.insertBefore(el, target);
    placed = el;
  });

  for (const el of existing) {
    if (!kept.has(el) && el.parentNode === parent) parent.removeChild(el);
  }
}

function createElement(vnode: VNode): Element {
  const el = vnode.html
    ? document.createElement(vnode.tag)
    : document.createElementNS(NS, vnode.tag);
  for (const [name, value] of Object.entries(vnode.attrs)) setAttr(el, name, value);
  bind(el, vnode);
  if (vnode.text !== null) {
    el.textContent = vnode.text;
  } else if (vnode.children.length > 0) {
    patchChildren(el, [], vnode.children);
    (el as Patchable)[PREV] = vnode.children;
  }
  return el;
}

function patchNode(el: Element, prev: VNode, next: VNode): void {
  for (const name of Object.keys(prev.attrs)) {
    if (!(name in next.attrs)) removeAttr(el, name);
  }
  for (const [name, value] of Object.entries(next.attrs)) {
    if (prev.attrs[name] !== value) setAttr(el, name, value);
  }
  bind(el, next);

  if (next.text !== null) {
    if (prev.text !== next.text) el.textContent = next.text;
    return;
  }
  if (prev.text !== null && next.text === null) el.textContent = "";
  patchChildren(el, prev.children, next.children);
  (el as Patchable)[PREV] = next.children;
}

function setAttr(el: Element, name: string, value: AttrValue): void {
  if (value === true) {
    el.setAttribute(name, "");
    return;
  }
  if (name.startsWith("xlink:")) {
    el.setAttributeNS(XLINK, name, String(value));
    return;
  }
  el.setAttribute(name, String(value));
}

function removeAttr(el: Element, name: string): void {
  if (name.startsWith("xlink:")) el.removeAttributeNS(XLINK, name.slice(6));
  else el.removeAttribute(name);
}

/**
 * Listeners are registered once per element and per event type; the handler
 * body is swapped behind a stable closure. Re-rendering therefore never
 * detaches and reattaches listeners, which keeps click targets alive mid-frame.
 */
function bind(el: Element, vnode: VNode): void {
  if (!vnode.on) return;
  const host = el as Patchable;
  const store = (host[HANDLERS] ??= {});
  for (const [type, fn] of Object.entries(vnode.on)) {
    const slot = store[type];
    if (slot) {
      slot.fn = fn;
      continue;
    }
    const created = { fn };
    store[type] = created;
    el.addEventListener(type, (event) => created.fn(event));
  }
}
