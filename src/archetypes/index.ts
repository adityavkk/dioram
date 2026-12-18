import type { SceneSpec } from '../ir/types';
import { scene } from '../builder/scene';
import { sequenceDiagram } from '../formal/sequence';
import { statechart } from '../formal/statechart';

/**
 * 1. Request and response
 * Bidirectional wire with Key -> Value payload pills sharing a single narrative step.
 */
export function requestResponse(opts: {
  title?: string;
  client?: string;
  server?: string;
  verb?: string;
  requestPayload?: string;
  responsePayload?: string;
} = {}): SceneSpec {
  const client = opts.client ?? 'Client';
  const server = opts.server ?? 'Server';
  const verb = opts.verb ?? 'read';
  const req = opts.requestPayload ?? 'Key';
  const res = opts.responsePayload ?? 'Value';

  return scene('request-response', opts.title ?? 'Request and response')
    .layout('row', { gapX: 130 })
    .node('client', client)
    .node('server', server)
    .edge('read', 'client', 'server', { label: verb, kind: 'bidirectional' })
    .step('ask', 'The client asks for a key so it can use the stored value.', {
      duration: 2800,
      edges: { read: { tone: 'accent', state: 'active' } },
      nodes: { client: { state: 'active', tone: 'accent' } },
      flows: [
        { edge: 'read', token: 'pill', label: req, direction: 'forward', start: 0.06, end: 0.48 },
        { edge: 'read', token: 'pill', label: res, direction: 'reverse', start: 0.56, end: 0.96, tone: 'accent' },
      ],
    })
    .step('pair', 'A question and its answer share one step.', {
      duration: 2800,
      nodes: { server: { state: 'active', tone: 'accent' } },
      flows: [
        { edge: 'read', token: 'pill', label: req, direction: 'forward', start: 0.08, end: 0.46 },
        { edge: 'read', token: 'pill', label: res, direction: 'reverse', start: 0.54, end: 0.94, tone: 'accent' },
      ],
    })
    .settled(0, 0.72)
    .build();
}

/**
 * 2. Decision diamond & conditional cache branch
 * Request -> look up -> Cached? -> yes: Cache / no: Store.
 */
export function cacheBranch(opts: {
  title?: string;
  keyLabel?: string;
} = {}): SceneSpec {
  const key = opts.keyLabel ?? 'Key A';
  return scene('cache-branch', opts.title ?? 'Conditional branch')
    .layout('branch', { dir: 'TB', gapX: 92, gapY: 64 })
    .node('req', 'Request', { rank: 0, lane: 0 })
    .node('check', 'Cached?', { kind: 'diamond', rank: 1, lane: 0 })
    .node('cache', 'Cache', { rank: 2, lane: 0 })
    .node('store', 'Store', { rank: 1, lane: 1 })
    .edge('lookup', 'req', 'check', { label: 'look up', labelSide: 'right' })
    .edge('hit', 'check', 'cache', { label: 'yes', labelSide: 'right', fromPort: 'bottom', toPort: 'top' })
    .edge('miss', 'check', 'store', { label: 'no', labelSide: 'above', fromPort: 'right', toPort: 'left' })
    .step('hit-path', 'When a key is already warm, the decision routes directly to the cache.', {
      duration: 2800,
      nodes: { check: { tone: 'accent' }, cache: { state: 'active', tone: 'accent' }, store: { state: 'dim' } },
      edges: { lookup: { state: 'active', tone: 'accent' }, hit: { state: 'active', tone: 'accent' }, miss: { state: 'dim' } },
      flows: [
        { edge: 'lookup', token: 'pill', label: key, start: 0.04, end: 0.44 },
        { edge: 'hit', token: 'pill', label: key, start: 0.50, end: 0.94, tone: 'accent' },
      ],
    })
    .step('miss-path', 'On a cache miss, the lookup falls through to the backing store.', {
      duration: 2800,
      nodes: { check: { tone: 'accent' }, store: { state: 'active', tone: 'accent' }, cache: { state: 'dim' } },
      edges: { lookup: { state: 'active', tone: 'accent' }, miss: { state: 'active', tone: 'accent' }, hit: { state: 'dim' } },
      flows: [
        { edge: 'lookup', token: 'pill', label: key, start: 0.04, end: 0.44 },
        { edge: 'miss', token: 'pill', label: 'Key B', start: 0.50, end: 0.94, tone: 'series3' },
      ],
    })
    .settled(0, 0.72)
    .build();
}

/**
 * 3. Bounded Queue & Slot Buffer
 * Server -> add -> Queue [■ ■ □ □] -> take -> Worker.
 */
