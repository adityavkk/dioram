# Dioram

**A composable, zero-dependency SVG diagram language in the Longhand monograph grammar.**

Dioram turns plain, declarative graphs into calm, interactive system diagrams for technical talks, research monographs, and documentation. It unites:

- **Longhand Monograph Spread design tokens** (OKLCH hue 159 mineral-stone paper, iron-pine ink, self-hosted Piazzolla & Go Mono, fjord steel figure accents, fault red for faults only, and botanical spruce strictly on interactive operables).
- **Dynamic system primitives & UX** (Z-order border-clipped tokens, upright payload pills, bounded slot queues, inline deadline timers, borderless load meter tables, self-loop retry arches, a 42px radial Play/Pause + horizontal drag-scrub ring, live crossfading narrative subtitles, and multi-level FLIP semantic drill-down with depth-encoded concentric frames and breadcrumbs).
- **Explanatory monograph archetypes** (agents, operators, enforcement boundary walls, sandboxes, durable append-only logs with cursors, process strips, and crow's-foot entity models) with a **settled-frame-first** invariant for print, PDF, SSR, and reduced motion.

| Two levels deep (FLIP semantic drill-down) | Formal sequence diagram (Two-phase commit) |
| :---: | :---: |
| ![Two levels deep drill-down](docs/media/cap-two-levels-deep.png) | ![Two-phase commit sequence diagram](docs/media/s3-sequence.png) |

| Formal Harel statechart (Circuit breaker) | Compound superstate (Connection lifecycle) |
| :---: | :---: |
| ![Circuit breaker statechart](docs/media/s4-circuit-breaker.png) | ![Hierarchical connection statechart](docs/media/s5-connection-superstate.png) |

| Policy enforcement boundary | Dark paper mode |
| :---: | :---: |
| ![Policy enforcement boundary](docs/media/cap-enforcement.png) | ![Gallery in dark paper mode](docs/media/02-gallery-dark.png) |

---

## Seven Orthogonal Primitives

Every diagram compiles to one JSON-serializable `SceneSpec` with zero hand-computed pixel math (see [docs/LANGUAGE.md](docs/LANGUAGE.md) for the full specification):

1. **Hybrid layout** — `row`, `column`, `branch`, `grid`, `table`, and `manual` with automatic sibling height equalization and auto-bounded zones.
2. **Semantic nodes** — Opaque `box`, double-bordered clickable `composite`, `diamond`, `agent` hexagon, `person`, `system`, `doc`, `sandbox`, and `log`.
3. **Edges & ports** — `directed`, `bidirectional`, `loop` U-arches, `crow` cardinality ends, multi-wire face fanning, and boundary pass-through ports (`in:left`, `out:right`, `in:top`, `out:bottom`).
4. **Border-clipped tokens** — `pulse` rounded squares and upright `pill` badges rendered behind opaque nodes so payloads slide smoothly out of and back behind borders.
5. **Stateful widgets** — Pure functions of timeline `t`: `slots` (matching pulses 1:1), `timer` (status + countdown + inline bar), `logCells` (with moving acked cursor), `status` (`.o-ok` / `.o-no`), `counter`, and `meterTable`.
6. **Deterministic timeline & radial control** — `evaluateScene(spec, t)` powers smooth playback, click Play/Pause, horizontal pointer-drag scrubbing (`↔`), crossfading narrative subtitles, and instant print/reduced-motion settled frames.
7. **Recursive hierarchy** — Any node with a `subgraph` automatically renders double-bordered and opens via 2-phase FLIP zoom into depth-encoded concentric frames with slash-delimited breadcrumbs (`Two levels deep / Router / Rules`).

---

## Quick Start

### 1. Archetype one-liner (ESM / TypeScript)

```ts
import 'dioram/tokens.css';
import 'dioram/styles.css';
import { drilldownSystem, mountDioram } from 'dioram';

mountDioram(document.getElementById('diagram')!, drilldownSystem(), {
  controls: 'ring', // click to play/pause, drag horizontally to scrub
});
```

### 2. Fluent TypeScript builder

```ts
import { scene, mountDioram } from 'dioram';

const spec = scene('retry', 'Retry and commit')
  .layout('row', { gapX: 120 })
  .node('worker', 'Worker')
  .node('store', 'Store')
  .loop('retry', 'worker', { label: 'retry' })
  .edge('save', 'worker', 'store', { label: 'save' })
  .step('backoff', 'A transient conflict loops back with bounded backoff.', {
    nodes: { worker: { state: 'fault', tone: 'alert' } },
    edges: { retry: { state: 'fault', tone: 'alert' } },
    flows: [{ edge: 'retry', token: 'pulse', tone: 'alert' }],
  })
  .step('commit', 'Once clear, the worker flushes the write to the store.', {
    nodes: { store: { state: 'active', tone: 'accent' } },
    edges: { save: { state: 'active', tone: 'accent' } },
    flows: [{ edge: 'save', token: 'pulse', tone: 'accent' }],
  })
  .build();

mountDioram(host, spec);
```

### 3. Formal Sequence Diagrams & Harel Statecharts

Both compile cleanly to standard composable `SceneSpec` objects, so you can even drill from a Sequence Diagram participant straight into its internal Harel Statechart:

```ts
import { sequenceDiagram, statechart, mountDioram } from 'dioram';

const breaker = statechart({
  id: 'breaker',
  title: 'Circuit breaker',
  initial: 'closed',
  states: [
    { id: 'closed', label: 'Closed', actions: ['entry / failures = 0'] },
    { id: 'open', label: 'Open', widget: { kind: 'timer', status: 'rejecting', label: '5s', progress: 0 } },
    { id: 'half', label: 'Half-Open' },
  ],
  transitions: [
    { id: 't1', from: 'closed', to: 'open', event: 'fail', guard: 'n >= 3', action: 'trip()', tone: 'alert' },
    { id: 't2', from: 'open', to: 'half', event: 'cooldown' },
    { id: 't3', from: 'half', to: 'open', event: 'probe fail', tone: 'alert' },
  ],
  trace: [
    { id: 's0', state: 'closed', narrative: 'Normal calls pass through Closed.' },
    { id: 's1', state: 'open', transition: 't1', tone: 'alert', narrative: 'Trips to Open after 3 failures.' },
  ],
});

mountDioram(host, breaker);
```

### 4. Web Component (`<dioram-scene>`), Clicker Tours & Cue Decks

```html
<script src="dioram.standalone.js"></script>

<!-- Hardware clicker / arrow-key guided zoom tour (Next zooms in, steps, and zooms back out) -->
<dioram-scene archetype="drilldown-system" data-cue-tour></dioram-scene>

<!-- Formal sequence diagram whose Coordinator drills into a Harel statechart -->
<dioram-scene archetype="two-phase-commit" controls="ring"></dioram-scene>
```

Direct manipulation also works naturally without breadcrumbs: click any double-bordered node to zoom **in**, and click **anywhere outside the active frame**, click the top-left **`← Back`** border tab, or press `Esc` / `Backspace` to step back **out**. See the complete 8-slide deck in [examples/cue-deck/index.html](examples/cue-deck/index.html).

### 4. Astro & Cue MDX slides (`<Dioram />`)

```astro
---
import Dioram from 'dioram/astro';
import { enforcementLayers } from 'dioram';
---

<Dioram scene={enforcementLayers()} controls="ring" />
```

`<Dioram />` renders the complete settled Longhand SVG at build time via `renderStaticSVG()` (zero CLS, full print/PDF/no-JS legibility) and hydrates interactively with zero framework runtime.

---

## Development

```bash
bun install
bun run dev      # Interactive gallery & live JSON playground on :5178
bun run check    # Strict TypeScript check
bun test         # Geometry, layout, timeline, hierarchy, and SSR SVG tests
bun run build    # ESM library, standalone bundle, JSON schema, and Pages demo
```

## License

MIT — see [LICENSE](LICENSE). Self-hosted Piazzolla (OFL) and Go Mono fonts are bundled with their licenses under `src/tokens/fonts/`.
