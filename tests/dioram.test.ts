import { describe, expect, test } from 'bun:test';
import {
  ARCHETYPES,
  arcPath,
  buildSceneJsonSchema,
  circuitBreaker,
  connectionStatechart,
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
  sequenceDiagram,
  statechart,
  twoPhaseCommit,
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

  test('arcPath bows perpendicularly by bow px at midpoint and hits exact endpoints', () => {
    const up = arcPath({ x: 0, y: 100 }, { x: 200, y: 100 }, 34);
    const down = arcPath({ x: 200, y: 100 }, { x: 0, y: 100 }, 34);
    expect(up.pointAt(0)).toEqual({ x: 0, y: 100 });
    expect(up.pointAt(1)).toEqual({ x: 200, y: 100 });
    // Upward bow for left->right goes above y=100; reverse direction bows below y=100!
    expect(up.pointAt(0.5).y).toBeCloseTo(66, 0);
    expect(down.pointAt(0.5).y).toBeCloseTo(134, 0);
  });

  test('selfLoopPath arches above top edge and right-protruding U-bracket for sequence self-calls', () => {
    const loop = selfLoopPath(100, 80, 50, 24, 'top');
    expect(loop.pointAt(0).x).toBeCloseTo(75, 1);
    expect(loop.pointAt(0).y).toBeCloseTo(80, 1);
    expect(loop.pointAt(1).x).toBeCloseTo(125, 1);
    expect(loop.pointAt(1).y).toBeCloseTo(80, 1);
    expect(loop.pointAt(0.5).y).toBeLessThan(40);

    const rightLoop = selfLoopPath(200, 140, 26, 36, 'right');
    expect(rightLoop.pointAt(0).x).toBeCloseTo(200, 1);
    expect(rightLoop.pointAt(0.5).x).toBeGreaterThan(240);
    expect(rightLoop.pointAt(1).x).toBeCloseTo(200, 1);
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

describe('Formal Sequence Diagrams, Harel Statecharts & Clicker Tours', () => {
  test('twoPhaseCommit sequence diagram compiles lifelines, fragments, activations, and drills into Coordinator statechart', () => {
    const spec = twoPhaseCommit();
    expect(validateScene(spec).valid).toBe(true);
    const laid = layoutScene(spec, 0);
    expect(laid.sequence?.lifelines.length).toBe(4);
    expect(laid.sequence?.fragments.length).toBe(2);
    expect(laid.sequence?.activations.length).toBe(3);

    const svg = renderStaticSVG(spec);
    expect(svg).toContain('dio-lifeline');
    expect(svg).toContain('dio-seq-frag');
    expect(svg).toContain('commit(tx42)');

    // Cross-formalism drill-down: Sequence participant -> Harel Statechart!
    const stack = new ScopeStack(spec);
    const drilled = stack.push('coord', 0.3);
    expect(drilled?.spec.id).toBe('coord-fsm');
    expect(stack.depth).toBe(1);
    const childSvg = renderStaticSVG(stack.current.spec, { depth: 1 });
    expect(childSvg).toContain('dio-initial-dot');
    expect(childSvg).toContain('dio-frame-inner');
  });

  test('circuitBreaker & connectionStatechart compile formal Harel pseudostates, superstates, and bowed arcs', () => {
    const cb = circuitBreaker();
    expect(validateScene(cb).valid).toBe(true);
    const cbSvg = renderStaticSVG(cb);
    expect(cbSvg).toContain('dio-initial-dot');
    expect(cbSvg).toContain('dio-state-divider');
    expect(cbSvg).toContain('[n &lt; 3]');

    const conn = connectionStatechart();
    expect(validateScene(conn).valid).toBe(true);
    const connSvg = renderStaticSVG(conn);
    expect(connSvg).toContain('dio-final-outer');
    expect(connSvg).toContain('data-variant="superstate"');
  });

  test('custom sequenceDiagram() and statechart() compilers produce valid minimal specs', () => {
    const seq = sequenceDiagram({
      id: 'mini-seq',
      title: 'Mini sequence',
      participants: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      messages: [
        { id: 'm1', from: 'a', to: 'b', label: 'ping' },
        { id: 'm2', from: 'b', to: 'a', label: 'pong', kind: 'reply' },
      ],
    });
    expect(validateScene(seq).valid).toBe(true);

    const fsm = statechart({
      id: 'mini-fsm',
      title: 'Mini FSM',
      initial: 'off',
      states: [
        { id: 'off', label: 'Off' },
        { id: 'on', label: 'On' },
      ],
      transitions: [
        { id: 't1', from: 'off', to: 'on', event: 'toggle' },
        { id: 't2', from: 'on', to: 'off', event: 'toggle' },
      ],
      trace: [
        { id: 's0', state: 'off', narrative: 'Starts off.' },
        { id: 's1', state: 'on', transition: 't1', narrative: 'Turns on.' },
      ],
    });
    expect(validateScene(fsm).valid).toBe(true);
    // Bidirectional pair automatically gets arc routing!
    expect(fsm.edges?.find((e) => e.id === 't1')?.route).toBe('arc');
    expect(fsm.edges?.find((e) => e.id === 't2')?.route).toBe('arc');
  });

  test('ScopeStack.setPath navigates guided clicker tours cleanly in and back out', () => {
    const root = drilldownSystem();
    expect(root.tour?.length).toBe(5);
    const stack = new ScopeStack(root);

    const s1 = stack.setPath(['router'], 0.2);
    expect(s1?.direction).toBe('in');
    expect(stack.path).toEqual(['router']);

    const s2 = stack.setPath(['router', 'rules'], 0.4);
    expect(s2?.direction).toBe('in');
    expect(stack.path).toEqual(['router', 'rules']);

    const sBack = stack.setPath([], 0.8);
    expect(sBack?.direction).toBe('out');
    expect(sBack?.focusNodeId).toBe('router');
    expect(stack.depth).toBe(0);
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