export function queueWorker(opts: { title?: string; capacity?: number } = {}): SceneSpec {
  const cap = opts.capacity ?? 4;
  return scene('queue-worker', opts.title ?? 'Bounded queue')
    .layout('row', { gapX: 94 })
    .node('server', 'Server')
    .node('queue', 'Queue', {
      widget: { kind: 'slots', capacity: cap, filled: 1 },
    })
    .node('worker', 'Worker')
    .edge('add', 'server', 'queue', { label: 'add' })
    .edge('take', 'queue', 'worker', { label: 'take' })
    .step('enqueue', 'Incoming work fills slots in the bounded queue one pulse at a time.', {
      duration: 1800,
      edges: { add: { state: 'active', tone: 'accent' } },
      widgets: { queue: { filled: 2 } },
      flows: [{ edge: 'add', token: 'pulse', start: 0.08, end: 0.86, tone: 'accent' }],
    })
    .step('burst', 'Under a brief burst, queued slots absorb the spike without blocking the server.', {
      duration: 1800,
      nodes: { queue: { state: 'active', tone: 'accent' } },
      edges: { add: { state: 'active', tone: 'accent' } },
      widgets: { queue: { filled: 3, tone: 'accent' } },
      flows: [{ edge: 'add', token: 'pulse', start: 0.08, end: 0.86, tone: 'accent' }],
    })
    .step('drain', 'As the worker pulls items off the head, occupied slots clear in order.', {
      duration: 1900,
      nodes: { worker: { state: 'active', tone: 'accent' } },
      edges: { take: { state: 'active', tone: 'accent' } },
      widgets: { queue: { filled: 2, tone: 'neutral' } },
      flows: [{ edge: 'take', token: 'pulse', start: 0.1, end: 0.9 }],
    })
    .settled(0, 0.52)
    .build();
}

/**
 * 4. Timed Waiting Node with Inline Progress Bar
 * Equalized sibling boxes: Client (waiting · 3s · progress bar) -> read -> Server.
 */
export function waitingTimeout(opts: { title?: string; seconds?: number } = {}): SceneSpec {
  const secs = opts.seconds ?? 3;
  return scene('waiting-timeout', opts.title ?? 'Bounded wait')
    .layout('row', { gapX: 118, equalize: true })
    .node('client', 'Client', {
      widget: { kind: 'timer', status: 'waiting', label: `${secs}s`, progress: 0 },
    })
    .node('server', 'Server')
    .edge('read', 'client', 'server', { label: 'read' })
    .step('in-flight', 'The client starts a deadline timer while its read request is in flight.', {
      duration: 2400,
      nodes: { client: { tone: 'accent' } },
      edges: { read: { state: 'active', tone: 'accent' } },
      widgets: {
        client: { status: 'waiting', progress: [0.05, 0.55], countdown: [secs, Math.max(1, secs - 1), 's'], tone: 'accent' },
      },
      flows: [{ edge: 'read', token: 'pulse', start: 0.05, end: 0.95, tone: 'accent' }],
    })
    .step('deadline', 'If the server stalls past the budget, the deadline bar closes and cancels the wait.', {
      duration: 2200,
      nodes: { client: { state: 'fault', tone: 'alert' }, server: { state: 'dim' } },
      edges: { read: { state: 'fault', tone: 'alert', dashed: true } },
      widgets: {
        client: { status: 'timed out', progress: [0.55, 1], countdown: [1, 0, 's'], tone: 'alert' },
      },
    })
    .settled(0, 0.6)
    .build();
}

/**
 * 5. Live Load Meter Table
 * Borderless hairline monograph telemetry panel driven synchronously by timeline t.
 */
export function loadMeters(opts: { title?: string } = {}): SceneSpec {
  return scene('load-meters', opts.title ?? 'Occupied slots')
    .layout('table', {
      width: 680,
      table: {
        title: 'Occupied slots',
        columns: ['Worker', 'Load'],
        rows: [
          { id: 'wa', label: 'Worker A', value: 2, max: 10 },
          { id: 'wb', label: 'Worker B', value: 6, max: 10, threshold: 8 },
          { id: 'wc', label: 'Worker C', value: 3, max: 10 },
        ],
      },
    })
    .step('skew', 'Uneven routing piles six active jobs onto Worker B while Worker A sits nearly idle.', {
      duration: 2400,
      meters: {
        wa: { value: [2, 2], tone: 'neutral' },
        wb: { value: [5, 8], tone: 'alert' },
        wc: { value: [3, 4], tone: 'neutral' },
      },
    })
    .step('rebalance', 'Least-loaded dispatch sheds work from Worker B until all three pools level out.', {
      duration: 2600,
      meters: {
        wa: { value: [2, 5], tone: 'accent' },
        wb: { value: [8, 4], tone: 'accent' },
        wc: { value: [4, 5], tone: 'accent' },
      },
    })
    .settled(0, 0.5)
    .build();
}

/**
 * 6. Self-Loop Retry Arch
 * Worker retries around a top-mounted stadium U-arch before committing save -> Store.
 */
