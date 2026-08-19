# dioram

Staged SVG diagrams: a primitive kit that paints **tone and state, never colour**, and a scene
engine that folds steps into states so a clock can resolve any frame.

For technical figures that need to *move* to make their point — a protocol crossing a wire, a
buffer filling, a graph being walked one round trip at a time — without hand-writing animation
code per figure, and without a charting library that has opinions about your data.

```bash
bun install
bun run dev     # demo at http://localhost:5178
```

## The idea

Two halves that only meet at `mount()`:

**Primitives** render structure. They never take a colour — they take a `tone` (`accent`, `ok`,
`risk`, `wait`, `muted`, `neutral`) and a free-form `state` (`active`, `visited`, `offline`, …),
which land on the element as data attributes. The stylesheet turns those into paint. Change the
palette and every diagram follows; decide once that risk is red and it is red corpus-wide.

**The scene engine** renders time. A scene is a fold, not an animation script: an initial state
plus ordered steps that transform it. The runner folds them once into concrete states, so playback
is pure lookup — `render(states[index], t)`. Scrubbing, stepping backwards, restarting, and
changing a parameter mid-flight are all the same operation. Nothing accumulates, so nothing drifts.

**No scene contains animation code.** Discrete change (a node becomes `active`) is a state change
between steps, and CSS transitions ease it. Continuous motion (a packet crossing a wire) reads `t`,
the 0..1 progress within the current step, and computes a position.

## Writing a scene

```ts
import { defineScene, mount, node, packet, edge, lerp, easeInOut } from "dioram";

interface S { sent: boolean }

const ping = defineScene<S>({
  id: "ping",
  title: "One request",
  description: "A client sends one request to a server and receives a response.",
  width: 600,
  height: 200,
  init: () => ({ sent: false }),
  steps: () => [
    { label: "idle" },
    { label: "request", enter: (s) => ({ ...s, sent: true }) },
  ],
  render: ({ state, t }) => [
    node({ key: "c", x: 40, y: 70, w: 140, h: 60, title: "client" }),
    node({ key: "s", x: 420, y: 70, w: 140, h: 60, title: "server",
           tone: "accent", state: state.sent ? "active" : undefined }),
    edge({ key: "w", from: { x: 180, y: 100 }, to: { x: 420, y: 100 } }),
    state.sent && packet({ key: "p", label: "GET", tone: "accent",
                           x: lerp(190, 410, easeInOut(t)), y: 100 }),
  ].filter(Boolean),
});

mount(document.querySelector("#fig")!, ping);
```

`mount` builds the figure shell, the transport bar (play/pause, step, scrub), and any parameter
sliders the scene declares. Autoplay is viewport-gated, and readers who ask for reduced motion get
the final state rather than an empty first frame.

## Interactive parameters

Declare them and the transport renders controls; changing one refolds the scene from step zero, so
a parameter can change the *outcome*, not just the appearance:

```ts
params: [
  { id: "replicas", label: "Replicas", min: 2, max: 6, value: 4,
    format: (v) => `Replicas: ${v} (cluster of ${v + 1})` },
  { id: "crash", label: "Crash", kind: "toggle", min: 0, max: 1, value: 0 },
],
steps: (params) => { /* branch on params — quorum met, or not */ },
```

## Theming

Defaults are the briefs house style: warm paper (never stark white), Bentonville navy ink, one
true-blue accent, one risk red, JetBrains Mono for anything that names a thing. Dark is the same
token names with dark values, so no component carries a second theme.

Three ways to change it, cheapest first:

```css
/* 1. Override tokens globally */
:root { --dio-accent: #B4530A; --dio-paper: #F7F7F5; }
```

```ts
/* 2. A preset, or your own object, at runtime */
import { applyTheme, slateTheme } from "dioram";
applyTheme(document.body, slateTheme);
applyTheme(document.body, { accent: "#7A2E8C" });   // partial is fine
```

```ts
/* 3. Scoped to one figure */
mount(el, scene, { theme: { accent: "#2F6E3B" } });
```

Every primitive paints exclusively from `--dio-*`, so all three take effect with no re-render.

## Primitives

| Primitive | For |
|---|---|
| `node` | A titled box: a service, a store, a replica. Header rule, mono title, optional body. |
| `slot` | A small labelled cell: log entry, cache line, object. `placeholder` = known but not fetched. |
| `edge` / `lane` | Connectors. Straight, curved, or elbowed; `lane` is the dashed wire a packet rides. |
| `packet` | A message in flight. Positioned by centre, tweened by the scene. |
| `badge` | A pill: a ref name, a status, a count. |
| `label` | Standalone type: column headings, annotations. |
| `counter` | A big number with a caption — how a scene states its own claim. |
| `meter` | A bar: buffer fill, quorum progress, replication lag. |
| `phaseStrip` | Segmented protocol phases, so the reader never has to decode packet colour. |
| `frame` | A titled region grouping nodes into a zone. |

## Demo scenes

`demo/scenes/` — demo code, not library code:

- **Round trips dominate** — walking an object graph in a remote store. Toggle batching, drag RTT,
  watch wall time move.
- **Quorum, and what it costs you** — a quorum write. Add one failure and the same animation ends
  in an abort, because the arithmetic changed.
- **Group commit, and the window it opens** — WAL batching, with the durability window shown as
  prominently as the fsync saving.

## Status

Prototype. The core is small and stable-ish; the primitive set will grow. Not published to npm yet.

See [`docs/architecture.md`](docs/architecture.md) for how the pieces fit and why.

MIT.
