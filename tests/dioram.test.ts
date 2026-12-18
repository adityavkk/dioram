import { describe, expect, test } from 'bun:test';
import {
  ARCHETYPES,
  buildSceneJsonSchema,
  curvePath,
  drilldownSystem,
  evaluateScene,
  evaluateSettled,
  layoutScene,
  orthoPath,
  renderStaticSVG,
  scene,
  ScopeStack,
  selfLoopPath,
  validateScene,
  type ArchetypeName,
} from '../src/index';

describe('Geometry & RoutePath', () => {
  test('orthoPath evaluates exact start/end points and tangent extension for border clipping', () => {
    const p = orthoPath([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ]);
    expect(p.pointAt(0).x).toBeCloseTo(0, 1);
    expect(p.pointAt(0).y).toBeCloseTo(0, 1);
    expect(p.pointAt(1).x).toBeCloseTo(100, 1);
    expect(p.pointAt(1).y).toBeCloseTo(100, 1);
    // Negative u extends backwards along start tangent (-X); u > 1 extends along end tangent (+Y)
    expect(p.pointAt(-0.1).x).toBeLessThan(0);
    expect(p.pointAt(1.1).y).toBeGreaterThan(100);
  });

  test('curvePath matches endpoints and smooth midpoint', () => {
    const c = curvePath({ x: 10, y: 20 }, { x: 210, y: 120 });
    expect(c.pointAt(0)).toEqual({ x: 10, y: 20 });
    expect(c.pointAt(1)).toEqual({ x: 210, y: 120 });
    const mid = c.pointAt(0.5);
    expect(mid.x).toBeCloseTo(110, 0);
    expect(mid.y).toBeCloseTo(70, 0);
  });

  test('selfLoopPath arches above top edge and returns to right anchor', () => {
    const loop = selfLoopPath(100, 80, 50, 24, 'top');
    expect(loop.pointAt(0).x).toBeCloseTo(75, 1);
    expect(loop.pointAt(0).y).toBeCloseTo(80, 1);
    expect(loop.pointAt(1).x).toBeCloseTo(125, 1);
    expect(loop.pointAt(1).y).toBeCloseTo(80, 1);
    // Apex at u=0.5 sits cleanly above edgeY
    expect(loop.pointAt(0.5).y).toBeLessThan(40);
  });
});

describe('Archetypes, Validation & Settled SSR SVG', () => {
  const names = Object.keys(ARCHETYPES) as ArchetypeName[];

  test('all 11 archetypes pass validateScene with zero errors', () => {
    for (const name of names) {
      const spec = ARCHETYPES[name]();
      const res = validateScene(spec);
      expect(res.valid, `${name}: ${JSON.stringify(res.errors)}`).toBe(true);
    }
  });

  test('all 11 archetypes render valid non-empty settled SVGs without DOM', () => {
    for (const name of names) {
      const spec = ARCHETYPES[name]();
      const svg = renderStaticSVG(spec);
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).toContain('viewBox=');
    }
  });

  test('validateScene reports helpful diagnostics for broken edge & node refs', () => {
    const broken = scene('bad', 'Broken')
      .node('a', 'A')
      .edge('e1', 'a', 'missing_node')
      .step('s1', 'test', { flows: [{ edge: 'missing_edge', token: 'pulse' }] })
      .build();

    const res = validateScene(broken);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.message.includes('missing_node'))).toBe(true);
    expect(res.errors.some((e) => e.message.includes('missing_edge'))).toBe(true);
  });

  test('no node-to-node bounding box collisions in any non-table archetype', () => {
    for (const name of names) {
      const spec = ARCHETYPES[name]();
      if (spec.layout.kind === 'table') continue;
      const laid = layoutScene(spec, 0);
      const list = laid.nodeOrder;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!;
          const b = list[j]!;
          const overlapX = a.x < b.x + b.w && a.x + a.w > b.x;
          const overlapY = a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlapX && overlapY, `${name}: ${a.spec.id} overlaps ${b.spec.id}`).toBe(false);
        }
      }
    }
  });
});

describe('Deterministic Timeline & Recursive ScopeStack', () => {
  test('evaluateScene is deterministic across forward/backward scrubbing', () => {
    const spec = ARCHETYPES['waiting-timeout']();
    const a = evaluateScene(spec, 0.25);
    const b = evaluateScene(spec, 0.85);
    const aAgain = evaluateScene(spec, 0.25);
    expect(aAgain).toEqual(a);
    expect(a.narrative).not.toBe(b.narrative);
    expect(evaluateSettled(spec).stepIndex).toBe(0);
  });

  test('ScopeStack drills two levels deep, preserves clock positions, and produces depth frames', () => {
    const root = drilldownSystem();
    const stack = new ScopeStack(root);
    expect(stack.depth).toBe(0);

    // Level 1: Router
    const l1 = stack.push('router', 0.42);
    expect(l1).not.toBeNull();
    expect(stack.depth).toBe(1);
    expect(stack.breadcrumbs.map((c) => c.label)).toEqual(['Two levels deep', 'Router']);

    const layout1 = layoutScene(stack.current.spec, stack.depth);
    expect(layout1.innerFrame).toBeDefined();
    expect(layout1.ancestorFrames.length).toBe(0);

    // Level 2: Rules
    const l2 = stack.push('rules', 0.77);
    expect(l2).not.toBeNull();
    expect(stack.depth).toBe(2);
    expect(stack.breadcrumbs.map((c) => c.label)).toEqual(['Two levels deep', 'Router', 'Rules']);

    const layout2 = layoutScene(stack.current.spec, stack.depth);
    expect(layout2.innerFrame).toBeDefined();
    expect(layout2.ancestorFrames.length).toBe(1); // outer ancestor border visible at depth 2!

    // Pop directly back to root
    const popped = stack.popTo(0);
    expect(popped?.collapsedNodeId).toBe('router');
    expect(popped?.target.savedT).toBeCloseTo(0.42, 4);
    expect(stack.depth).toBe(0);
  });

  test('buildSceneJsonSchema returns valid Draft 2020-12 root definition', () => {
    const schema = buildSceneJsonSchema();
    expect(schema.$schema).toContain('2020-12');
    expect(schema.$ref).toBe('#/$defs/SceneSpec');
  });
});