export function retryLoop(opts: { title?: string } = {}): SceneSpec {
  return scene('retry-loop', opts.title ?? 'Retry and commit')
    .layout('row', { gapX: 120 })
    .node('worker', 'Worker')
    .node('store', 'Store')
    .loop('retry', 'worker', { label: 'retry', loopSide: 'top' })
    .edge('save', 'worker', 'store', { label: 'save' })
    .step('retry-arc', 'A transient conflict loops the job back into the worker with bounded backoff.', {
      duration: 2200,
      nodes: { worker: { state: 'fault', tone: 'alert' } },
      edges: { retry: { state: 'fault', tone: 'alert' } },
      flows: [{ edge: 'retry', token: 'pulse', start: 0.05, end: 0.95, tone: 'alert' }],
    })
    .step('commit', 'Once the retry succeeds, the worker flushes the clean write to the store.', {
      duration: 2200,
      nodes: { worker: { tone: 'accent' }, store: { state: 'active', tone: 'accent' } },
      edges: { save: { state: 'active', tone: 'accent' } },
      flows: [{ edge: 'save', token: 'pulse', start: 0.06, end: 0.94, tone: 'accent' }],
    })
    .settled(0, 0.55)
    .build();
}

/**
 * 7. Multi-Level Semantic Zoom ("Two levels deep")
 * Client -> [Router] -> Store
 *   Router -> read -> Parser -> test -> [Rules] -> pass -> Sender -> save
 *     Rules -> path -> Match -> rule -> Lookup -> route
 */
export function drilldownSystem(opts: { title?: string } = {}): SceneSpec {
  const rulesScene = scene('rules', 'Rules')
    .layout('row', { gapX: 84 })
    .node('match', 'Match')
    .node('lookup', 'Lookup')
    .edge('path', 'in:left', 'match', { label: 'path' })
    .edge('rule', 'match', 'lookup', { label: 'rule' })
    .edge('route', 'lookup', 'out:right', { label: 'route' })
    .step('prefix', 'The prefix matcher narrows the path to one active routing rule.', {
      duration: 2200,
      nodes: { match: { state: 'active', tone: 'accent' } },
      edges: { path: { state: 'active', tone: 'accent' }, rule: { state: 'active', tone: 'accent' } },
      flows: [
        { edge: 'path', token: 'pulse', start: 0.04, end: 0.48, tone: 'accent' },
        { edge: 'rule', token: 'pulse', start: 0.52, end: 0.96, tone: 'accent' },
      ],
    })
    .step('resolve', 'The rule supplies a key so the lookup can resolve the destination address.', {
      duration: 2200,
      nodes: { lookup: { state: 'active', tone: 'accent' } },
      edges: { route: { state: 'active', tone: 'accent' } },
      flows: [{ edge: 'route', token: 'pulse', start: 0.08, end: 0.94, tone: 'accent' }],
    })
    .settled(1, 0.52)
    .build();

  const routerScene = scene('router', 'Router')
    .hint('Click Rules to zoom deeper, click outside the frame or ← Two levels deep to return.')
    .layout('row', { gapX: 74 })
    .node('parser', 'Parser')
    .composite('rules', 'Rules', rulesScene)
    .node('sender', 'Sender')
    .edge('read', 'in:left', 'parser', { label: 'read' })
    .edge('test', 'parser', 'rules', { label: 'test' })
    .edge('pass', 'rules', 'sender', { label: 'pass' })
    .edge('save', 'sender', 'out:right', { label: 'save' })
    .step('parse', 'The parser reads the incoming path so rules can match it.', {
      duration: 2300,
      nodes: { parser: { state: 'active', tone: 'accent' } },
      edges: { read: { state: 'active', tone: 'accent' }, test: { state: 'active', tone: 'accent' } },
      flows: [
        { edge: 'read', token: 'pulse', start: 0.04, end: 0.48, tone: 'accent' },
        { edge: 'test', token: 'pulse', start: 0.52, end: 0.96, tone: 'accent' },
      ],
    })
    .step('forward', 'Matched traffic passes through the sender and exits to the chosen store.', {
      duration: 2300,
      nodes: { rules: { tone: 'accent' }, sender: { state: 'active', tone: 'accent' } },
      edges: { pass: { state: 'active', tone: 'accent' }, save: { state: 'active', tone: 'accent' } },
      flows: [
        { edge: 'pass', token: 'pulse', start: 0.05, end: 0.48, tone: 'accent' },
        { edge: 'save', token: 'pulse', start: 0.52, end: 0.96, tone: 'accent' },
      ],
    })
    .settled(1, 0.35)
    .build();

  return scene('two-levels-deep', opts.title ?? 'Two levels deep')
    .hint('Click double-bordered nodes (Router, then Rules) to inspect nested internals.')
    .layout('row', { gapX: 98 })
    .node('client', 'Client')
    .composite('router', 'Router', routerScene)
    .node('store', 'Store')
    .edge('request', 'client', 'router', { label: 'request' })
    .edge('write', 'router', 'store', { label: 'write' })
    .step('ingress', 'The client sends a request to the router because the backing store can change.', {
      duration: 2300,
      nodes: { client: { tone: 'accent' }, router: { state: 'active', tone: 'accent' } },
      edges: { request: { state: 'active', tone: 'accent' } },
      flows: [{ edge: 'request', token: 'pulse', start: 0.06, end: 0.94, tone: 'accent' }],
    })
    .step('egress', 'The router resolves the active target and forwards the write cleanly.', {
      duration: 2300,
      nodes: { router: { tone: 'accent' }, store: { state: 'active', tone: 'accent' } },
      edges: { write: { state: 'active', tone: 'accent' } },
      flows: [{ edge: 'write', token: 'pulse', start: 0.06, end: 0.94, tone: 'accent' }],
    })
    .tour([
      { path: [], step: 0, narrative: 'The client sends a request to the router because the backing store can change.' },
      { path: ['router'], step: 0, narrative: 'Inside Router: the parser reads the incoming path so rules can match it.' },
      { path: ['router', 'rules'], step: 0, narrative: 'Two levels deep inside Rules: the prefix matcher narrows the path to one rule.' },
      { path: ['router', 'rules'], step: 1, narrative: 'Lookup resolves the rule key to a concrete store address.' },
      { path: [], step: 1, narrative: 'Back at the top level: the router forwards the write cleanly to the chosen store.' },
    ])
    .settled(0, 0.52)
    .build();
}

/**
 * 8. Longhand Enforcement Wall & Sandbox (from Reference Deck)
 * Person -> Agent (hex) -> Policy Gateway (composite!) -> Sandbox
 */
export function enforcementLayers(opts: { title?: string } = {}): SceneSpec {
  const policyDetails = scene('policy-engine', 'Policy Wall')
    .layout('row', { gapX: 78 })
    .node('inspect', 'Parse Tool')
    .node('verdict', 'Allowed?', { kind: 'diamond' })
    .node('audit', 'Audit Log', { kind: 'doc' })
    .edge('in', 'in:left', 'inspect', { label: 'call' })
    .edge('eval', 'inspect', 'verdict', { label: 'check' })
    .edge('rec', 'verdict', 'audit', { label: 'stamp' })
    .edge('out', 'audit', 'out:right', { label: 'release' })
    .step('check', 'Every tool call is parsed and checked against deterministic policy rules before execution.', {
      duration: 2500,
      nodes: { verdict: { state: 'active', tone: 'accent' } },
      edges: { in: { tone: 'accent' }, eval: { tone: 'accent' }, rec: { tone: 'accent' }, out: { tone: 'accent' } },
      flows: [
        { edge: 'in', token: 'pulse', start: 0.02, end: 0.28, tone: 'accent' },
        { edge: 'eval', token: 'pulse', start: 0.3, end: 0.56, tone: 'accent' },
        { edge: 'rec', token: 'pulse', start: 0.58, end: 0.8, tone: 'accent' },
        { edge: 'out', token: 'pulse', start: 0.82, end: 0.98, tone: 'accent' },
      ],
    })
    .settled(0, 0.45)
    .build();

  return scene('enforcement-layers', opts.title ?? 'Policy enforcement boundary')
    .hint('Click Policy Wall to inspect the deterministic gate inside.')
    .layout('row', { gapX: 92 })
    .node('human', 'Operator', { kind: 'person' })
    .node('agent', 'Agent', { kind: 'agent', variant: 'solid' })
    .composite('policy', 'Policy Wall', policyDetails, {
      widget: { kind: 'status', variant: 'ok', label: 'enforced' },
    })
    .node('sandbox', 'Sandbox', { kind: 'sandbox', sublabel: 'isolated tools' })
    .zone('exec-zone', ['policy', 'sandbox'], { label: 'Runtime enforcement', variant: 'wall', pad: 24 })
    .edge('prompt', 'human', 'agent', { label: 'intent' })
    .edge('propose', 'agent', 'policy', { label: 'tool call' })
    .edge('exec', 'policy', 'sandbox', { label: 'execute' })
    .step('blocked', 'An out-of-policy price mutation is stopped at the wall before reaching the sandbox.', {
      duration: 2700,
      nodes: {
        agent: { tone: 'alert', state: 'fault' },
        policy: { tone: 'alert', state: 'fault' },
        sandbox: { state: 'dim' },
      },
      edges: {
        propose: { tone: 'alert', state: 'fault' },
        exec: { state: 'dim', dashed: true },
      },
      widgets: {
        policy: { variant: 'no', label: 'blocked' },
      },
      flows: [
        { edge: 'propose', token: 'pill', label: '$95.00', mono: true, start: 0.08, end: 0.88, tone: 'alert' },
      ],
    })
    .step('allowed', 'Compliant calls pass the deterministic gate and execute inside the sandbox.', {
      duration: 2700,
      nodes: {
        agent: { tone: 'accent', state: 'active' },
        policy: { tone: 'accent', state: 'active' },
        sandbox: { tone: 'accent', state: 'active' },
      },
      edges: {
        prompt: { tone: 'accent' },
        propose: { tone: 'accent', state: 'active' },
        exec: { tone: 'accent', state: 'active' },
      },
      widgets: {
        policy: { variant: 'ok', label: 'allowed' },
      },
      flows: [
        { edge: 'prompt', token: 'pulse', start: 0.04, end: 0.28, tone: 'accent' },
        { edge: 'propose', token: 'pill', label: '$12.00', mono: true, start: 0.30, end: 0.64, tone: 'accent' },
        { edge: 'exec', token: 'pill', label: '$12.00', mono: true, start: 0.66, end: 0.96, tone: 'accent' },
      ],
    })
    .settled(1, 0.78)
    .build();
}

/**
 * 9. Durable Append-Only Log & Acked Cursor (from Reference Deck)
 */
export function durableLog(opts: { title?: string } = {}): SceneSpec {
  return scene('durable-log', opts.title ?? 'Durable log and cursor')
    .layout('row', { gapX: 84 })
    .node('producer', 'Producer', { kind: 'system' })
    .node('wal', 'Event Log', {
      kind: 'log',
      widget: { kind: 'logCells', count: 6, filled: 2, cursor: 1 },
    })
    .node('consumer', 'Reader', { kind: 'agent', variant: 'outline' })
    .edge('append', 'producer', 'wal', { label: 'append' })
    .edge('tail', 'wal', 'consumer', { label: 'tail' })
    .step('write', 'New events append strictly at the tail without mutating prior cells.', {
      duration: 2100,
      nodes: { wal: { tone: 'accent' } },
      edges: { append: { tone: 'accent', state: 'active' } },
      widgets: { wal: { filled: 4, cursor: 2 } },
      flows: [{ edge: 'append', token: 'pill', label: 'seq 4', mono: true, start: 0.06, end: 0.9, tone: 'accent' }],
    })
    .step('ack', 'The reader advances its durable cursor only after committing downstream work.', {
      duration: 2100,
      nodes: { wal: { tone: 'accent' }, consumer: { tone: 'accent', state: 'active' } },
      edges: { tail: { tone: 'accent', state: 'active' } },
      widgets: { wal: { filled: 5, cursor: 4 } },
      flows: [{ edge: 'tail', token: 'pill', label: 'ack 4', mono: true, start: 0.08, end: 0.92, tone: 'accent' }],
    })
    .settled(1, 0.55)
    .build();
}

/**
 * 10. Process Strip (from Reference Deck)
 */
export function processStrip(opts: {
  title?: string;
  stages?: Array<{ id: string; label: string; sublabel?: string; narrative: string }>;
} = {}): SceneSpec {
  const stages = opts.stages ?? [
    { id: 'ingest', label: 'Ingest', sublabel: '12 ms', narrative: 'Raw events enter the pipeline and receive a monotonic sequence ID.' },
    { id: 'validate', label: 'Validate', sublabel: '4 ms', narrative: 'Schema checks reject malformed payloads at the ingress boundary.' },
    { id: 'enrich', label: 'Enrich', sublabel: '18 ms', narrative: 'Stateless workers attach tenant metadata from local read caches.' },
    { id: 'commit', label: 'Commit', sublabel: '9 ms', narrative: 'Validated records flush in one atomic batch to durable storage.' },
  ];

  const b = scene('process-strip', opts.title ?? 'Four-stage process strip').layout('row', { gapX: 62 });
  stages.forEach((s) => b.node(s.id, s.label, { sublabel: s.sublabel, w: 124 }));
  for (let i = 0; i < stages.length - 1; i++) {
    b.edge(`e${i}`, stages[i]!.id, stages[i + 1]!.id);
  }
  stages.forEach((s, idx) => {
    const nodeMap: Record<string, { tone?: 'accent'; state?: 'active' | 'dim' }> = {};
    stages.forEach((other, j) => {
      if (j === idx) nodeMap[other.id] = { tone: 'accent', state: 'active' };
      else if (j > idx) nodeMap[other.id] = { state: 'dim' };
    });
    const edgeMap: Record<string, { tone?: 'accent'; state?: 'active' }> = {};
    const flows = [];
    if (idx > 0) {
      edgeMap[`e${idx - 1}`] = { tone: 'accent', state: 'active' };
      flows.push({ edge: `e${idx - 1}`, token: 'pulse' as const, start: 0.06, end: 0.85, tone: 'accent' as const });
    }
    b.step(`st-${s.id}`, s.narrative, {
      duration: 1800,
      nodes: nodeMap,
      edges: edgeMap,
      flows,
    });
  });

  return b.settled(stages.length - 1, 0.55).build();
}

/**
 * 11. Entity-Relationship Model with Crow's-Foot Cardinality & Drill-Down
 */
export function entityModel(opts: { title?: string } = {}): SceneSpec {
  const orderInternals = scene('order-detail', 'Order')
    .layout('row', { gapX: 90 })
    .node('header', 'Order Header', { sublabel: 'id · status' })
    .node('items', 'Line Items', { sublabel: 'sku · qty' })
    .edge('in', 'in:left', 'header', { label: 'place' })
    .edge('contains', 'header', 'items', { label: '1..*', crowFrom: 'one', crowTo: 'many' })
    .edge('out', 'items', 'out:right', { label: 'total' })
    .step('decompose', 'Each order owns one or more immutable line items committed in the same transaction.', {
      duration: 2400,
      nodes: { header: { tone: 'accent' }, items: { state: 'active', tone: 'accent' } },
      edges: { contains: { tone: 'accent', state: 'active' } },
      flows: [
        { edge: 'in', token: 'pulse', start: 0.05, end: 0.35, tone: 'accent' },
        { edge: 'contains', token: 'pulse', start: 0.38, end: 0.7, tone: 'accent' },
        { edge: 'out', token: 'pulse', start: 0.72, end: 0.96, tone: 'accent' },
      ],
    })
    .settled(0, 0.55)
    .build();

  return scene('entity-model', opts.title ?? 'Entity model with cardinality')
    .hint('Click Order to inspect its internal entities.')
    .layout('row', { gapX: 112 })
    .node('customer', 'Customer', { sublabel: 'account_id' })
    .composite('order', 'Order', orderInternals, { sublabel: 'order_id' })
    .node('invoice', 'Invoice', { sublabel: 'ledger_ref' })
    .edge('places', 'customer', 'order', { label: 'places', crowFrom: 'one', crowTo: 'zmany', kind: 'undirected' })
    .edge('bills', 'order', 'invoice', { label: 'settles', crowFrom: 'one', crowTo: 'zone', kind: 'undirected' })
    .step('customer-orders', 'One customer places zero or many orders; crow’s feet mark cardinality at each boundary.', {
      duration: 2400,
      nodes: { customer: { tone: 'accent' }, order: { state: 'active', tone: 'accent' } },
      edges: { places: { tone: 'accent', state: 'active' } },
      flows: [{ edge: 'places', token: 'pill', label: 'ord_42', mono: true, start: 0.08, end: 0.92, tone: 'accent' }],
    })
    .step('order-invoice', 'Each confirmed order settles into at most one invoice on the ledger.', {
      duration: 2400,
      nodes: { order: { tone: 'accent' }, invoice: { state: 'active', tone: 'accent' } },
      edges: { bills: { tone: 'accent', state: 'active' } },
      flows: [{ edge: 'bills', token: 'pill', label: 'inv_42', mono: true, start: 0.08, end: 0.92, tone: 'accent' }],
    })
    .settled(0, 0.55)
    .build();
}

/**
 * 12. Formal Harel Statechart — Circuit Breaker
 * ● -> Closed (with bounded failure self-loop) -> Open (live 5s cooldown timer) -> Half-Open <-> Closed/Open
 */
export function circuitBreaker(opts: { title?: string } = {}): SceneSpec {
  return statechart({
    id: 'circuit-breaker',
    title: opts.title ?? 'Circuit breaker statechart',
    initial: 'closed',
    layout: 'row',
    gapX: 168,
    states: [
      {
        id: 'closed',
        label: 'Closed',
        actions: ['entry / failures = 0', 'do / forward calls'],
      },
      {
        id: 'open',
        label: 'Open',
        widget: { kind: 'timer', status: 'rejecting', label: '5s', progress: 0 },
      },
      {
        id: 'half',
        label: 'Half-Open',
        actions: ['entry / probe = 1', 'do / test upstream'],
      },
    ],
    transitions: [
      { id: 't-fail-inc', from: 'closed', to: 'closed', event: 'fail', guard: 'n < 3', action: 'n++', loopSide: 'top' },
      { id: 't-trip', from: 'closed', to: 'open', event: 'fail', guard: 'n >= 3', action: 'trip()', tone: 'alert', bow: 36 },
      { id: 't-cooldown', from: 'open', to: 'half', event: 'cooldown', bow: 34 },
      { id: 't-reopen', from: 'half', to: 'open', event: 'probe fail', tone: 'alert', bow: 34 },
      { id: 't-recover', from: 'half', to: 'closed', event: 'probe ok', action: 'reset()', bow: 58, fromPort: 'bottom', toPort: 'bottom' },
    ],
    trace: [
      {
        id: 'enter-closed',
        state: 'closed',
        narrative: 'Normal traffic flows through Closed with failure counter reset to zero.',
        duration: 2100,
      },
      {
        id: 'count-failure',
        state: 'closed',
        transition: 't-fail-inc',
        tone: 'series3',
        narrative: 'Transient failures below the guard threshold increment n without tripping.',
        duration: 2200,
      },
      {
        id: 'trip-open',
        state: 'open',
        transition: 't-trip',
        tone: 'alert',
        narrative: 'At three consecutive failures, the breaker trips to Open and sheds load during cooldown.',
        duration: 2600,
        widgets: {
          open: { status: 'cooldown', progress: [0.05, 1], countdown: [5, 0, 's'], tone: 'alert' },
        },
      },
      {
        id: 'enter-half',
        state: 'half',
        transition: 't-cooldown',
        narrative: 'Once the cooldown expires, Half-Open admits a single canary probe upstream.',
        duration: 2200,
      },
      {
        id: 'recover-closed',
        state: 'closed',
        transition: 't-recover',
        narrative: 'A healthy probe resets the counter and returns the breaker cleanly to Closed.',
        duration: 2400,
      },
    ],
  });
}

/**
 * 13. Formal Hierarchical Harel Statechart — Connection Lifecycle (Compound Superstate + Final ◉)
 */
export function connectionStatechart(opts: { title?: string } = {}): SceneSpec {
  return statechart({
    id: 'connection-statechart',
    title: opts.title ?? 'Hierarchical connection statechart',
    initial: 'idle',
    layout: 'row',
    gapX: 110,
    states: [
      { id: 'idle', label: 'Idle', actions: ['entry / backoff = 0'] },
      { id: 'handshake', label: 'Handshake', parent: 'active', actions: ['entry / auth()'] },
      { id: 'streaming', label: 'Streaming', parent: 'active', actions: ['do / emit frames'] },
      { id: 'paused', label: 'Paused', parent: 'active', actions: ['entry / pauseRead()'] },
    ],
    superstates: [
      { id: 'active', label: 'Active session', members: ['handshake', 'streaming', 'paused'], pad: 36 },
    ],
    finalFrom: [{ id: 't-close', from: 'paused', event: 'close', action: 'fin()' }],
    transitions: [
      { id: 't-connect', from: 'idle', to: 'handshake', event: 'dial' },
      { id: 't-ready', from: 'handshake', to: 'streaming', event: 'ok' },
      { id: 't-high', from: 'streaming', to: 'paused', event: 'high water', bow: 32 },
      { id: 't-low', from: 'paused', to: 'streaming', event: 'drained', bow: 32 },
    ],
    trace: [
      { id: 'tr-idle', state: 'idle', narrative: 'The client starts in Idle before dialing a session.', duration: 1900 },
      { id: 'tr-dial', state: 'handshake', transition: 't-connect', narrative: 'Dialing enters the Active compound superstate at Handshake.', duration: 2100 },
      { id: 'tr-stream', state: 'streaming', transition: 't-ready', narrative: 'Once authenticated, the session enters Streaming.', duration: 2100 },
      { id: 'tr-pause', state: 'paused', transition: 't-high', tone: 'series3', narrative: 'Backpressure shifts the session to Paused while staying inside Active.', duration: 2200 },
      { id: 'tr-resume', state: 'streaming', transition: 't-low', narrative: 'When downstream queues drain, the session resumes Streaming.', duration: 2100 },
    ],
  });
}

/**
 * 14. Formal Sequence Diagram — Two-Phase Commit
 * Demonstrates cross-formalism composition: clicking Coordinator FLIP-zooms into its internal Harel Statechart!
 */
export function twoPhaseCommit(opts: { title?: string } = {}): SceneSpec {
  const coordinatorStatechart = statechart({
    id: 'coord-fsm',
    title: 'Coordinator statechart',
    hint: 'Click outside the frame, ← Two-phase commit, or press Esc to return to the sequence.',
    initial: 'init',
    layout: 'row',
    gapX: 158,
    states: [
      { id: 'init', label: 'Init', actions: ['entry / tx = new'] },
      { id: 'preparing', label: 'Preparing', actions: ['entry / send prepare'] },
      { id: 'committed', label: 'Committed', actions: ['entry / fsync WAL'] },
    ],
    transitions: [
      { id: 'c1', from: 'init', to: 'preparing', event: 'begin' },
      { id: 'c2', from: 'preparing', to: 'committed', event: 'all yes', action: 'commit()' },
    ],
    trace: [
      { id: 'cs0', state: 'init', narrative: 'Coordinator creates a transaction record before contacting shards.', duration: 2000 },
      { id: 'cs1', state: 'preparing', transition: 'c1', narrative: 'Broadcasts prepare and blocks until every participant votes.', duration: 2100 },
      { id: 'cs2', state: 'committed', transition: 'c2', narrative: 'Once all shards vote yes, fsyncs the WAL commit record.', duration: 2200 },
    ],
  });

  return sequenceDiagram({
    id: 'two-phase-commit',
    title: opts.title ?? 'Two-phase commit',
    hint: 'Click double-bordered Coordinator to zoom straight into its internal Harel statechart.',
    colGap: 92,
    rowHeight: 54,
    participants: [
      { id: 'client', label: 'Client', kind: 'person' },
      { id: 'coord', label: 'Coordinator', kind: 'composite', subgraph: coordinatorStatechart },
      { id: 's1', label: 'Shard A', kind: 'system' },
      { id: 's2', label: 'Shard B', kind: 'system' },
    ],
    fragments: [
      { id: 'f-prep', kind: 'par', label: 'prepare all shards', fromRow: 1, toRow: 4, participants: ['coord', 's1', 's2'] },
      { id: 'f-commit', kind: 'alt', label: 'all voted yes', fromRow: 6, toRow: 7, participants: ['coord', 's1', 's2'] },
    ],
    activations: [
      { participant: 'coord', fromRow: 0, toRow: 8, tone: 'accent' },
      { participant: 's1', fromRow: 1, toRow: 3 },
      { participant: 's2', fromRow: 2, toRow: 4 },
    ],
    messages: [
      { id: 'm1', from: 'client', to: 'coord', label: 'commit(tx42)', payload: 'tx42', mono: true, row: 0 },
      { id: 'm2', from: 'coord', to: 's1', label: 'prepare A', row: 1 },
      { id: 'm3', from: 'coord', to: 's2', label: 'prepare B', row: 2 },
      { id: 'm4', from: 's1', to: 'coord', label: 'vote yes', kind: 'reply', row: 3 },
      { id: 'm5', from: 's2', to: 'coord', label: 'vote yes', kind: 'reply', row: 4 },
      { id: 'm6', from: 'coord', to: 'coord', label: 'fsync WAL', kind: 'self', row: 5, note: 'commit point' },
      { id: 'm7', from: 'coord', to: 's1', label: 'commit A', row: 6 },
      { id: 'm8', from: 'coord', to: 's2', label: 'commit B', row: 7 },
      { id: 'm9', from: 'coord', to: 'client', label: '200 committed', kind: 'reply', payload: 'ok', row: 8 },
    ],
    phases: [
      {
        id: 'p-req',
        messages: ['m1'],
        narrative: 'The client submits transaction tx42 to the coordinator.',
      },
      {
        id: 'p-prep',
        messages: ['m2', 'm3'],
        narrative: 'Phase 1: the coordinator prepares Shard A and Shard B in parallel.',
      },
      {
        id: 'p-vote',
        messages: ['m4', 'm5'],
        narrative: 'Both shards lock their write sets and reply vote yes.',
      },
      {
        id: 'p-wal',
        messages: ['m6'],
        narrative: 'The coordinator fsyncs the commit decision to its durable WAL, locking in the point of no return.',
      },
      {
        id: 'p-commit',
        messages: ['m7', 'm8'],
        narrative: 'Phase 2: both shards apply the committed writes and release locks.',
      },
      {
        id: 'p-ack',
        messages: ['m9'],
        narrative: 'The coordinator returns 200 committed to the client.',
      },
    ],
    tour: [
      { path: [], step: 0 },
      { path: [], step: 1 },
      { path: ['coord'], step: 1, narrative: 'Zoomed inside Coordinator: its Harel statechart moves from Init to Preparing.' },
      { path: ['coord'], step: 2, narrative: 'All shards voted yes; Coordinator enters Committed and fsyncs the WAL.' },
      { path: [], step: 4, narrative: 'Back in the sequence: Phase 2 broadcasts commit to Shard A and Shard B.' },
      { path: [], step: 5 },
    ],
  });
}

export const ARCHETYPES = {
  'request-response': requestResponse,
  'cache-branch': cacheBranch,
  'queue-worker': queueWorker,
  'waiting-timeout': waitingTimeout,
  'load-meters': loadMeters,
  'retry-loop': retryLoop,
  'drilldown-system': drilldownSystem,
  'two-phase-commit': twoPhaseCommit,
  'circuit-breaker': circuitBreaker,
  'connection-statechart': connectionStatechart,
  'enforcement-layers': enforcementLayers,
  'durable-log': durableLog,
  'process-strip': processStrip,
  'entity-model': entityModel,
} as const;

export type ArchetypeName = keyof typeof ARCHETYPES;
